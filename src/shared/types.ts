export type StageKey =
  | 'applied'
  | 'assessment'
  | 'interview'
  | 'offer'
  | 'rejected'
  | 'onboarding'
  | 'outreach'
  | 'alert';

/** ISO-8601 timestamp string. */
export type ISODate = string;

export interface Company {
  id: string;
  name: string;
  domain: string;
}

/** Who decided a stage: the AI, the keyword rules, or the user. */
export type DecidedBy = 'ai' | 'rules' | 'you';

/** One step in an application's journey, with why it happened. */
export interface StageChange {
  stage: StageKey;
  at: ISODate;
  by?: DecidedBy;
  /** AI confidence 0…1 when by = 'ai'. */
  confidence?: number;
  /** The email that caused the change. */
  emailId?: string;
}

export interface Contact {
  name: string;
  email: string;
  title?: string;
}

export interface Application {
  id: string;
  companyId: string;
  role: string;
  location: string;
  stage: StageKey;
  /** When each stage was reached (drives the journey in the drawer). */
  history: StageChange[];
  /** One-line summary of where things stand (AI later; manual/seeded for now). */
  summary?: string;
  contact?: Contact;
  salary?: string;
  link?: string;
  /** Hard deadline (take-home due, offer reply-by…). */
  deadline?: ISODate;
  deadlineLabel?: string;
  starred?: boolean;
  archived?: boolean;
  /** Created from an email the AI wasn't sure about: hidden from the pipeline until confirmed. */
  pending?: boolean;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export interface JobEmail {
  id: string;
  applicationId: string;
  from: string;
  fromEmail?: string;
  subject: string;
  snippet: string;
  stage: StageKey;
  /** Subtype shown on the category chip, e.g. "Next round", "Offer letter". */
  category: string;
  date: ISODate;
  unread?: boolean;
  archived?: boolean;
  /** Gmail API thread id (hex, e.g. "18c2f…"). Also accepted by Gmail web URLs. */
  threadId?: string;
  /** Gmail API message id (emails that came from Gmail sync). */
  gmailId?: string;
  /** RFC 822 Message-ID header: globally unique, works in Gmail search (rfc822msgid:). */
  messageId?: string;
  /** Gmail web thread id from the URL (e.g. "FMfcgz…"), learned when the user opens the email. */
  webThreadId?: string;
  /** Who sorted it, and how sure the AI was. */
  source?: DecidedBy;
  confidence?: number;
  /** Set when the AI was unsure: the stage it suggested waits for the user instead of being applied. */
  review?: EmailReview;
}

export interface EmailReview {
  /** What the AI suggested. */
  stage: StageKey;
  confidence: number;
  /** Applied on confirm. */
  summary?: string;
  nextStep?: { label: string; due?: ISODate };
  events?: IncomingEmail['events'];
}

/** Full email, fetched on demand from Gmail for the preview panel. */
export interface EmailDetails {
  gmailId: string;
  threadId: string;
  messageId?: string;
  subject: string;
  from: string;
  to: string;
  cc?: string;
  date: ISODate;
  /** text/plain part, if the email has one. */
  text?: string;
  /** text/html part (rendered as text in the UI, never as live HTML). */
  html?: string;
  attachments: { filename: string; mimeType: string; size: number }[];
  labelIds: string[];
}

export type EventKind = 'interview' | 'deadline' | 'offer' | 'outreach' | 'focus' | 'proposed';

export interface CalendarEvent {
  id: string;
  applicationId: string;
  title: string;
  start: ISODate;
  end: ISODate;
  kind: EventKind;
  stage: StageKey;
  meetUrl?: string;
}

/** "Not right?" corrections, kept so the classifier can learn per sender later. */
export interface SenderRule {
  domain: string;
  stage: StageKey | 'not-job';
  createdAt: ISODate;
}

export interface Settings {
  notify: Partial<Record<StageKey, boolean>>;
  onboarded: boolean;
  /** Set once Gmail is connected; absent means the data is demo data. */
  account?: { email: string };
  /** Add Jobs/<Stage> labels to classified emails in Gmail. */
  applyLabels: boolean;
  /** Sort with the AI relay when it's configured (falls back to keyword rules otherwise). */
  ai: boolean;
}

export interface JobsData {
  version: 1;
  companies: Company[];
  applications: Application[];
  emails: JobEmail[];
  events: CalendarEvent[];
  rules: SenderRule[];
  settings: Settings;
}

/** A classified Gmail message, ready to be merged into jobs data (rule-based now, AI later). */
export interface IncomingEmail {
  gmailId: string;
  threadId: string;
  date: ISODate;
  from: string;
  fromEmail: string;
  subject: string;
  snippet: string;
  unread: boolean;
  stage: StageKey;
  category: string;
  company: string;
  domain: string;
  role?: string;
  /** Sender is a real person (not a no-reply / applicant-tracking system). */
  personal: boolean;
  messageId?: string;

  /* Filled in when the AI pipeline sorted this email (absent for rule-based results). */
  source?: 'ai' | 'rules';
  /** Existing application the model matched this email to. */
  applicationId?: string;
  summary?: string;
  contact?: Contact;
  location?: string;
  salary?: string;
  nextStep?: { label: string; due?: ISODate };
  events?: { kind: 'interview' | 'deadline' | 'proposed'; title: string; start: ISODate; end?: ISODate; meetUrl?: string }[];
  confidence?: number;
}
