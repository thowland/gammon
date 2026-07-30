/**
 * Application version — single source of truth for the displayed
 * version string.
 *
 * **This file is auto-managed.** The `.husky/pre-commit` hook runs
 * `scripts/bump-version.mjs` to bump the patch on every commit; the
 * script rewrites both `package.json` and this constant in lockstep
 * so npm metadata and the visible build version can never drift.
 * See `CLAUDE.md#Versioning`.
 */
export const APP_VERSION = '0.1.10';
