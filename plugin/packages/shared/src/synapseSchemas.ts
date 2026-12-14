// Esquemas dos arquivos do bundle SYNAPSE (docs/integration/SYNAPSE_CONTRATO.md, seção 5).
// Objetos abertos: quem lê aceita minor maior e ignora campo novo (regra L1). Daqui saem os
// esquemas JSON publicados em docs/integration/schemas/ (scripts/gen-synapse-fixtures.ts).
import { z } from "zod";

z.config({ jitless: true });

const sha256 = z.string().regex(/^[0-9a-f]{64}$/).describe("SHA-256 em 64 caracteres hexadecimais minúsculos");
const bundleVersion = z
  .string()
  .regex(/^1\.\d+$/)
  .describe("Versão do contrato. Major 1; minor maior que o conhecido é aceito (regra L1)");
const isoDateTime = z.iso.datetime().describe("ISO 8601 em UTC, com Z");
const isoText = z.string().describe("Data em ISO 8601");
const ids = z.array(z.string());

export const BundleIdSchema = z.string().regex(/^eht-\d{8}-\d{6}-[0-9a-f]{6}$/);
const classification = z.enum(["INTERNO", "CONFIDENCIAL"]);

export const ManifestSchema = z.looseObject({
  schemaVersion: bundleVersion,
  kind: z.literal("eht-bundle"),
  bundleId: BundleIdSchema,
  createdAt: isoDateTime,
  caidoProjectId: z.string().min(1),
  classification,
  generator: z.looseObject({
    name: z.literal("EHT Workbench"),
    pluginVersion: z.string().regex(/^\d+\.\d+\.\d+/),
    catalogId: z.string(),
    catalogVersion: z.string(),
    sanitizerVersion: z.string(),
  }),
  files: z.array(
    z.looseObject({
      path: z.string().min(1),
      bytes: z.number().int().min(0),
      sha256,
      mediaType: z.string(),
    }),
  ),
  counts: z.looseObject({
    endpoints: z.number().int().min(0),
    endpointsOmittedStaticNoise: z.number().int().min(0),
    checklistItems: z.number().int().min(0),
    evidences: z.number().int().min(0),
    findings: z.number().int().min(0).optional().describe("1.1. Itens de vulnerabilidades.json; 0 quando o arquivo não foi incluído"),
  }),
  includes: z
    .looseObject({ findings: z.boolean(), signals: z.boolean() })
    .optional()
    .describe("1.1. Diz se vulnerabilidades.json e sinais.json estão no bundle"),
  previousBundleHash: z.union([sha256, z.null()]),
  bundleHash: sha256,
});

export const EngagementFileSchema = z.looseObject({
  schemaVersion: bundleVersion,
  caidoProjectId: z.string().min(1),
  caidoProjectName: z.string(),
  workName: z.string(),
  systemName: z.string(),
  startDate: z.string(),
  endDate: z.string(),
  modality: z.enum(["Blackbox", "Graybox", "Whitebox"]),
  modalityExecutionContext: z.enum(["blackbox", "graybox", "whitebox"]).describe("Informação, não autorização"),
  authorizationRef: z.string(),
  classification,
  methodologyVersion: z.string(),
  reportStatus: z.enum(["Rascunho", "Final"]),
  hosts: z.array(z.looseObject({ id: z.string(), asset: z.string(), domainOrIp: z.string(), environment: z.string() })),
  surfaces: z.array(z.looseObject({ id: z.string(), surface: z.string(), applicable: z.enum(["Sim", "Não"]), specificScope: z.string() })),
  profiles: z.array(z.looseObject({ id: z.string(), role: z.string(), privilegeLevel: z.string() })),
  updatedAt: isoText,
});

export const ScopeFileSchema = z.looseObject({
  schemaVersion: bundleVersion,
  executionContextScope: z.looseObject({
    allowHosts: z.array(z.string().min(1)).min(1),
    allowUrls: z.array(z.string()),
    allowPrivate: z.boolean(),
  }),
  declaredPatterns: z.array(z.string()),
  sources: z.array(z.looseObject({ entry: z.string(), from: z.enum(["declarado", "endpoint"]) })),
  notConverted: z.array(z.looseObject({ pattern: z.string(), reason: z.string() })),
  internalHosts: z.array(z.string()),
  exclusions: z.looseObject({
    endpoints: z.array(
      z.looseObject({ endpointId: z.string(), method: z.string(), host: z.string(), normalizedPath: z.string() }),
    ),
  }),
  dependencies: z.looseObject({ hosts: z.array(z.string()) }),
  warnings: z.array(z.string()),
});

export const EndpointsFileSchema = z.looseObject({
  schemaVersion: bundleVersion,
  items: z.array(
    z.looseObject({
      endpointId: z.string().min(1),
      scheme: z.string(),
      host: z.string(),
      port: z.number().int().min(0).max(65535),
      method: z.string(),
      normalizedPath: z.string(),
      operationDiscriminator: z.string(),
      scopeClass: z
        .enum(["authorized", "dependency", "excluded", "pending"])
        .describe("Só authorized autoriza teste ativo. pending vale como não autorizado"),
      originSource: z.enum(["history", "manual", "openapi", "javascript"]),
      hitCount: z.number().int().min(0),
      lastSeenAt: isoText,
    }),
  ),
});

export const ChecklistFileSchema = z.looseObject({
  schemaVersion: bundleVersion,
  catalog: z.looseObject({ catalogId: z.string(), version: z.string(), license: z.string() }),
  checklists: z.array(z.string()).describe("web e/ou api"),
  items: z.array(
    z.looseObject({
      catalogItemId: z.string().min(1).describe("ID interno usado nas propostas, ex.: WSTG-v42-ATHZ-04, INST-API-01"),
      code: z.string().min(1).describe("ID público, ex.: WSTG-ATHZ-04"),
      standard: z.string(),
      platform: z.string(),
      categoryCode: z.string(),
      title: z.string(),
      applicability: z.enum(["to_evaluate", "applicable", "not_applicable", "out_of_scope"]),
      executionStatus: z.enum(["not_started", "in_progress", "partial", "completed", "blocked"]),
      outcome: z.enum(["none", "no_issue_observed", "issue_found", "inconclusive"]),
      sheetStatus: z.enum(["OK", "NOK", "N/A", "OOS", "Parcial", "Pendente"]),
      justification: z.string(),
      limitations: z.string(),
      linkedEvidenceIds: ids,
      updatedAt: z.union([isoText, z.null()]),
    }),
  ),
});

export const EvidenceIndexSchema = z.looseObject({
  schemaVersion: bundleVersion,
  items: z.array(
    z.looseObject({
      evidenceId: z.string().min(1),
      file: z.string().regex(/^evidencias\/[^/]+\.txt$/),
      title: z.string().max(200),
      caption: z.string().max(2000),
      originType: z.enum(["caido_http", "manual"]),
      caidoRequestId: z.union([z.string(), z.null()]),
      profileName: z.string(),
      sha256,
      storedSanitizedSha256: sha256,
      resanitized: z.boolean(),
      redactionsCount: z.number().int().min(0),
      capturedAt: isoText,
      linkedCatalogItemIds: ids,
    }),
  ),
});

export const FindingsFileSchema = z.looseObject({
  schemaVersion: bundleVersion,
  items: z.array(
    z.looseObject({
      findingId: z.string().min(1),
      sequenceNo: z.number().int(),
      title: z.string().max(200),
      status: z.enum(["Rascunho", "Confirmada", "Falso positivo", "Rejeitada"]),
      criticality: z.string(),
      cwe: z.string(),
      owaspClassification: z.string(),
      cvssScore: z.string(),
      cvssVector: z.string(),
      affectedAssets: z.string().max(2000),
      linkedCatalogItemIds: ids,
      linkedEvidenceIds: ids,
      updatedAt: z.union([isoText, z.null()]),
    }),
  ),
});

const wstgList = z.array(z.string()).describe("Códigos públicos do WSTG ou INST-API");

export const SignalsFileSchema = z.looseObject({
  schemaVersion: bundleVersion,
  historyAnalysis: z.union([
    z.looseObject({
      createdAt: isoDateTime,
      requestsAnalyzed: z.number().int().min(0),
      truncated: z.boolean(),
      traffic: z.looseObject({
        graphql: z.number().int().min(0),
        websocket: z.number().int().min(0),
        fileUpload: z.number().int().min(0),
        xmlBody: z.number().int().min(0),
        htmlPages: z.number().int().min(0),
        jsonApi: z.number().int().min(0),
        plainHttp: z.number().int().min(0),
      }),
      params: z.array(
        z.looseObject({
          name: z.string().describe("Nome do parâmetro. Nunca o valor"),
          location: z.enum(["query", "formulário", "JSON"]),
          count: z.number().int().min(0),
          shapes: z.array(z.string()),
          tags: z.array(z.looseObject({ label: z.string(), wstg: wstgList })),
          endpoints: z.array(z.string()).describe("MÉTODO host/caminho normalizado"),
        }),
      ),
      hosts: z.array(
        z.looseObject({
          host: z.string(),
          samples: z.number().int().min(0),
          issues: z.array(
            z.looseObject({
              key: z.string(),
              label: z.string(),
              wstg: wstgList,
              detail: z.string(),
              count: z.number().int().min(0),
              examples: z.array(z.string()),
            }),
          ),
        }),
      ),
      session: z.array(
        z.looseObject({
          kind: z.enum(["cookie", "jwt", "oauth", "saml", "apikey", "basic", "bearer"]),
          label: z.string(),
          where: z.array(z.string()),
          details: z.array(z.string()),
          tests: z.array(z.looseObject({ text: z.string(), wstg: wstgList })),
          examples: z.array(z.string()),
        }),
      ),
    }),
    z.null(),
  ]),
  javascript: z.looseObject({
    files: z.number().int().min(0),
    filesWithClientReading: z.number().int().min(0),
    sinks: z.array(z.looseObject({ kind: z.string(), wstg: wstgList, count: z.number().int().min(0), files: z.array(z.string()) })),
    listeners: z.number().int().min(0),
    listenersNoOrigin: z.number().int().min(0),
    postMessageWildcard: z.number().int().min(0),
    sensitiveStorage: z.array(z.string()).describe("Só o nome da chave"),
    storageUses: z.number().int().min(0),
    websocketUses: z.number().int().min(0),
    routes: z.number().int().min(0),
    sourceMaps: z.number().int().min(0),
    sourceMapSources: z.number().int().min(0),
    secrets: z.number().int().min(0).describe("Só a contagem de indícios"),
  }),
  checklistHints: z.array(
    z.looseObject({
      code: z.string().describe("Código público do item, ex.: WSTG-SESS-02"),
      reasons: z.array(z.string()),
      points: z.array(z.string()),
      notApplicableDraft: z.union([z.string(), z.null()]).describe("Rascunho de justificativa de N/A. Orientação, não decisão"),
    }),
  ),
});

// ultimo-bundle.json, na pasta 4-Analysis/eht/. Ponteiro com versão própria.
export const PointerSchema = z.looseObject({
  schemaVersion: z.string().regex(/^1\.\d+$/),
  bundleId: BundleIdSchema,
  bundleHash: sha256,
  createdAt: isoDateTime,
  path: z.string().regex(/^bundles\/eht-\d{8}-\d{6}-[0-9a-f]{6}$/),
});

// Arquivo do bundle → esquema. Usado pelo gerador de esquemas JSON e pelos testes.
export const BUNDLE_FILE_SCHEMAS = {
  "manifesto.json": ManifestSchema,
  "engagement.json": EngagementFileSchema,
  "escopo.json": ScopeFileSchema,
  "endpoints.json": EndpointsFileSchema,
  "checklist.json": ChecklistFileSchema,
  "evidencias/indice.json": EvidenceIndexSchema,
  "vulnerabilidades.json": FindingsFileSchema,
  "sinais.json": SignalsFileSchema,
} as const;

// Esquema JSON com a mesma instância do zod que criou o esquema.
export function toJsonSchema(schema: z.ZodType): Record<string, unknown> {
  return z.toJSONSchema(schema, { target: "draft-2020-12" }) as Record<string, unknown>;
}
