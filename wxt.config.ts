import { readFileSync } from 'node:fs';
import { defineConfig } from 'wxt';
import tailwindcss from '@tailwindcss/vite';

/**
 * Public half of the extension's signing key. Pinning it keeps the extension ID stable
 * (dlpnggcjebmfdddoiahgjfjpngapfmpc) across machines and reloads, which Google OAuth
 * needs for its redirect URI: https://<id>.chromiumapp.org/
 * The private key (keys/extension.pem) is git-ignored and only needed to sign store builds.
 */
const manifestKey = readFileSync('keys/manifest-key.txt', 'utf8').trim();

/** WXT_RELAY_URL from .env, so the worker may call the AI relay (any port on localhost in dev). */
function relayOrigin(): string | undefined {
  try {
    const line = readFileSync('.env', 'utf8').split('\n').find((l) => l.startsWith('WXT_RELAY_URL='));
    const url = line?.slice('WXT_RELAY_URL='.length).trim();
    if (!url) return undefined;
    const u = new URL(url);
    return `${u.protocol}//${u.hostname}/*`;
  } catch {
    return undefined;
  }
}
const relay = relayOrigin();

// https://wxt.dev/api/config.html
export default defineConfig({
  srcDir: 'src',
  // Visible build folder (".output" is hidden in macOS file pickers).
  // Dev build → dist/chrome-mv3-dev · Production build → dist/chrome-mv3
  outDir: 'dist',
  modules: ['@wxt-dev/module-react'],
  vite: () => ({
    plugins: [tailwindcss()],
  }),
  manifest: {
    key: manifestKey,
    name: 'Jobs for Gmail',
    description: 'Every job email, organized: applications, interviews and offers inside Gmail.',
    permissions: ['storage', 'alarms', 'identity', 'notifications'],
    host_permissions: [
      'https://mail.google.com/*',
      'https://gmail.googleapis.com/*',
      'https://www.googleapis.com/*',
      'https://oauth2.googleapis.com/*',
      ...(relay ? [relay] : []),
    ],
  },
});
