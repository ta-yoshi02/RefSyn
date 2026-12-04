#!/usr/bin/env node
// Development probe runner (ESCHER_JS_RUNNER): saves the escher-ts tasks it receives to $DUMP and
// then runs them with the unchanged working-tree adapter, so the synthesis result is the same.
import fs from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '../../../../../..');
const text = fs.readFileSync(0, 'utf8');
fs.writeFileSync(process.env.DUMP, text);
const { runRefsynTasksJson } = await import(pathToFileURL(join(root, 'runtime/refsyn-escher-adapter.mjs')).href);
process.stdout.write(runRefsynTasksJson(text, { quiet: true }));
