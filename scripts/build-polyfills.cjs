/**
 * Build-time polyfills loaded via `node --require` from npm scripts.
 *
 * Workbox's `serialize-javascript` (transitive dep of vite-plugin-pwa)
 * reads `globalThis.crypto`. That global was added in Node 19; on the
 * project's pinned Node 18 it's missing and the SW generation fails
 * with `crypto is not defined`. Bridge `node:crypto.webcrypto` into
 * the global slot so the build works on Node 18 *and* Node 19+.
 */
if (typeof globalThis.crypto === 'undefined') {
  const { webcrypto } = require('node:crypto');
  Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
}
