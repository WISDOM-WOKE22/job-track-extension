import {
  SentIcon,
  CodeIcon,
  Video01Icon,
  PartyIcon,
  CancelCircleIcon,
  Rocket01Icon,
  WavingHand01Icon,
  Notification03Icon,
} from '@hugeicons/core-free-icons';
import type { StageKey } from './types';

type IconSvg = typeof SentIcon;

export interface StageConfig {
  key: StageKey;
  label: string;
  icon: IconSvg;
  /** Tailwind classes kept literal so the compiler can see them. */
  text: string;
  bg: string;
  border: string;
}

/**
 * One color + one Hugeicon per stage. Only four stages carry a real hue
 * (interview, assessment, offer, rejected); the rest stay slate on purpose.
 */
export const STAGES: Record<StageKey, StageConfig> = {
  applied: { key: 'applied', label: 'Applied', icon: SentIcon, text: 'text-stage-applied', bg: 'bg-stage-applied', border: 'border-stage-applied' },
  assessment: { key: 'assessment', label: 'Assessment', icon: CodeIcon, text: 'text-stage-assessment', bg: 'bg-stage-assessment', border: 'border-stage-assessment' },
  interview: { key: 'interview', label: 'Interviewing', icon: Video01Icon, text: 'text-stage-interview', bg: 'bg-stage-interview', border: 'border-stage-interview' },
  offer: { key: 'offer', label: 'Offer', icon: PartyIcon, text: 'text-stage-offer', bg: 'bg-stage-offer', border: 'border-stage-offer' },
  rejected: { key: 'rejected', label: 'Rejected', icon: CancelCircleIcon, text: 'text-stage-rejected', bg: 'bg-stage-rejected', border: 'border-stage-rejected' },
  onboarding: { key: 'onboarding', label: 'Hired', icon: Rocket01Icon, text: 'text-stage-onboarding', bg: 'bg-stage-onboarding', border: 'border-stage-onboarding' },
  outreach: { key: 'outreach', label: 'Outreach', icon: WavingHand01Icon, text: 'text-stage-outreach', bg: 'bg-stage-outreach', border: 'border-stage-outreach' },
  alert: { key: 'alert', label: 'Job alert', icon: Notification03Icon, text: 'text-stage-alert', bg: 'bg-stage-alert', border: 'border-stage-alert' },
};

/** Board column order. */
export const PIPELINE: StageKey[] = ['applied', 'assessment', 'interview', 'offer', 'rejected'];

/** Sidebar order. */
export const SIDEBAR_STAGES: StageKey[] = ['applied', 'assessment', 'interview', 'offer', 'rejected', 'outreach', 'alert'];
