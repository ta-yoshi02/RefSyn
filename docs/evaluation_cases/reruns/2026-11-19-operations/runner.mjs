#!/usr/bin/env node
// ESCHER_JS_RUNNER for this experiment: the working tree's adapter, run one hole task at a time so
// that each hole's time can be recorded (appended to $HOLE_TIMES as JSON lines). runRefsynTasks
// handles tasks independently, so the outcomes are those of the default runner.
import fs from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '../../../..');
const { runRefsynTasks } = await import(pathToFileURL(join(root, 'runtime/refsyn-escher-adapter.mjs')).href);
const tasks = JSON.parse(fs.readFileSync(0, 'utf8'));
const outcomes = [];
for (const task of tasks) {
  const start = process.hrtime.bigint();
  const [outcome] = runRefsynTasks([task], { quiet: true });
  const ms = Number(process.hrtime.bigint() - start) / 1e6;
  outcomes.push(outcome);
  if (process.env.HOLE_TIMES) fs.appendFileSync(process.env.HOLE_TIMES, JSON.stringify({ name: task.name, ms: Math.round(ms), success: outcome.success }) + '\n');
}
process.stdout.write(JSON.stringify(outcomes));
