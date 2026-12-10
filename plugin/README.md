# EHT Workbench

Extensão para o Caido dedicada à organização, documentação e entrega de Ethical Hacking Tests (EHT) pela Auditoria Interna de Segurança da Informação.

## Funcionalidades

- **Alvo e escopo:** cadastro do engajamento, hosts, superfícies avaliadas, perfis de acesso (com referência ao cofre de segredos) e sincronização de escopo com o Caido.
- **Endpoints e fila:** sincronização incremental do histórico HTTP com normalização conservadora, fila de requisições enviadas pelo menu de contexto, aba de visualização sanitizada na resposta e captura de evidências com ocultação de credenciais e dados sensíveis.
- **Checklist OWASP:** catálogo completo OWASP WSTG v4.2 (97 cenários) somado aos 10 cenários complementares de API, com separação de aplicabilidade, execução e resultado, além do painel derivado de cobertura.
- **Vulnerabilidades:** registro estruturado de achados com ponto de auditoria, classificação OWASP (Top 10 2021/2025 e API 2023), CWE, criticidade, CVSS opcional, ativos afetados, evidências vinculadas e referência opcional nos Findings do Caido.
- **Exportação:** geração local de planilha Excel (4 abas), relatório editável em Word (.docx), relatório HTML para leitura e pacote de revisão (.zip) com manifesto e checksums SHA-256.

## Instalação no Caido

1. Abra o Caido (`0.60.0` ou superior).
2. Acesse **Plugins → Install Package** e selecione `dist/plugin_package.zip`.
3. Abra **EHT Workbench** na barra lateral esquerda.
