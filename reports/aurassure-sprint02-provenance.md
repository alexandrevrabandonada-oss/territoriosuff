# Aurassure Sprint 02 — contrato local de proveniência

## Escopo

Este contrato audita a cadeia privada `aurassure_api_snapshots` → `refresh_measurements_staging()` → `aurassure_measurements_staging`. Ele não consulta o Supabase hospedado e não publica nem valida cientificamente medições.

O comentário 7028856619 da Issue #6 já documenta a auditoria de produção: 1.599 snapshots com SHA-256 recomputado sem divergências; 8.008 medições ligadas a snapshots; períodos de 900 segundos; sem órfãos, timestamps mais de cinco minutos no futuro, valores negativos ou chaves repetidas no staging. Essa evidência é citada, não reextraída. Os arquivos originais dos payloads não foram copiados para o repositório.

## Contrato

- `response_text` preserva a resposta original; `response_sha256` é SHA-256 dos bytes UTF-8 exatos. `response_json` precisa ser equivalente ao parse desse texto.
- Snapshots `stations` são verificados quanto a hash e espelho JSON, mas nunca entram na normalização de leituras.
- Para leituras `aggregate`, `measured_at` é o instante UTC derivado do epoch Unix em segundos do provedor. `America/Sao_Paulo` é apenas o fuso de apresentação; não participa da chave de idempotência.
- Períodos aceitos: 900, 3.600 e 86.400 segundos. Chave normalizada: estação + instante UTC + período.
- Uma observação repetida em snapshots diferentes usa a captura mais recente (`fetched_at`; desempate pelo UUID, como no SQL atual). Duplicatas conflitantes no mesmo snapshot são erro, pois o `DISTINCT ON` do SQL não deve escolher valores arbitrariamente.
- `provider_values` permanece sem conversão. O contrato não infere unidade pelo campo `default_unit`. Unidades de gases, calibração, firmware e metodologia permanecem explicitamente não verificadas; as linhas continuam `pending_units_calibration_and_methodology` e não publicáveis.
- Valores NO₂ negativos são evidência suspeita para revisão. Um número alto, isoladamente, não recebe classificação baseada em limiar em ppb enquanto a unidade do fluxo de API não estiver confirmada. Isso não altera a flag histórica `NO2_SUSPECT_SPIKE` dos resumos recebidos em texto: esses dados têm unidade **reportada**, ainda sem validação contra os CSVs ou documentação do fabricante.
- Cobertura é calculada em slots de 900 segundos; ausência de slot é lacuna, nunca zero. As janelas de cobertura fornecidas ao auditor são `[from_time, upto_time)`.

## Auditor local de exportação privada

O script é somente leitura e não tem cliente Supabase nem rede. A entrada JSON local precisa conter `snapshots` e `measurements`; pode conter `coverage_windows` com `station_id`, `from_time`, `upto_time` e `aggregation_period_seconds`. O resultado omite payload, valores, UUIDs e credenciais:

```powershell
node scripts/aurassure-provenance-audit.mjs C:\caminho\protegido\export.json --now 2026-11-20T12:00:00Z
```

Não versione exportações de snapshots ou medições. Os testes do repositório usam exclusivamente fixtures sintéticas.

## Regressões

```powershell
node scripts/aurassure-provenance-contract-test.mjs
node scripts/aurassure-provenance-pg17-test.mjs
```

O segundo comando usa Docker por padrão e exige uma imagem `postgres:17` já disponível, sem puxar imagens. Em Windows, também aceita `AURASSURE_PG17_MODE=native` com `PG17_BIN_DIR` apontando para binários PostgreSQL 17 existentes: cria um cluster descartável com autenticação SCRAM e senha aleatória, vincula TCP somente a `127.0.0.1`, executa os mesmos SQLs/asserts e para/remove o cluster. Nenhum serviço permanente é instalado.

## Limite científico atual

A proveniência técnica permite afirmar de qual snapshot veio cada valor e se a normalização reproduz a API. Ela não demonstra unidade física válida, calibração, firmware, incerteza, equivalência com método de referência ou adequação de média/AQI. Continuam necessários os CSVs brutos mencionados pela equipe e documentação rastreável do fabricante/instrumento antes de validação metrológica. A ingestão e a apresentação devem continuar separadas do histórico oficial INEA.

## Resultado da execução local

- `scripts/aurassure-provenance-contract-test.mjs`: aprovado com fixtures sintéticas e teste de privacidade do CLI.
- `scripts/aurassure-validate-summaries.mjs`: aprovado; a suspeita NO₂ `540.6` continua sinalizada como rótulo `ppb` informado pela fonte e pendente de confirmação, sem inferência científica.
- PostgreSQL 17.12 nativo Windows: **PASS**. `server_version_num=170012`; `SHOW listen_addresses` confirmou somente `127.0.0.1`; porta efêmera local `56510`; fixtures exclusivamente sintéticas; as cinco migrations e todos os asserts SQL existentes foram executados sem substituir PostgreSQL por mock/SQLite.
- Resultado do harness: 2 snapshots, 3 medições normalizadas, período `[900]`, 3 linhas pendentes de validação metrológica e 0 medições preliminares publicadas. Passaram SHA-256 dos snapshots, privacidade RLS das tabelas internas, grants de leitura pública permitidos, reconciliação 3/0 (idempotência), escolha do snapshot mais recente, NO₂ suspeito mantido privado, timestamp UTC independente do fuso da sessão, flags de valores ausentes e bloqueio da publicação não aprovada.
- Distribuição EDB usada: `postgresql-17.12-1-windows-x64-binaries.zip`, 386.263.884 bytes, SHA-256 `a2cd8a774389347b70be7748ac4a37ef43cb6ee539c5fc3e85ae264b15e4a04c`; assinatura Authenticode válida, `EnterpriseDB Corporation`. A assinatura do binário e o hash do ZIP foram conferidos antes da execução.
- Isolamento/limpeza: o cluster foi criado em `%TEMP%`, com senha aleatória efêmera, sem acesso a produção; `pg_ctl` confirmou parada; listener fechado; cluster e diretório dos binários removidos. Verificação final: 0 processos PostgreSQL do teste, 0 diretórios temporários do harness e 0 diretórios de extração EDB remanescentes.
- Docker: uma única tentativa de recuperação do daemon não restabeleceu o pipe `dockerDesktopLinuxEngine`; o teste foi então executado no modo nativo previsto.
- `node --check scripts/aurassure-provenance-pg17-test.mjs`, ESLint focal e `git diff --check`: aprovados após a adaptação.
- A auditoria privada de produção do comentário 7028856619 não foi refeita nem os payloads originais foram copiados; seus totais permanecem evidência histórica da Issue, não resultado novo desta execução.
- Nenhuma conexão ao Supabase hospedado ou alteração produtiva foi feita. A aprovação é **GO LOCAL PostgreSQL 17**, não homologação científica: unidades, calibração, firmware, incerteza e metodologia continuam pendentes dos CSVs originais e da documentação rastreável do fabricante.
