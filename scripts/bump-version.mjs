#!/usr/bin/env node
/**
 * Bumps the patch component of the app version by 1 and writes the
 * new value back to both `package.json` and `src/version.ts` so npm
 * metadata and the runtime constant stay in lockstep. Called from
 * `.husky/pre-commit` so every commit carries a fresh version.
 *
 * Design notes:
 *   - Idempotent within a single commit: the hook calls it once and
 *     re-stages the files — there's no second run before the commit
 *     closes.
 *   - Survives `--amend` cleanly. An amend will re-bump and re-stage;
 *     the amended commit carries the next patch. That's the intended
 *     semantics (every recorded commit ships its own version), at
 *     the cost of a non-monotonic relationship to the patch counter
 *     during rebase-edit workflows. We accept that for simplicity.
 *   - Failures bubble up and abort the commit.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '..');
const packageJsonPath = resolve(repoRoot, 'package.json');
const versionTsPath = resolve(repoRoot, 'src', 'version.ts');

const rawPkg = readFileSync(packageJsonPath, 'utf8');
const pkg = JSON.parse(rawPkg);

const parts = String(pkg.version).split('.');
if (parts.length !== 3 || parts.some((p) => !/^\d+$/.test(p))) {
  console.error(`bump-version: unexpected version shape in package.json: ${pkg.version}`);
  process.exit(1);
}
const [major, minor, patch] = parts.map((p) => Number(p));
const next = `${major}.${minor}.${patch + 1}`;
pkg.version = next;

const hasTrailingNewline = rawPkg.endsWith('\n');
writeFileSync(packageJsonPath, JSON.stringify(pkg, null, 2) + (hasTrailingNewline ? '\n' : ''));

const rawTs = readFileSync(versionTsPath, 'utf8');
const updated = rawTs.replace(/(export const APP_VERSION\s*=\s*')[^']*(')/, `$1${next}$2`);
if (updated === rawTs) {
  console.error(`bump-version: could not find APP_VERSION literal in src/version.ts`);
  process.exit(1);
}
writeFileSync(versionTsPath, updated);

console.log(`bump-version: ${parts.join('.')} -> ${next}`);
