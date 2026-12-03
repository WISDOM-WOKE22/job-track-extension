/**
 * Rule-based job-email classifier (v0). Deliberately conservative: it's better to miss an
 * email (user can "Track this email") than to fill Jobs with noise. The Mastra/AI pipeline
 * replaces `classify()` later with the same input/output, so nothing else changes.
 */
import type { IncomingEmail, SenderRule, StageKey } from '@/shared/types';
import type { MessageMeta } from './gmail-api';

const header = (m: MessageMeta, name: string) => m.payload?.headers?.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ?? '';

/** Applicant-tracking systems and job boards that send on a company's behalf. */
const ATS_DOMAINS = [
  'greenhouse.io', 'greenhouse-mail.io', 'lever.co', 'hire.lever.co', 'ashbyhq.com', 'myworkday.com', 'myworkdayjobs.com', 'workday.com',
  'smartrecruiters.com', 'icims.com', 'workable.com', 'jobvite.com', 'bamboohr.com', 'recruitee.com', 'teamtailor.com', 'personio.de',
  'successfactors.com', 'taleo.net', 'breezy.hr', 'jazzhr.com', 'rippling.com', 'gem.com', 'wellfound.com', 'otta.com',
];
const ALERT_SENDERS = ['jobs-noreply@linkedin.com', 'jobalerts-noreply@linkedin.com', 'noreply@indeed.com', 'alert@indeed.com', 'noreply@glassdoor.com'];
const FREE_MAIL = /^(gmail|googlemail|outlook|hotmail|live|yahoo|icloud|me|proton|protonmail|aol)\./i;

/** Gmail search used for the first scan: narrows 6 months of mail to plausible job emails. */
export const SCAN_QUERY = [
  'newer_than:180d',
  '-in:chats -category:social',
  '(',
  `from:(${ATS_DOMAINS.slice(0, 16).join(' OR ')})`,
  'OR subject:(application OR applying OR interview OR offer OR assessment OR "take-home" OR "next steps" OR candidacy OR position OR role OR opportunity OR recruiter)',
  ')',
].join(' ');

const RULES: { stage: StageKey; category: string; re: RegExp }[] = [
  { stage: 'rejected', category: 'Rejection', re: /unfortunately|not (be )?moving forward|move forward with other|other candidates|regret to inform|not been selected|position has been filled|decided not to proceed|won.t be progressing|will not be progressing/ },
  { stage: 'offer', category: 'Offer letter', re: /offer letter|pleased to offer|excited to offer|happy to offer|extend(ing)? (you )?an offer|job offer|offer of employment|your offer from/ },
  { stage: 'assessment', category: 'Assessment', re: /assessment|take[- ]home|coding (challenge|test|exercise)|hackerrank|codility|codesignal|testgorilla|technical (test|exercise|assignment)/ },
  { stage: 'interview', category: 'Interview', re: /interview|phone screen|schedule (a|your) (call|chat|time)|availability|next round|final round|onsite|on-site|meet the team|speak with you/ },
  { stage: 'applied', category: 'Received', re: /thank(s| you) for (applying|your application|your interest)|application (received|submitted|confirmation)|we.ve received your application|received your application|your application (to|for)/ },
  { stage: 'outreach', category: 'Recruiter', re: /came across your (profile|background)|reaching out|would you be (open|interested)|exciting opportunity|are you open to|opportunity at|interested in (chatting|a conversation)/ },
];

function interviewSubtype(text: string) {
  if (/final round/.test(text)) return 'Final round';
  if (/next round|move (you )?forward|next step/.test(text)) return 'Next round';
  if (/confirm|invitation|scheduled|calendar/.test(text)) return 'Scheduled';
  return 'Interview';
}

function parseFrom(raw: string): { name: string; email: string } {
  const m = raw.match(/^\s*"?([^"<]*)"?\s*<([^>]+)>/);
  if (m) return { name: m[1]!.trim() || m[2]!, email: m[2]!.trim().toLowerCase() };
  return { name: raw.trim(), email: raw.trim().toLowerCase() };
}

const titleCase = (s: string) => s.replace(/[-_.]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()).trim();

/** Company name from "Northwind via Greenhouse", "Northwind Recruiting", the subject, or the domain. */
function detectCompany(fromName: string, domain: string, subject: string, isAts: boolean): string | undefined {
  const via = fromName.match(/^(.+?)\s+(via|@)\s+/i);
  if (via) return via[1]!.trim();
  const cleaned = fromName.replace(/\b(careers?|recruiting|recruitment|talent( acquisition)?|hiring( team)?|jobs?|team|hr|people|no-?reply)\b/gi, '').replace(/[|·•\-–—,]+$/g, '').trim();
  const fromSubject = subject.match(/\b(?:at|from|with|to join)\s+([A-Z][\w&.\- ]{1,30}?)(?=[!.,:]|\s+(?:for|as|–|-)|$)/);
  if (isAts || FREE_MAIL.test(domain)) return fromSubject?.[1]?.trim() || (cleaned && cleaned.split(/\s+/).length <= 3 ? cleaned : undefined);
  const root = domain.replace(/^(mail|email|e|jobs|careers|hire|talent|notifications?)\./, '').split('.').slice(-2, -1)[0];
  // Prefer the subject's spelling ("Lumen Labs") when it matches the domain ("lumenlabs.com").
  const named = fromSubject?.[1]?.trim();
  if (named && root && named.toLowerCase().replace(/[^a-z0-9]/g, '') === root.toLowerCase()) return named;
  return root ? titleCase(root) : cleaned || undefined;
}

function detectRole(subject: string, snippet: string): string | undefined {
  const text = `${subject} ${snippet}`;
  const patterns = [
    /(?:for|to) (?:the |our )?(?:position of |role of )?([A-Z][A-Za-z0-9+#/&\- ,.()]{2,60}?)\s+(?:role|position|opening)\b/,
    /(?:application|applying|interview)\s+(?:for|to)\s+(?:the\s+)?([A-Z][A-Za-z0-9+#/&\- ,.()]{2,60}?)(?=\s+(?:at|with|role|position)\b|[.,!:]|$)/,
    /\b((?:Senior |Staff |Lead |Principal |Junior |Mid[- ]level )?(?:Frontend|Front-end|Backend|Back-end|Full[- ]?stack|Software|Product|Design|UI|UX|Data|ML|Mobile|iOS|Android|DevOps|Platform|QA)\s+(?:Engineer|Developer|Designer|Manager|Scientist|Analyst)(?: [IVX]+)?)\b/,
  ];
  for (const p of patterns) {
    const m = text.match(p);
    if (m?.[1]) return m[1].trim().replace(/\s+/g, ' ');
  }
  return undefined;
}

const SIGNALS = /\b(application|applied|applying|candidate|candidacy|interview|recruit\w*|hiring|position|role|offer|assessment|take[- ]home|onboarding|start date|opportunit\w+|talent)\b/i;

/**
 * Loose gate for the AI path: is this worth reading in full and sending to the model?
 * Wider than classify() (which needs a precise keyword hit), still skips alerts and muted senders.
 */
export function mightBeJob(m: MessageMeta, rules: SenderRule[]): boolean {
  const { email: fromEmail } = parseFrom(header(m, 'From'));
  const domain = fromEmail.split('@')[1] ?? '';
  if (ALERT_SENDERS.includes(fromEmail)) return false;
  if (rules.some((r) => r.stage === 'not-job' && (domain === r.domain || domain.endsWith(`.${r.domain}`)))) return false;
  if (m.labelIds?.some((l) => l === 'SPAM' || l === 'TRASH' || l === 'SENT' || l === 'DRAFT')) return false;
  return ATS_DOMAINS.some((d) => domain === d || domain.endsWith(`.${d}`)) || SIGNALS.test(`${header(m, 'Subject')} ${m.snippet}`);
}

export { parseFrom };

/** Returns null when the message isn't a job email (or the user said so via a sender rule). */
export function classify(m: MessageMeta, rules: SenderRule[]): IncomingEmail | null {
  const { name: fromName, email: fromEmail } = parseFrom(header(m, 'From'));
  const domain = fromEmail.split('@')[1] ?? '';
  const subject = header(m, 'Subject');
  const snippet = m.snippet.replace(/\s+/g, ' ').trim();
  const text = `${subject} ${snippet}`.toLowerCase();

  if (ALERT_SENDERS.includes(fromEmail)) return null; // job-alert digests aren't applications
  const rule = rules.find((r) => domain === r.domain || domain.endsWith(`.${r.domain}`));
  if (rule?.stage === 'not-job') return null;

  const isAts = ATS_DOMAINS.some((d) => domain === d || domain.endsWith(`.${d}`));
  const hit = rule ? { stage: rule.stage as StageKey, category: RULES.find((r) => r.stage === rule.stage)?.category ?? 'Update' } : RULES.find((r) => r.re.test(text));
  // Without an ATS sender, require a keyword match to count it as a job email.
  if (!hit && !isAts) return null;
  const stage = hit?.stage ?? 'applied';
  const company = detectCompany(fromName, domain, subject, isAts);
  if (!company) return null;

  return {
    gmailId: m.id,
    threadId: m.threadId,
    date: new Date(Number(m.internalDate)).toISOString(),
    from: fromName,
    fromEmail,
    subject: subject || '(no subject)',
    snippet,
    unread: Boolean(m.labelIds?.includes('UNREAD')),
    stage,
    category: stage === 'interview' ? interviewSubtype(text) : hit?.category ?? 'Update',
    company,
    domain: isAts || FREE_MAIL.test(domain) ? '' : domain,
    role: detectRole(subject, snippet),
    personal: !isAts && !/no-?reply|notifications?|mailer|careers@|jobs@/.test(fromEmail),
    messageId: header(m, 'Message-ID').replace(/^<|>$/g, '') || undefined,
  };
}
