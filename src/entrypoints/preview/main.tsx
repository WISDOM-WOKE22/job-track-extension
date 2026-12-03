import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@/assets/fonts.css';
import '@/assets/theme.css';

// Preview: ?theme=dark|light, defaults to the OS setting.
document.documentElement.dataset.theme =
  new URLSearchParams(location.search).get('theme') ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
import { EmailCardForThread } from '@/features/email-card/EmailCardForThread';
import { JobsApp } from '@/features/jobs/JobsApp';
import { JobsSidebar } from '@/features/jobs/JobsSidebar';
import { JobsProvider, useJobs, type JobsView } from '@/features/jobs/store';
import { PopupApp } from '@/features/popup/PopupApp';
import { GmailChrome } from '@/features/preview/GmailChrome';
import { SegmentedControl } from '@/ui';

/**
 * Dev-only page (chrome-extension://<id>/preview.html, or the WXT dev server):
 * renders every surface with mock data so we can iterate on UI without Gmail.
 */
type Surface = 'jobs' | 'email' | 'popup';

function Jobs() {
  const { setView } = useJobs();
  return (
    <GmailChrome sidebarExtra={<JobsSidebar active="all" onSelect={() => setView('board' as JobsView)} />}>
      <JobsApp />
    </GmailChrome>
  );
}

function EmailPreview() {
  return (
    <GmailChrome sidebarExtra={<JobsSidebar active="interview" />}>
      <div className="h-full overflow-y-auto rounded-[20px] bg-surface px-12 pt-6 pb-10 font-gmail">
        <h1 className="mb-5 text-[22px] text-gmail-ink">
          Next steps: final round at Northwind{' '}
          <span className="ml-2 rounded bg-stage-soft px-2 py-0.5 align-middle text-xs font-medium text-stage-ink">Jobs/Interviewing</span>
        </h1>
        <EmailCardForThread thread={{ subject: 'Next steps: final round at Northwind', sender: { name: 'Dana Okafor', email: 'dana@northwind.io' } }} badge="Demo data" onViewApplication={() => {}} />
        <div className="mt-4">
          <EmailCardForThread thread={{ subject: 'Quick question about your portfolio', sender: { name: 'Jamie Park', email: 'jamie@acme.dev' } }} onViewApplication={() => {}} />
        </div>
        <div className="mt-6 max-w-[760px] space-y-3.5 pl-[52px] text-sm leading-[22px] text-gmail-ink">
          <p><b>Dana Okafor</b> &lt;dana@northwind.io&gt;</p>
          <p>Hi Alex,</p>
          <p>Great news! The panel really enjoyed speaking with you on Wednesday, and we'd love to move you forward to the final round: a 45-minute conversation with Amara Chen, our VP of Engineering.</p>
          <p>Would either of these times work? Thursday, Oct 28 at 2:00 PM or Friday, Oct 29 at 11:00 AM.</p>
        </div>
      </div>
    </GmailChrome>
  );
}

function PopupPreview() {
  return (
    <div className="flex flex-wrap gap-10 p-10">
      {(['welcome', 'syncing', 'done', 'home'] as const).map((s) => (
        <div key={s} className="flex flex-col gap-3">
          <p className="text-overline text-ink-3 uppercase">{s}</p>
          <div className="overflow-hidden rounded-[20px] shadow-lg">
            <PopupApp forceStep={s} frozenProgress={s === 'syncing' ? 0.78 : undefined} />
          </div>
        </div>
      ))}
    </div>
  );
}

// Deep links for screenshots/reviews: ?surface=jobs|email|popup&view=board|list&open=a-northwind
const params = new URLSearchParams(location.search);

function Preview() {
  const [surface, setSurface] = useState<Surface>((params.get('surface') as Surface) || 'jobs');
  return (
    <div className="min-h-screen bg-canvas">
      <div className="sticky top-0 z-50 flex items-center gap-4 border-b border-line bg-surface px-6 py-3">
        <span className="text-h3">UI preview</span>
        <SegmentedControl<Surface>
          value={surface}
          onChange={setSurface}
          options={[
            { value: 'jobs', label: 'Jobs in Gmail' },
            { value: 'email', label: 'Email card' },
            { value: 'popup', label: 'Popup' },
          ]}
        />
        <span className="text-caption text-ink-3">Mock data · no Gmail access needed</span>
      </div>
      <div className="p-6">
        <JobsProvider initialView={(params.get('view') as JobsView) || 'board'} initialSelected={params.get('open')}>
          {surface === 'jobs' && <Jobs />}
          {surface === 'email' && <EmailPreview />}
          {surface === 'popup' && <PopupPreview />}
        </JobsProvider>
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Preview />
  </StrictMode>,
);
