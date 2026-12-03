import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Archive02Icon,
  Attachment01Icon,
  Briefcase01Icon,
  Cancel01Icon,
  Copy01Icon,
  LinkSquare02Icon,
  MoreHorizontalIcon,
  PencilEdit02Icon,
  SentIcon,
} from '@hugeicons/core-free-icons';
import { emailUrl, openCompose, openEmailInGmail } from '@/shared/links';
import { sendToBackground } from '@/shared/messages';
import { STAGES } from '@/shared/stages';
import { actions } from '@/shared/store';
import { toDate } from '@/shared/time';
import type { EmailDetails, StageKey } from '@/shared/types';
import { Avatar, Button, CategoryChip, Icon, IconButton, Menu, StageTile } from '@/ui';
import { useJobs } from './store';

const MOVE_TARGETS: StageKey[] = ['applied', 'assessment', 'interview', 'offer', 'rejected', 'outreach'];

/**
 * HTML → readable text without ever rendering the HTML: DOMParser builds an inert document
 * (no scripts run, no images load), then we keep text and link targets.
 */
function htmlToText(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script, style, head, title, meta').forEach((n) => n.remove());
  doc.querySelectorAll('a[href^="http"]').forEach((a) => {
    const href = a.getAttribute('href')!;
    const text = a.textContent?.trim() ?? '';
    if (text && text !== href && !text.includes(href)) a.textContent = `${text} (${href})`;
  });
  doc.querySelectorAll('br').forEach((n) => n.replaceWith('\n'));
  doc.querySelectorAll('p, h1, h2, h3, h4, table, blockquote').forEach((n) => n.append('\n\n'));
  doc.querySelectorAll('div, li, tr').forEach((n) => n.append('\n'));
  return (doc.body.textContent ?? '').replace(/ /g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** Split off quoted history ("On … wrote:" or a block of "> " lines). */
function splitQuoted(text: string): [string, string] {
  const m = text.match(/\n(On .{4,200}wrote:\s*\n|-{2,}\s*Original Message\s*-{2,}|From: .+\nSent: )/);
  if (m?.index !== undefined) return [text.slice(0, m.index).trim(), text.slice(m.index).trim()];
  const q = text.search(/\n>.*\n>/);
  return q > 0 ? [text.slice(0, q).trim(), text.slice(q).trim()] : [text, ''];
}

/** Plain text with clickable links. */
function Linkified({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s)<>"]+)/g);
  return (
    <>
      {parts.map((p, i) =>
        /^https?:\/\//.test(p) ? (
          <a key={i} href={p} target="_blank" rel="noopener noreferrer" className="break-all text-brand underline-offset-2 hover:underline">
            {p.length > 70 ? `${p.slice(0, 67)}…` : p}
          </a>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}

const parseAddress = (raw: string) => {
  const m = raw.match(/^\s*"?([^"<]*)"?\s*<([^>]+)>/);
  return m ? { name: m[1]!.trim() || m[2]!, email: m[2]!.trim() } : { name: raw.trim(), email: raw.trim() };
};

const kb = (n: number) => (n > 1_000_000 ? `${(n / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1000))} KB`);

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex gap-2 text-small">
      <span className="w-9 shrink-0 text-ink-3">{label}</span>
      <span className="min-w-0 flex-1 break-words text-ink-2">{children}</span>
    </div>
  );
}

/** Side panel with one email's full details, fetched live from Gmail. */
export function EmailPreview() {
  const { data, previewEmailId, closeEmailPreview, openApplication, showToast } = useJobs();
  const email = data.emails.find((e) => e.id === previewEmailId);
  const account = data.settings.account?.email;
  const [details, setDetails] = useState<EmailDetails | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const [error, setError] = useState('');
  const [showQuoted, setShowQuoted] = useState(false);
  const panel = useRef<HTMLElement>(null);

  useEffect(() => {
    setDetails(null);
    setShowQuoted(false);
    if (!email) return;
    panel.current?.focus();
    if (email.unread) actions.markEmailRead(email.id);
    if (!email.gmailId || !account) return setStatus('idle');
    setStatus('loading');
    let alive = true;
    sendToBackground({ type: 'getEmail', gmailId: email.gmailId })
      .then((r) => {
        if (!alive) return;
        if (r.ok && r.email) {
          setDetails(r.email);
          setStatus('idle');
        } else {
          setError(r.ok ? 'Email not found' : r.error);
          setStatus('error');
        }
      })
      .catch((e: unknown) => {
        if (!alive) return;
        setError(e instanceof Error ? e.message : String(e));
        setStatus('error');
      });
    return () => {
      alive = false;
    };
  }, [email?.id, email?.gmailId, account]); // eslint-disable-line react-hooks/exhaustive-deps

  const [body, quoted] = useMemo(() => {
    const text = details?.text?.trim() || (details?.html ? htmlToText(details.html) : '');
    return text ? splitQuoted(text) : ['', ''];
  }, [details]);

  if (!email) return null;
  const from = parseAddress(details?.from ?? `${email.from} <${email.fromEmail ?? ''}>`);
  const date = toDate(details?.date ?? email.date);
  const ref = { subject: email.subject, threadId: email.threadId ?? details?.threadId, webThreadId: email.webThreadId, messageId: email.messageId ?? details?.messageId };

  return (
    <div className="absolute inset-0 z-40 flex justify-end">
      <button type="button" aria-label="Close email" onClick={closeEmailPreview} className="absolute inset-0 cursor-default bg-ink/30" />
      <aside
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-label={email.subject}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            closeEmailPreview();
          }
        }}
        className="relative m-2 flex w-[640px] flex-col overflow-hidden rounded-3xl bg-surface shadow-lg outline-none"
      >
        {/* Toolbar */}
        <div className="flex items-center gap-2 border-b border-line px-4 py-3">
          <IconButton icon={Cancel01Icon} label="Close" onClick={closeEmailPreview} />
          <StageTile stage={email.stage} size="xs" />
          <CategoryChip stage={email.stage} label={email.category} />
          <span className="flex-1" />
          <Button size="m" icon={LinkSquare02Icon} onClick={() => openEmailInGmail(ref, account)}>
            Open in Gmail
          </Button>
          <Button
            size="m"
            variant="secondary"
            icon={SentIcon}
            onClick={() => openCompose({ to: from.email, subject: `Re: ${email.subject.replace(/^re:\s*/i, '')}`, body: `Hi ${from.name.split(' ')[0]},\n\n` })}
          >
            Reply
          </Button>
          <Menu
            width={210}
            trigger={({ toggle }) => <IconButton icon={PencilEdit02Icon} label="Move to stage" onClick={toggle} />}
            sections={[
              {
                title: 'Move this email to',
                items: MOVE_TARGETS.map((s) => ({
                  label: STAGES[s].label,
                  checked: s === email.stage,
                  lead: <StageTile stage={s} size="xs" />,
                  onSelect: () => {
                    actions.reclassifyEmail(email.id, s, false);
                    showToast(`Moved to ${STAGES[s].label}`);
                  },
                })),
              },
            ]}
          />
          <Menu
            width={220}
            trigger={({ toggle }) => <IconButton icon={MoreHorizontalIcon} label="More" onClick={toggle} />}
            sections={[
              {
                items: [
                  {
                    label: 'Copy link to email',
                    icon: Copy01Icon,
                    onSelect: () => void navigator.clipboard?.writeText(emailUrl(ref, account)).then(() => showToast('Link copied')),
                  },
                  {
                    label: 'View application',
                    icon: Briefcase01Icon,
                    onSelect: () => {
                      closeEmailPreview();
                      openApplication(email.applicationId);
                    },
                  },
                  {
                    label: 'Archive from Jobs',
                    icon: Archive02Icon,
                    danger: true,
                    onSelect: () => {
                      actions.archiveEmail(email.id);
                      closeEmailPreview();
                      showToast('Email archived from Jobs');
                    },
                  },
                ],
              },
            ]}
          />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-7 pt-6 pb-8">
          <h2 className="text-h1">{details?.subject ?? email.subject}</h2>

          {/* Sender + recipients */}
          <div className="mt-5 flex gap-3">
            <Avatar
              initials={from.name
                .split(/\s+/)
                .map((p) => p[0])
                .join('')
                .slice(0, 2)
                .toUpperCase()}
              size={40}
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-2">
                <span className="truncate text-body font-medium">{from.name}</span>
                <span className="truncate text-small text-ink-3">&lt;{from.email}&gt;</span>
                <span className="flex-1" />
                <span className="shrink-0 text-caption text-ink-3">
                  {date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })},{' '}
                  {date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
                </span>
              </div>
              {details && (
                <div className="mt-1.5 flex flex-col gap-0.5">
                  <Row label="To">{details.to || '—'}</Row>
                  {details.cc && <Row label="Cc">{details.cc}</Row>}
                </div>
              )}
            </div>
          </div>

          {/* Body */}
          <div className="mt-6 text-body leading-[22px] text-ink">
            {status === 'loading' && (
              <div className="flex flex-col gap-2.5" aria-label="Loading email">
                {[92, 100, 76, 88, 60].map((w, i) => (
                  <span key={i} style={{ width: `${w}%` }} className="h-3.5 animate-pulse rounded bg-sunken" />
                ))}
              </div>
            )}
            {status === 'error' && (
              <p className="rounded-xl bg-stage-soft px-3 py-2.5 text-small text-stage-ink">
                Couldn't load this email from Gmail ({error}). You can still open it in Gmail.
              </p>
            )}
            {details && (
              <>
                <div className="whitespace-pre-wrap break-words">{body ? <Linkified text={body} /> : <span className="text-ink-3">This email has no text content.</span>}</div>
                {quoted && (
                  <div className="mt-4">
                    <button type="button" onClick={() => setShowQuoted((v) => !v)} className="cursor-pointer rounded-full bg-sunken px-3 py-1 text-caption text-ink-2 hover:bg-hover">
                      {showQuoted ? 'Hide quoted text' : 'Show quoted text'}
                    </button>
                    {showQuoted && (
                      <div className="mt-3 border-l-2 border-line pl-3 whitespace-pre-wrap break-words text-small text-ink-2">
                        <Linkified text={quoted} />
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
            {!details && status === 'idle' && (
              <>
                <p className="whitespace-pre-wrap text-ink-2">{email.snippet}</p>
                <p className="mt-4 rounded-xl bg-canvas px-3 py-2.5 text-caption text-ink-3">
                  {account ? 'Only a preview is saved for this email. Open it in Gmail for the full message.' : 'Demo email: connect Gmail to load full messages here.'}
                </p>
              </>
            )}
          </div>

          {/* Attachments */}
          {details && details.attachments.length > 0 && (
            <div className="mt-6 flex flex-wrap gap-2">
              {details.attachments.map((a, i) => (
                <button
                  key={`${a.filename}-${i}`}
                  type="button"
                  onClick={() => openEmailInGmail(ref, account)}
                  title="Open in Gmail to download"
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-line px-3 py-2 text-small hover:bg-hover"
                >
                  <Icon icon={Attachment01Icon} size={16} className="text-ink-3" />
                  <span className="max-w-[220px] truncate">{a.filename}</span>
                  <span className="text-caption text-ink-3">{kb(a.size)}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
