/**
 * Minimal typed client for the Gmail REST API (v1).
 * The Node `googleapis` library can't run in an extension service worker, so we call REST directly.
 * Handles token renewal on 401 and retries with backoff on 429 / 5xx.
 */
import { getToken, invalidateToken } from './auth';

const BASE = 'https://gmail.googleapis.com/gmail/v1/users/me';

export class GmailError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function call<T>(path: string, init: RequestInit = {}, attempt = 0): Promise<T> {
  const token = await getToken();
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...init.headers },
  });
  if (res.status === 401 && attempt === 0) {
    await invalidateToken();
    return call<T>(path, init, attempt + 1);
  }
  if ((res.status === 429 || res.status >= 500) && attempt < 4) {
    await new Promise((r) => setTimeout(r, 500 * 2 ** attempt + Math.random() * 250));
    return call<T>(path, init, attempt + 1);
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
    throw new GmailError(body.error?.message ?? `Gmail API ${res.status}`, res.status);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

export interface MessageRef {
  id: string;
  threadId: string;
}

export interface MessageMeta {
  id: string;
  threadId: string;
  historyId: string;
  internalDate: string;
  labelIds?: string[];
  snippet: string;
  payload?: { headers?: { name: string; value: string }[] };
}

export interface MessagePart {
  mimeType: string;
  filename?: string;
  headers?: { name: string; value: string }[];
  body?: { data?: string; size: number; attachmentId?: string };
  parts?: MessagePart[];
}

export interface MessageFull extends Omit<MessageMeta, 'payload'> {
  payload: MessagePart;
}

export interface GmailLabel {
  id: string;
  name: string;
  type?: 'system' | 'user';
}

export const gmail = {
  profile: () => call<{ emailAddress: string; historyId: string; messagesTotal: number }>('/profile'),

  listMessages: (q: string, pageToken?: string, maxResults = 100) =>
    call<{ messages?: MessageRef[]; nextPageToken?: string; resultSizeEstimate?: number }>(
      `/messages?${new URLSearchParams({ q, maxResults: String(maxResults), ...(pageToken ? { pageToken } : {}) })}`,
    ),

  /** Metadata only (headers + snippet): no message bodies are downloaded. */
  getMessage: (id: string) =>
    call<MessageMeta>(`/messages/${id}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date&metadataHeaders=Message-ID`),

  /** Full message (all MIME parts), used only when the user opens an email preview. */
  getFull: (id: string) => call<MessageFull>(`/messages/${id}?format=full`),

  history: (startHistoryId: string, pageToken?: string) =>
    call<{ history?: { messagesAdded?: { message: MessageRef }[] }[]; historyId: string; nextPageToken?: string }>(
      `/history?${new URLSearchParams({ startHistoryId, historyTypes: 'messageAdded', ...(pageToken ? { pageToken } : {}) })}`,
    ),

  labels: () => call<{ labels: GmailLabel[] }>('/labels'),

  createLabel: (name: string) =>
    call<GmailLabel>('/labels', { method: 'POST', body: JSON.stringify({ name, labelListVisibility: 'labelShow', messageListVisibility: 'show' }) }),

  batchModify: (ids: string[], addLabelIds: string[], removeLabelIds: string[] = []) =>
    call<void>('/messages/batchModify', { method: 'POST', body: JSON.stringify({ ids, addLabelIds, removeLabelIds }) }),
};

export const header = (m: MessageMeta, name: string) => m.payload?.headers?.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ?? '';

/** Run async work over items with a concurrency cap (keeps us well under Gmail's per-user quota). */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, i: number) => Promise<R>, onEach?: (done: number) => void): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  let done = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]!, i);
        onEach?.(++done);
      }
    }),
  );
  return out;
}
