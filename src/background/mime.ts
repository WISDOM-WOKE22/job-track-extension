/** Gmail MIME helpers: decode bodies, list attachments, plain text for the AI pipeline. No browser APIs. */
import type { EmailDetails } from '../shared/types';
import type { MessageFull, MessagePart } from './gmail-api';

/** Gmail bodies are base64url; decode to UTF-8 text. */
function decode(data?: string): string {
  if (!data) return '';
  const bin = atob(data.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder('utf-8').decode(bytes);
}

function walk(part: MessagePart, out: { text?: string; html?: string; attachments: EmailDetails['attachments'] }) {
  if (part.filename && (part.body?.attachmentId || part.body?.size)) {
    out.attachments.push({ filename: part.filename, mimeType: part.mimeType, size: part.body?.size ?? 0 });
  } else if (part.mimeType === 'text/plain' && !out.text) {
    out.text = decode(part.body?.data);
  } else if (part.mimeType === 'text/html' && !out.html) {
    out.html = decode(part.body?.data);
  }
  for (const p of part.parts ?? []) walk(p, out);
}

/** Bodies + attachment list of a full message. */
export function messageParts(m: MessageFull) {
  const out: { text?: string; html?: string; attachments: EmailDetails['attachments'] } = { attachments: [] };
  walk(m.payload, out);
  return out;
}

/**
 * Plain text for the AI pipeline. Service workers have no DOMParser, so HTML is reduced with regexes:
 * good enough for classification (the UI preview uses a real parser).
 */
export function bodyForAi(m: MessageFull, max = 6000): string {
  const { text, html } = messageParts(m);
  let t = text?.trim();
  if (!t && html) {
    t = html
      .replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<a\s[^>]*href="(https?:[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, '$2 ($1)')
      .replace(/<(br|\/p|\/div|\/li|\/tr|\/h\d)[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  }
  t = (t ?? m.snippet ?? '')
    .replace(/[ \t]+/g, ' ')
    .replace(/^ +| +$/gm, '')
    .replace(/\n\s*\n\s*\n+/g, '\n\n')
    // Earlier replies add little and cost tokens: cut at the first quote header.
    .split(/\n(?:On .{4,200}wrote:|-{2,}\s*Original Message|From: .+\nSent: )/)[0]!
    .trim();
  return t.length > max ? `${t.slice(0, max)}\n[…truncated]` : t;
}
