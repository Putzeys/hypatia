#!/usr/bin/env node
// Hypatia CLI. Run from a target repository, for example with `npx github:Putzeys/hypatia <command>`.
//   hypatia new "Title" [--priority high] [--owner name] [--scope "..."] [--task "..."] [--related SPEC-001] [--evidence path]
//   hypatia next-id            next free MDB ID (working tree and every fetched branch)
//   hypatia install            copy the md-board-onboarding skill into this repository (Claude Code and other agents)
//   hypatia validate           validate docs/board/ against MD Board v1
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCard, nextId, parseArgs } from '../.agents/skills/md-board-onboarding/scripts/new.mjs';
import { validateRepo } from '../.agents/skills/md-board-onboarding/scripts/validate.mjs';

const SKILL = resolve(dirname(fileURLToPath(import.meta.url)), '../.agents/skills/md-board-onboarding');

export function install(root, { force = false } = {}) {
  const target = join(resolve(root), '.agents/skills/md-board-onboarding');
  cpSync(SKILL, target, { recursive: true, force, errorOnExist: false });
  // Claude Code discovers skills in .claude/skills/; point it at the shared copy instead of duplicating it.
  const pointer = join(resolve(root), '.claude/skills/md-board-onboarding/SKILL.md');
  if (force || !existsSync(pointer)) {
    mkdirSync(dirname(pointer), { recursive: true });
    writeFileSync(pointer, `---
name: md-board-onboarding
description: Create, maintain and organize MD Board v1 work items in docs/board/ (Hypatia). Use to create the next card with the right ID, update a card's status after a change, or organize repository documentation.
---

Follow [the shared skill](../../../.agents/skills/md-board-onboarding/SKILL.md) and its contract. To create a card with the next free ID, run \`node .agents/skills/md-board-onboarding/scripts/new.mjs "Title" --priority medium\`.
`);
  }
  return { target, pointer };
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('/hypatia') || process.argv[1]?.endsWith('hypatia.mjs')) {
  const [command, ...args] = process.argv.slice(2);
  const options = parseArgs(args), root = options.dir || '.';
  try {
    if (command === 'new') { const { id, path } = createCard(root, options); console.log(`${id} created: ${path}`); }
    else if (command === 'next-id') console.log(nextId(root));
    else if (command === 'install') {
      const { target, pointer } = install(root, { force: 'force' in options });
      console.log(`Skill copied to ${target}\nClaude Code pointer: ${pointer}\nAdd to AGENTS.md: maintain docs/board/ alongside changes, following .agents/skills/md-board-onboarding/SKILL.md.`);
    } else if (command === 'validate') {
      const errors = validateRepo(root); errors.forEach((e) => console.error(e));
      if (errors.length) process.exitCode = 1; else console.log('MD Board v1: valid');
    } else {
      console.log('Usage: hypatia <new "Title" | next-id | install | validate> [options]');
      if (command) process.exitCode = 1;
    }
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
