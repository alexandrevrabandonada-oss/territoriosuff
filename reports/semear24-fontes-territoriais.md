# SEMEAR 2.4 — fontes e escalas de análise

| Fonte | Escala apropriada | Uso no portal |
| --- | --- | --- |
| [IBGE, Censo 2022](https://www.ibge.gov.br/estatisticas/sociais/populacao/22827-censo-demografico-2022.html?edicao=41852&t=downloads) | Bairro e setor quando divulgados | Comparar população, rendimento, saneamento e entorno para as mesmas áreas. Preservar o universo de cada variável e a edição da malha. |
| [INEA](https://www.inea.rj.gov.br/inea-publica-relatorio-de-avaliacao-da-qualidade-do-ar/) | Estação, poluente e período | Contexto ambiental histórico. A localização das estações não identifica a exposição de cada bairro. |
| [SINISA 2025, referência 2024](https://www.gov.br/cidades/pt-br/acesso-a-informacao/acoes-e-programas/saneamento/sinisa/resultados-sinisa/resultados-sinisa-2025) | Município e prestador, conforme o módulo | Verificar separadamente definições de atendimento e denominadores. Nenhuma agregação municipal deve ser distribuída por bairro ou setor. |
| [DATASUS Tabnet](https://datasus.saude.gov.br/informacoes-de-saude-tabnet/) | Conforme tabela, período e dimensão de residência ou ocorrência | Candidato a contexto municipal. A compatibilidade com as áreas do Atlas e a segurança de contagens pequenas precisam ser verificadas antes de qualquer integração. |

O segundo indicador do Atlas usa os mesmos recortes A e B. As bases permanecem independentes. A comparação não cria um índice de vulnerabilidade, não mede exposição e não substitui o CSV do indicador principal.

## Atualização verificável

1. Registrar, por entrada, órgão produtor, URL, versão ou data de publicação, referência temporal, escala, chave territorial, unidade, numerador, denominador e regra de ausência/supressão.
2. Guardar cada edição pública em pasta nova. Usar `node scripts/semear-file-integrity.mjs create <pasta> <manifesto.json>` e `verify` para registrar e conferir o inventário. O manifesto fica fora da pasta. Acrescentar separadamente o registro de proveniência, pois o hash sozinho não prova autoria.
3. Conferir chaves únicas, cobertura dos códigos, malha, universo e valores ausentes antes de incorporar. Comparar inventários entre edições e registrar diferenças. Atualizações exigem revisão, sem promover automaticamente arquivos coletados.
4. Vincular artigos, documentos e relatórios a recortes territoriais somente quando a associação estiver explicitada pela fonte. Manter evidências em suas escalas originais.
