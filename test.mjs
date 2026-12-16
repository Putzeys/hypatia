// Self-check dos parsers do index.html. Uso: node test.mjs [pasta de um repo com docs/]
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import assert from "node:assert/strict";

const html = readFileSync(new URL("./index.html", import.meta.url), "utf8");
const src = html.split("<script>")[1].split("// ---------- GitHub")[0];
const module = { exports: {} };
new Function("module", "localStorage", "document", src)(module, {}, {});
const { parseDoc, bucket, openPriority } = module.exports;

// handoff com cabeçalho e bullets
const h = parseDoc("docs/skill/x/handoffs/2026-12-08-de-produto-para-dev.md", `# De produto para dev

- **Status:** em andamento
- **Escopo:** Envs e logs
- **Responsável:** ana, bruno
- **Relacionados:** SPEC-063, PR #326

## Para putzeys

- **Urgente.** Fazer A.
  → ✅ 2026-12-16: feito.
- **Alto.** Fazer B. Ver SPEC-068.
- **Menor.** Fazer C.
`);
assert.equal(h.type, "Handoff");
assert.equal(h.status, "em andamento");
assert.equal(h.bucket, 1);
assert.equal(h.responsavel, "ana, bruno");
assert.equal(h.prio, "Alto", "o Urgente está fechado com →");
assert.deepEqual(h.mentions.sort(), ["SPEC-063", "SPEC-068"]);
assert.equal(h.date, "2026-12-08");

// PRD numa linha com ·
const p = parseDoc("docs/prd/PRD-003-x.md", "# PRD-003 — X\n\n**Data:** 2026-11-27 · **Status:** proposta (Fase 0) · **Pendências:** #240\n");
assert.equal(p.status, "proposta (Fase 0)");
assert.equal(p.id, "PRD-003");
assert.equal(p.bucket, 0);

// spec no formato "Status: ..."
const s = parseDoc("docs/specs/SPEC-061-x.md", "# SPEC-061 — X\n\nStatus: rascunho (2026-12-07). Ainda não implementado.\n");
assert.equal(s.bucket, 0);
assert.equal(s.status, "rascunho (2026-12-07)");
assert.equal(bucket("rascunho. Ainda não implementado", ""), 0);
assert.equal(bucket("implementado no branch feat/x", ""), 1);
assert.equal(bucket("implementada e em produção", ""), 2);
assert.equal(bucket("completo (2026-12-16)", ""), 2);
assert.equal(bucket("abortada (2026-12-08)", ""), 2);
assert.equal(bucket("código na `main` (PR #320)", ""), 2);
assert.equal(openPriority("- **Médio.** x\n"), "Médio");
assert.equal(parseDoc("docs/ops/x.md", "# X\nsem status\n"), null);

// contra um repo real, se passado
const root = process.argv[2];
if (root) {
  const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
  const docs = walk(join(root, "docs")).filter((f) => f.endsWith(".md") && !f.endsWith("README.md"))
    .map((f) => parseDoc(relative(root, f), readFileSync(f, "utf8"))).filter(Boolean);
  const count = [0, 1, 2].map((b) => docs.filter((d) => d.bucket === b).length);
  console.log(`${docs.length} docs no board: aberto ${count[0]}, em andamento ${count[1]}, feito ${count[2]}`);
  for (const d of docs.filter((d) => d.type === "Handoff")) console.log(`  ${d.date} ${d.status} | ${d.prio || "-"} | ${d.responsavel}`);
  console.log("status distintos:", [...new Set(docs.map((d) => `${["A", "E", "F"][d.bucket]} ${d.status.slice(0, 40)}`))].sort().join("\n  "));
}
console.log("ok");
