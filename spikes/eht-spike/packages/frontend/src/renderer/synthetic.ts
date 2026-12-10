import { WSTG_V42_CATALOG } from "@eht-spike/shared";

export type SyntheticEngagementData = {
  engagement: {
    workName: string;
    systemName: string;
    startDate: string;
    endDate: string;
    leadAuditor: string;
    reviewer: string;
    hosts: Array<{ asset: string; domainOrIp: string; environment: string; notes: string }>;
    surfaces: Array<{ surface: string; applicable: "Sim" | "Nao"; specificScope: string; notes: string }>;
    profiles: Array<{ role: string; user: string; credentialOrigin: string; privilegeLevel: string }>;
  };
  checklist: Array<{
    owaspId: string;
    categoryCode: string;
    categoryName: string;
    title: string;
    description: string;
    status: "Ok" | "Falha" | "N/A" | "OOS" | "Pendente";
    evidenceNotes: string;
  }>;
  endpoints: Array<{
    index: number;
    domain: string;
    method: string;
    path: string;
  }>;
  findings: Array<{
    index: number;
    auditIssueRef?: string;
    title: string;
    owaspClassification: string;
    cwe: string;
    criticality: "Critica" | "Alta" | "Media" | "Baixa" | "Informativa";
    description: string;
    affectedAsset: string;
  }>;
  sampleRawEvidences: Array<{
    id: string;
    title: string;
    rawHttp: string;
  }>;
};

// 100% SYNTHETIC DATA — ZERO REAL BANK DATA
export function buildSyntheticDataset(): SyntheticEngagementData {
  const checklist = WSTG_V42_CATALOG.items.map((item, idx) => {
    let status: "Ok" | "Falha" | "N/A" | "OOS" | "Pendente" = "Pendente";
    let evidenceNotes = "";
    if (item.owaspId === "WSTG-INFO-01") {
      status = "OOS";
      evidenceNotes = "Fora de escopo: aplicacao interna de laboratorio sem exposicao a buscadores.";
    } else if (item.owaspId === "WSTG-INFO-02" || item.owaspId === "WSTG-INFO-06") {
      status = "Ok";
      evidenceNotes = "Mapeamento concluido em ambiente sintetico api.exemplo.local; sem anomalias.";
    } else if (item.owaspId === "WSTG-ATHZ-04") {
      status = "Falha";
      evidenceNotes = "Associado ao achado sintetico #1 (IDOR entre Perfil A e Perfil B).";
    } else if (idx % 7 === 0) {
      status = "N/A";
      evidenceNotes = "Nao aplicavel ao perfil arquitetural sintetico deste laboratorio.";
    }
    return {
      owaspId: item.owaspId,
      categoryCode: item.categoryCode,
      categoryName: item.categoryName,
      title: item.title,
      description: item.objectives[0] ?? item.title,
      status,
      evidenceNotes,
    };
  });

  return {
    engagement: {
      workName: "2026_LAB_001 - EHT Sintetico (Spike F0)",
      systemName: "Portal Corporativo Exemplo (Ambiente Lab)",
      startDate: "01/12/2026",
      endDate: "10/12/2026",
      leadAuditor: "Auditor Sintetico A",
      reviewer: "Revisor Sintetico B",
      hosts: [
        {
          asset: "Portal Web + API REST Exemplo",
          domainOrIp: "https://portal.exemplo.local",
          environment: "HML (Sintetico)",
          notes: "Backend API: https://api.exemplo.local/v1",
        },
      ],
      surfaces: [
        {
          surface: "Web / API",
          applicable: "Sim",
          specificScope: "portal.exemplo.local, api.exemplo.local",
          notes: "Baseline WSTG v4.2 (97 cenarios) + INST-API",
        },
        {
          surface: "Mobile / Wi-Fi / AD",
          applicable: "Nao",
          specificScope: "Fora do escopo do MVP F1",
          notes: "Previsto como expansao pos-MVP no modelo generico",
        },
      ],
      profiles: [
        {
          role: "Usuario Padrao A",
          user: "user.a@exemplo.local",
          credentialOrigin: "Cofre Corporativo (REF-LAB-001)",
          privilegeLevel: "Leitura e operacoes proprias",
        },
        {
          role: "Usuario Padrao B",
          user: "user.b@exemplo.local",
          credentialOrigin: "Cofre Corporativo (REF-LAB-002)",
          privilegeLevel: "Leitura e operacoes proprias (comparacao IDOR)",
        },
      ],
    },
    checklist,
    endpoints: [
      { index: 1, domain: "https://portal.exemplo.local", method: "GET", path: "/login" },
      { index: 2, domain: "https://api.exemplo.local", method: "POST", path: "/api/v1/auth/token" },
      { index: 3, domain: "https://api.exemplo.local", method: "GET", path: "/api/v1/contracts/{id}" },
      { index: 4, domain: "https://api.exemplo.local", method: "POST", path: "/api/v1/contracts/{id}/approve" },
      { index: 5, domain: "https://api.exemplo.local", method: "POST", path: "/graphql [op:GetAccountSummary]" },
      // Deliberate formula-injection test row for Spike S04 validation:
      { index: 6, domain: "https://api.exemplo.local", method: "GET", path: "=CMD|' /C calc'!A0" },
    ],
    findings: [
      {
        index: 1,
        auditIssueRef: "Ponto 01 de auditoria",
        title: "Acesso indevido a registros de outro usuario via referencia direta (IDOR / BOLA)",
        owaspClassification: "A01:2021 - Broken Access Control",
        cwe: "CWE-639",
        criticality: "Alta",
        description:
          "Utilizando token do Perfil A, chamadas GET /api/v1/contracts/{id} retornaram HTTP 200 com dados sinteticos pertencentes ao Perfil B sem validacao de ownership.",
        affectedAsset: "https://api.exemplo.local/api/v1/contracts/{id}",
      },
      {
        index: 2,
        auditIssueRef: "Ponto 02 de auditoria",
        title: "Teste de neutralizacao de Formula Injection e XSS em relatorios",
        owaspClassification: "A03:2021 - Injection",
        cwe: "CWE-1236",
        criticality: "Media",
        description:
          "+1+1 =HYPERLINK(\"http://evil.invalid\",\"clique\") <script>alert('xss-spike')</script> — payload sintetico para provar neutralizacao em XLSX e HTML offline.",
        affectedAsset: "https://portal.exemplo.local/export/test",
      },
      {
        index: 3,
        title: "Cabecalhos de versao expostos em respostas da API",
        owaspClassification: "A05:2021 - Security Misconfiguration",
        cwe: "CWE-200",
        criticality: "Informativa",
        description: "Respostas sinteticas retornam cabecalho X-Powered-By expondo stack interno.",
        affectedAsset: "https://api.exemplo.local/*",
      },
    ],
    sampleRawEvidences: [
      {
        id: "EV-001",
        title: "Comparacao IDOR - Requisicao Perfil A acessando recurso Perfil B",
        rawHttp: [
          "GET /api/v1/contracts/9002 HTTP/1.1",
          "Host: api.exemplo.local",
          "Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyX2EifQ.syntheticSigUserA12345",
          "Cookie: session_id=synthetic-session-user-a-99999",
          "",
          "--- RESPONSE ---",
          "HTTP/1.1 200 OK",
          "Content-Type: application/json",
          "",
          '{"contractId":9002,"owner":"user.b@exemplo.local","cpf":"123.456.789-01","status":"active"}',
        ].join("\r\n"),
      },
      {
        id: "EV-002",
        title: "Baseline - Requisicao Perfil B acessando proprio recurso",
        rawHttp: [
          "GET /api/v1/contracts/9002 HTTP/1.1",
          "Host: api.exemplo.local",
          "Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyX2IifQ.syntheticSigUserB67890",
          "Cookie: session_id=synthetic-session-user-b-88888",
          "",
          "--- RESPONSE ---",
          "HTTP/1.1 200 OK",
          "Content-Type: application/json",
          "",
          '{"contractId":9002,"owner":"user.b@exemplo.local","cpf":"123.456.789-01","status":"active"}',
        ].join("\r\n"),
      },
    ],
  };
}
