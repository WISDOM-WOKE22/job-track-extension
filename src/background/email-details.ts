/** Turn a Gmail `format=full` message into EmailDetails (headers, text/html bodies, attachment list). */
import type { EmailDetails } from '@/shared/types';
import { gmail } from './gmail-api';
import { messageParts } from './mime';

export { bodyForAi } from './mime';

const cache = new Map<string, EmailDetails>();

export async function getEmailDetails(gmailId: string): Promise<EmailDetails> {
  const hit = cache.get(gmailId);
  if (hit) return hit;
  const m = await gmail.getFull(gmailId);
  const h = (name: string) => m.payload.headers?.find((x) => x.name.toLowerCase() === name.toLowerCase())?.value ?? '';
  const out = messageParts(m);
  const details: EmailDetails = {
    gmailId: m.id,
    threadId: m.threadId,
    messageId: h('Message-ID').replace(/^<|>$/g, '') || undefined,
    subject: h('Subject') || '(no subject)',
    from: h('From'),
    to: h('To'),
    cc: h('Cc') || undefined,
    date: new Date(Number(m.internalDate)).toISOString(),
    text: out.text,
    html: out.html,
    attachments: out.attachments,
    labelIds: m.labelIds ?? [],
  };
  if (cache.size > 50) cache.delete(cache.keys().next().value!);
  cache.set(gmailId, details);
  return details;
}
