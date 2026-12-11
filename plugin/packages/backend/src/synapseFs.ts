// Gravação no disco para a troca com o SYNAPSE (contrato, seções 4.2 a 4.4).
// Só usa fs e path, para os testes rodarem no Node com pastas temporárias.

import { mkdir, readFile, rename, rm, stat, writeFile } from "fs/promises";
import path from "path";
import type { BundleResult } from "@eht/shared/synapse";

export type DirCheck = { ok: true; dir: string } | { ok: false; reason: string };

function segments(p: string): string[] {
  return p.split(/[\\/]+/).filter(Boolean);
}

// Caminho absoluto em Windows (C:\..., \\servidor\...) ou em Linux e macOS (/...).
// Não usa path.isAbsolute: o módulo path do Caido pode seguir a regra de outro sistema.
function looksAbsolute(p: string): boolean {
  return /^[A-Za-z]:[\\/]/.test(p) || /^[\\/]{2}[^\\/]/.test(p) || p.startsWith("/");
}

// Regras P1 a P4 da seção 4.2.
export async function checkEngagementDir(rawDir: string, projectId: string): Promise<DirCheck> {
  const trimmed = rawDir.trim();
  if (!trimmed) return { ok: false, reason: "Informe o caminho da pasta do engagement no SYNAPSE." };
  if (!looksAbsolute(trimmed)) return { ok: false, reason: "Informe o caminho completo da pasta, a partir da unidade." };
  const dir = path.normalize(trimmed);
  if (segments(dir).some((s) => s.toLowerCase() === "intake")) {
    return { ok: false, reason: "O caminho passa por uma pasta intake. O bundle nunca vai para intake." };
  }
  try {
    const st = await stat(dir);
    if (!st.isDirectory()) return { ok: false, reason: "O caminho não é uma pasta." };
  } catch {
    return { ok: false, reason: "A pasta não existe ou o Caido não consegue acessá-la." };
  }
  let meta: unknown;
  try {
    meta = JSON.parse(await readFile(path.join(dir, ".engagement.json"), { encoding: "utf8" }));
  } catch {
    return { ok: false, reason: "A pasta não é um engagement do SYNAPSE: falta o arquivo .engagement.json ou ele é inválido." };
  }
  const caido = (meta as { caido?: { projectId?: unknown } } | null)?.caido;
  const linked = typeof caido?.projectId === "string" ? caido.projectId : "";
  if (!linked) {
    return { ok: false, reason: "O engagement no SYNAPSE ainda não está associado a um projeto do Caido. Faça a associação lá primeiro." };
  }
  if (linked !== projectId) {
    return { ok: false, reason: "Este engagement do SYNAPSE está associado a outro projeto do Caido." };
  }
  return { ok: true, dir };
}

export async function writeBundleInto(bundlesDir: string, bundleId: string, bundle: Pick<BundleResult, "files">): Promise<string> {
  await mkdir(bundlesDir, { recursive: true });
  const partial = path.join(bundlesDir, `${bundleId}.parcial`);
  const final = path.join(bundlesDir, bundleId);
  // P6: pasta nova, sem recursive. Falha se o nome já existir.
  await mkdir(partial);
  try {
    await mkdir(path.join(partial, "evidencias"));
    // Dados primeiro, depois SHA256SUMS.txt e por último manifesto.json (a lista já vem nessa ordem).
    for (const f of bundle.files) {
      await writeFile(path.join(partial, ...f.path.split("/")), f.content);
    }
    await rename(partial, final);
  } catch (e) {
    await rm(partial, { recursive: true, force: true }).catch(() => undefined);
    throw e;
  }
  return final;
}

// Ponteiro ultimo-bundle.json, por arquivo temporário e troca de nome.
// Devolve a mensagem do problema, ou string vazia quando gravou.
export async function writePointer(ehtDir: string, pointer: Record<string, string>): Promise<string> {
  const tmp = path.join(ehtDir, `ultimo-bundle.json.${String(pointer.bundleId)}.tmp`);
  const target = path.join(ehtDir, "ultimo-bundle.json");
  try {
    await writeFile(tmp, `${JSON.stringify(pointer, null, 2)}\n`);
    try {
      await rename(tmp, target);
    } catch {
      // Algumas implementações não trocam o nome por cima de arquivo existente.
      await rm(target, { force: true });
      await rename(tmp, target);
    }
    return "";
  } catch (e) {
    await rm(tmp, { force: true }).catch(() => undefined);
    return String(e);
  }
}
