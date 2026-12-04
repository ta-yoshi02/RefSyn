#!/usr/bin/env node
// Development probe only (selected with ESCHER_JS_RUNNER): drops the components named in REFSYN_DROP
// (comma separated) from every task, then runs the working tree's adapter.
import fs from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '../../../../..');
const drop = new Set((process.env.REFSYN_DROP ?? '').split(',').filter(Boolean));
const tasks = JSON.parse(fs.readFileSync(0, 'utf8'));
for (const t of tasks) t.components = (t.components ?? []).filter((c) => !drop.has(c.name));
const { runRefsynTasksJson } = await import(pathToFileURL(join(root, 'runtime/refsyn-escher-adapter.mjs')).href);
process.stdout.write(runRefsynTasksJson(JSON.stringify(tasks), { quiet: true }));
