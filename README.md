# Docs board

Um mini Jira, só de leitura, que lê os `.md` de `docs/` direto do GitHub. Sem servidor, sem
configuração nos repos e sem nada para gerar: a página consulta a API do GitHub ao abrir e de novo a
cada 60 segundos.

## O que entra no board

Todo `.md` dentro de `docs/` (menos README) que tenha uma linha de status nas primeiras 20 linhas,
em qualquer um destes formatos, e todo handoff (`docs/**/handoffs/`):

```markdown
- **Status:** em andamento                       (handoff)
**Data:** 2026-11-27 · **Status:** proposta      (PRD)
Status: rascunho (2026-12-07). Ainda não...      (spec)
```

Também lê, se existirem: `Escopo`, `Proposta`, `Time`, `Responsável`, `Relacionados`.

- **Colunas:** o texto do status vira Aberto, Em andamento ou Feito (função `bucket` em
  `index.html`). O card mostra o texto original.
- **Prioridade:** bullets `- **Urgente.**`, `**Alto.**`, `**Médio.**`, `**Menor.**` que ainda não têm
  a linha `→` de fechamento. A mais alta pinta a borda do card e o ordena no topo.
- **Ligados:** SPEC-NNN e PRD-NNN citados no doc ou no "Relacionados", nos dois sentidos, mais os PRs
  abertos que citam o id no título ou no corpo.

## Uso

1. Abra `index.html` (pelo GitHub Pages ou servindo a pasta localmente:
   `python3 -m http.server 8765 --bind 127.0.0.1`).
2. Em "Repos e tokens", cole tokens **fine-grained só de leitura** (Contents, Pull requests e
   Metadata: Read). Um token por dono: um para a sua conta e um para cada organização.
3. Liste os repos, marque os que entram e salve.

Os tokens e a escolha de repos ficam só no localStorage do navegador. O código da página não tem
dado nenhum: quem abre sem token não vê nada.

## Teste

```bash
node test.mjs                          # self-check dos parsers
node test.mjs ~/meu-repo         # e um resumo contra os docs reais de um repo
```
