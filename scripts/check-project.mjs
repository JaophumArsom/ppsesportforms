/**
 * Cross-platform project check used locally and in GitHub Actions.
 * 1) Syntax-checks every JS/MJS file.
 * 2) Imports every browser module (except main.js) to catch missing exports.
 */
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const root = path.resolve(import.meta.dirname, '..');
const ignored = new Set(['node_modules', '.git', '.vercel', '.firebase', 'coverage']);

async function walk(dir, acc = []) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (ignored.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) await walk(full, acc);
    else if (/\.(js|mjs)$/.test(entry.name)) acc.push(full);
  }
  return acc;
}

const files = await walk(root);
let syntaxFailures = 0;
for (const file of files) {
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  } catch (error) {
    syntaxFailures += 1;
    console.error(`Syntax error: ${path.relative(root, file)}`);
    console.error(String(error.stderr ?? error.message));
  }
}

let importFailures = 0;
const srcFiles = files.filter((file) => (
  file.includes(`${path.sep}src${path.sep}`) && !file.endsWith(`${path.sep}main.js`)
));
for (const file of srcFiles) {
  try {
    await import(pathToFileURL(file).href);
  } catch (error) {
    importFailures += 1;
    console.error(`Import failed: ${path.relative(root, file)} - ${error.message}`);
  }
}

console.log(`Checked ${files.length} files · syntax failures: ${syntaxFailures} · import failures: ${importFailures}`);
if (syntaxFailures || importFailures) process.exit(1);
