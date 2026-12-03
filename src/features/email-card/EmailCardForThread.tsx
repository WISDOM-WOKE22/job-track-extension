import { useEffect, useState } from 'react';
import { Briefcase01Icon, PlusSignIcon, Tick02Icon } from '@hugeicons/core-free-icons';
import { AddJobDialog } from '@/features/jobs/AddJobDialog';
import { actions, companyOf, findEmailForThread, useJobsData } from '@/shared/store';
import { Button, Icon } from '@/ui';
import { EmailJobCard } from './EmailJobCard';

export interface OpenThread {
  subject: string;
  /** Gmail's internal thread id (same as the API's), read from the page. */
  legacyThreadId?: string;
  /** Web thread id from the URL. */
  webThreadId?: string;
  sender?: { name: string; email: string };
}

/**
 * Decides what to show above an open email:
 *  - tracked email → full Jobs card,
 *  - anything else → a slim "Track this email" bar (manual tracking, no AI needed).
 */
export function EmailCardForThread({ thread, badge, onViewApplication }: { thread: OpenThread; badge?: string; onViewApplication: (appId: string) => void }) {
  const data = useJobsData();
  const [adding, setAdding] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const email = data ? findEmailForThread(data, thread) : undefined;
  const app = email && data?.applications.find((a) => a.id === email.applicationId && !a.archived);

  // Learn the web thread id the first time an email is opened, so later matches are exact.
  useEffect(() => {
    if (email && thread.webThreadId && email.webThreadId !== thread.webThreadId) actions.setWebThread(email.id, thread.webThreadId);
    if (email?.unread) actions.markEmailRead(email.id);
  }, [email, thread.webThreadId]);

  useEffect(() => {
    if (!note) return;
    const t = window.setTimeout(() => setNote(null), 3000);
    return () => window.clearTimeout(t);
  }, [note]);

  if (!data) return null;

  if (email && app) {
    return (
      <div className="flex flex-col gap-2">
        <EmailJobCard data={data} email={email} app={app} company={companyOf(data, app)} badge={badge ?? (data.settings.account ? undefined : 'Demo data')} onViewApplication={() => onViewApplication(app.id)} onChanged={setNote} />
        {note && (
          <p role="status" className="inline-flex items-center gap-1.5 self-start rounded-full bg-inverse px-3 py-1.5 font-sans text-caption text-on-inverse">
            <Icon icon={Tick02Icon} size={14} /> {note}
          </p>
        )}
      </div>
    );
  }

  const domain = thread.sender?.email.split('@')[1] ?? '';
  const guessCompany = domain && !/gmail|outlook|yahoo|hotmail|icloud|greenhouse|lever|workday|ashby/i.test(domain) ? domain.split('.').slice(-2, -1)[0] ?? '' : '';
  return (
    <>
      <div className="flex items-center gap-3 rounded-2xl border border-dashed border-line-strong px-4 py-2.5 font-sans text-ink">
        <Icon icon={Briefcase01Icon} size={18} className="text-ink-3" />
        <span className="flex-1 text-small text-ink-2">{note ?? 'Is this about a job? Track it in Jobs to follow the application.'}</span>
        <Button variant="soft" icon={PlusSignIcon} onClick={() => setAdding(true)}>
          Track this email
        </Button>
      </div>
      <AddJobDialog
        fixed
        open={adding}
        onClose={() => setAdding(false)}
        title="Track this email"
        defaults={{
          company: guessCompany ? guessCompany[0]!.toUpperCase() + guessCompany.slice(1) : '',
          contactName: thread.sender?.name,
          contactEmail: thread.sender?.email,
          email: { subject: thread.subject, from: thread.sender?.name ?? 'Unknown sender', fromEmail: thread.sender?.email, threadId: thread.legacyThreadId, webThreadId: thread.webThreadId },
        }}
        onCreated={() => setNote('Tracked in Jobs')}
      />
    </>
  );
}
