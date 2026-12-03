import { Tick02Icon } from '@hugeicons/core-free-icons';
import { Icon } from '@/ui';
import { AddJobDialog } from './AddJobDialog';
import { ApplicationDrawer } from './ApplicationDrawer';
import { EmailPreview } from './EmailPreview';
import { BoardView } from './board/BoardView';
import { JobsHeader } from './JobsHeader';
import { ListView } from './list/ListView';
import { useJobs } from './store';

/** The full Jobs page rendered inside Gmail's main panel. */
export function JobsApp({ onClose }: { onClose?: () => void }) {
  const { view, toast, addJob, closeAddJob, openApplication, showToast, data } = useJobs();
  // Until Gmail is connected, everything shown is demo data.
  const demo = !data.settings.account;
  return (
    // font-sans is explicit: Gmail's own font must never leak into the Jobs surface.
    <div className="relative flex h-full min-h-0 flex-col gap-[22px] overflow-hidden rounded-[20px] bg-surface pt-6 pl-7 font-sans text-ink">
      <div className="pr-7">
        <JobsHeader onClose={onClose} demo={demo} />
      </div>
      {view === 'board' && <BoardView />}
      {view === 'list' && <ListView />}
      <div className="h-5 shrink-0" />
      <ApplicationDrawer />
      <EmailPreview />
      <AddJobDialog
        open={addJob.open}
        onClose={closeAddJob}
        defaults={{ stage: addJob.stage }}
        onCreated={(id) => {
          showToast('Job added');
          openApplication(id);
        }}
      />
      {toast && (
        <div role="status" className="absolute bottom-6 left-6 z-[60] flex items-center gap-2.5 rounded-[14px] bg-inverse px-4 py-3 text-small font-medium text-on-inverse shadow-md">
          <Icon icon={Tick02Icon} size={16} className="text-brand-vivid" />
          {toast}
        </div>
      )}
    </div>
  );
}
