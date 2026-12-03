/**
 * Google sign-in via chrome.identity.launchWebAuthFlow (OAuth implicit flow).
 *
 * Why not getAuthToken: it only works in Google Chrome. launchWebAuthFlow works in every
 * Chromium browser (Arc, Edge, Brave…). Tokens last ~1 hour; we renew silently with
 * prompt=none and only show Google's window when the user must choose/consent.
 *
 * The access token lives in storage.session (memory only, cleared when the browser closes).
 */

const CLIENT_ID = (import.meta.env.WXT_GOOGLE_CLIENT_ID as string | undefined)?.trim();
const SCOPES = ['https://www.googleapis.com/auth/gmail.modify', 'openid', 'email'];
const TOKEN_KEY = 'jobs.auth.token';
const HINT_KEY = 'jobs.auth.account';

interface CachedToken {
  accessToken: string;
  expiresAt: number;
}

export const isConfigured = () => Boolean(CLIENT_ID);
export const redirectUri = () => browser.identity.getRedirectURL();

async function authorize(interactive: boolean, loginHint?: string): Promise<CachedToken> {
  if (!CLIENT_ID) throw new Error('Google client ID missing. Add WXT_GOOGLE_CLIENT_ID to .env (see README).');
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({
    client_id: CLIENT_ID,
    response_type: 'token',
    redirect_uri: redirectUri(),
    scope: SCOPES.join(' '),
    include_granted_scopes: 'true',
    prompt: interactive ? 'select_account' : 'none',
    ...(loginHint ? { login_hint: loginHint } : {}),
  }).toString();

  const result = await browser.identity.launchWebAuthFlow({ url: url.toString(), interactive });
  if (!result) throw new Error('Sign-in was cancelled.');
  const params = new URLSearchParams(new URL(result).hash.slice(1));
  const error = params.get('error');
  if (error) throw new Error(error === 'access_denied' ? 'Access was not granted.' : `Google sign-in error: ${error}`);
  const accessToken = params.get('access_token');
  if (!accessToken) throw new Error('No access token returned by Google.');
  if (!(params.get('scope') ?? '').includes('gmail.modify')) throw new Error('Gmail access was not granted. Please allow it to continue.');
  const token = { accessToken, expiresAt: Date.now() + Number(params.get('expires_in') ?? 3600) * 1000 };
  await browser.storage.session.set({ [TOKEN_KEY]: token });
  return token;
}

/** A valid access token: cached → silent renewal → (optionally) interactive. */
export async function getToken({ interactive = false } = {}): Promise<string> {
  const cached = (await browser.storage.session.get(TOKEN_KEY))[TOKEN_KEY] as CachedToken | undefined;
  if (cached && cached.expiresAt - Date.now() > 60_000) return cached.accessToken;
  const hint = (await browser.storage.local.get(HINT_KEY))[HINT_KEY] as string | undefined;
  try {
    if (hint) return (await authorize(false, hint)).accessToken;
  } catch (e) {
    if (!interactive) throw e;
  }
  if (!interactive) throw new Error('Not signed in.');
  return (await authorize(true, hint)).accessToken;
}

/** Drop the cached token (e.g. after a 401) so the next call renews it. */
export async function invalidateToken() {
  await browser.storage.session.remove(TOKEN_KEY);
}

/** Interactive sign-in; returns the account email. */
export async function connect(): Promise<string> {
  await invalidateToken();
  const token = (await authorize(true)).accessToken;
  const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: `Bearer ${token}` } });
  const info = (await res.json()) as { email?: string };
  if (!info.email) throw new Error('Could not read your Google account email.');
  await browser.storage.local.set({ [HINT_KEY]: info.email });
  return info.email;
}

export async function disconnect() {
  const cached = (await browser.storage.session.get(TOKEN_KEY))[TOKEN_KEY] as CachedToken | undefined;
  if (cached) await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(cached.accessToken)}`, { method: 'POST' }).catch(() => {});
  await browser.storage.session.remove(TOKEN_KEY);
  await browser.storage.local.remove(HINT_KEY);
}

export async function signedInAccount(): Promise<string | undefined> {
  return (await browser.storage.local.get(HINT_KEY))[HINT_KEY] as string | undefined;
}
