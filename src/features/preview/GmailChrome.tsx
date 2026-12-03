import type { ReactNode } from 'react';
import {
  Briefcase01Icon,
  Clock01Icon,
  FileEditIcon,
  FilterIcon,
  InboxIcon,
  Mail01Icon,
  Menu01Icon,
  PencilEdit02Icon,
  Search01Icon,
  SentIcon,
  Settings02Icon,
  StarIcon,
  AlertCircleIcon,
} from '@hugeicons/core-free-icons';
import { Avatar, Icon, cn } from '@/ui';

/**
 * Preview-only stand-in for Gmail's chrome (top bar + native nav), so the injected
 * Jobs UI can be developed without loading mail.google.com. Not shipped to Gmail.
 */
export function GmailChrome({ sidebarExtra, children }: { sidebarExtra?: ReactNode; children: ReactNode }) {
  const nav = [
    { icon: InboxIcon, label: 'Inbox', count: '2,341' },
    { icon: StarIcon, label: 'Starred' },
    { icon: Clock01Icon, label: 'Snoozed' },
    { icon: SentIcon, label: 'Sent' },
    { icon: FileEditIcon, label: 'Drafts', count: '4' },
  ];
  return (
    <div className="flex h-[1024px] w-[1440px] flex-col overflow-hidden bg-gmail-canvas font-gmail text-gmail-ink">
      <div className="flex h-16 shrink-0 items-center gap-4 px-4">
        <div className="flex w-[222px] items-center gap-4 pl-1 text-gmail-ink-2">
          <Icon icon={Menu01Icon} size={24} />
          <span className="flex items-center gap-2 text-[22px]">
            <Icon icon={Mail01Icon} size={26} /> Gmail
          </span>
        </div>
        <div className="flex h-12 w-[720px] items-center gap-3.5 rounded-3xl bg-gmail-search px-4 text-gmail-ink-2">
          <Icon icon={Search01Icon} size={20} />
          <span className="flex-1 text-base">Search mail</span>
          <Icon icon={FilterIcon} size={20} />
        </div>
        <span className="flex-1" />
        <div className="flex items-center gap-[18px] pr-1.5 text-gmail-ink-2">
          <Icon icon={AlertCircleIcon} size={22} />
          <Icon icon={Settings02Icon} size={22} />
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft py-[5px] pr-3 pl-1.5 font-sans text-caption text-brand-ink">
            <span className="inline-flex size-6 items-center justify-center rounded-full bg-brand text-white">
              <Icon icon={Briefcase01Icon} size={14} />
            </span>
            3 to do
          </span>
          <Avatar initials="A" size={32} />
        </div>
      </div>
      <div className="flex min-h-0 flex-1 pr-4 pb-4">
        <aside className="flex w-64 shrink-0 flex-col pt-2">
          <div className="pb-4 pl-2">
            <button type="button" className="flex h-14 items-center gap-3 rounded-2xl bg-gmail-compose pr-6 pl-[18px] text-sm font-medium">
              <Icon icon={PencilEdit02Icon} size={22} /> Compose
            </button>
          </div>
          {nav.map((n, i) => (
            <div key={n.label}>
              <div className={cn('mr-4 flex h-8 items-center gap-[18px] rounded-r-2xl pr-3 pl-[26px] text-sm', i === 0 && !sidebarExtra && 'bg-gmail-selected font-bold')}>
                <Icon icon={n.icon} size={20} className="text-gmail-ink-2" />
                <span className="flex-1">{n.label}</span>
                <span className="text-xs">{n.count}</span>
              </div>
              {/* Same slot the content script uses in real Gmail: right after Inbox */}
              {i === 0 && sidebarExtra}
            </div>
          ))}
        </aside>
        <main className="relative min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}
