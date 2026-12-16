// Legacy parser regression checks. Usage: node test.mjs [repository with docs/]
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import assert from "node:assert/strict";

const html = readFileSync(new URL("./index.html", import.meta.url), "utf8");
const src = html.split("<script>")[1].split("// ---------- GitHub")[0];
const module = { exports: {} };
new Function("module", "localStorage", "document", src)(module, {}, {});
const { parseDoc, bucket, openPriority, openItems } = module.exports;

// Portuguese legacy handoff headers and priority bullets remain readable.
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
assert.equal(h.owner, "ana, bruno");
assert.equal(h.prio, "High", "the urgent task was closed with →");
assert.deepEqual(h.mentions.sort(), ["SPEC-063", "SPEC-068"]);
assert.equal(h.date, "2026-12-08");

// Legacy inline PRD metadata separated by ·.
const p = parseDoc("docs/prd/PRD-003-x.md", "# PRD-003 — X\n\n**Data:** 2026-11-27 · **Status:** proposta (Fase 0) · **Pendências:** #240\n");
assert.equal(p.status, "proposta (Fase 0)");
assert.equal(p.id, "PRD-003");
assert.equal(p.bucket, 0);

// Legacy free-text spec status.
const s = parseDoc("docs/specs/SPEC-061-x.md", "# SPEC-061 — X\n\nStatus: rascunho (2026-12-07). Ainda não implementado.\n");
assert.equal(s.bucket, 0);
assert.equal(s.status, "rascunho (2026-12-07)");
assert.equal(bucket("rascunho. Ainda não implementado", ""), 0);
assert.equal(bucket("implementado no branch feat/x", ""), 1);
assert.equal(bucket("implementada e em produção", ""), 2);
assert.equal(bucket("completo (2026-12-16)", ""), 2);
assert.equal(bucket("abortada (2026-12-08)", ""), 2);
assert.equal(bucket("código na `main` (PR #320)", ""), 2);
assert.equal(openPriority("- **Médio.** x\n"), "Medium");
assert.equal(parseDoc("docs/ops/x.md", "# X\nsem status\n"), null);

// Open priorities and checklists exclude examples and closed items.
assert.deepEqual(h.pending, [
  { priority: "High", text: "Fazer B. Ver SPEC-068." },
  { priority: "Low", text: "Fazer C." }
]);
assert.deepEqual(openItems(`- [x] Já entregue.
- [ ] Revisar [cadastro](https://example.com) com **Ana**.
- **Urgente.** Ajustar acesso.
  → entregue.
- [ ] Encerrado com registro.
  → feito.
- **Médio.** Conferir mensagens.
`), [
  { priority: "Medium", text: "Conferir mensagens." },
  { priority: "", text: "Revisar cadastro com Ana." }
]);
assert.deepEqual(openItems("```markdown\n- [ ] Apenas exemplo\n- **Urgente.** Exemplo\n```\n- [ ] Tarefa real"), [{ priority: "", text: "Tarefa real" }]);
assert.equal(openPriority("- [ ] Sem prioridade declarada"), "");
assert.deepEqual(openItems("Texto sem tarefas"), []);
assert.equal(bucket("cancelado", ""), 2);

// Optionally summarize a real repository.
const root = process.argv[2];
if (root) {
  const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
  const docs = walk(join(root, "docs")).filter((f) => f.endsWith(".md") && !f.endsWith("README.md"))
    .map((f) => parseDoc(relative(root, f), readFileSync(f, "utf8"))).filter(Boolean);
  const count = [0, 1, 2].map((b) => docs.filter((d) => d.bucket === b).length);
  console.log(`${docs.length} board documents: to do ${count[0]}, in progress ${count[1]}, closed ${count[2]}`);
  for (const d of docs.filter((d) => d.type === "Handoff")) console.log(`  ${d.date} ${d.status} | ${d.prio || "-"} | ${d.owner}`);
  console.log("distinct statuses:", [...new Set(docs.map((d) => `${["A", "E", "F"][d.bucket]} ${d.status.slice(0, 40)}`))].sort().join("\n  "));
}
console.log("ok");
