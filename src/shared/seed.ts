/**
 * Demo data, generated relative to "now" so dates always look current
 * (interviews this week, emails from the last days). Companies are fictional.
 */
import type { Application, CalendarEvent, Company, JobEmail, JobsData, StageKey } from './types';
import { addDays, addWorkdays, atTime, iso, now } from './time';

const companies: Company[] = [
  { id: 'northwind', name: 'Northwind', domain: 'northwind.io' },
  { id: 'lumen', name: 'Lumen Labs', domain: 'lumenlabs.com' },
  { id: 'kestrel', name: 'Kestrel AI', domain: 'kestrel.ai' },
  { id: 'halcyon', name: 'Halcyon Health', domain: 'halcyon.health' },
  { id: 'mosaic', name: 'Mosaic', domain: 'mosaic.design' },
  { id: 'plinth', name: 'Plinth', domain: 'plinth.dev' },
  { id: 'orbital', name: 'Orbital', domain: 'orbital.space' },
  { id: 'fieldnote', name: 'Fieldnote', domain: 'fieldnote.app' },
  { id: 'brightwave', name: 'Brightwave', domain: 'brightwave.co' },
  { id: 'quill', name: 'Quill & Co', domain: 'quill.co' },
  { id: 'stellar', name: 'Stellar', domain: 'stellar.space' },
];

export function createSeed(): JobsData {
  const t = now();
  const ago = (days: number, hours = 0) => iso(new Date(t.getTime() - (days * 24 + hours) * 3600_000));
  const work = (n: number, h: number, m = 0) => atTime(addWorkdays(t, n), h, m);
  const yesterdayWork = (() => {
    let d = addDays(t, -1);
    while (d.getDay() === 0 || d.getDay() === 6) d = addDays(d, -1);
    return d;
  })();

  // Demo provenance: sorted by the AI with believable confidence.
  const hist = (...steps: [StageKey, number][]) =>
    steps.map(([stage, daysAgo]) => ({ stage, at: ago(daysAgo), by: 'ai' as const, confidence: 0.86 + (daysAgo % 12) / 100 }));

  const app = (a: Omit<Application, 'createdAt' | 'updatedAt'>): Application => ({
    ...a,
    createdAt: a.history[0]?.at ?? ago(1),
    updatedAt: a.history[a.history.length - 1]?.at ?? ago(0),
  });

  const applications: Application[] = [
    app({ id: 'a-northwind', companyId: 'northwind', role: 'Senior Frontend Engineer', location: 'Remote · EMEA', stage: 'interview', history: hist(['applied', 24], ['assessment', 17], ['interview', 6]), summary: 'Final round invite. Pick one of the two proposed times.', contact: { name: 'Dana Okafor', email: 'dana@northwind.io', title: 'Talent Partner' }, salary: '$140–165k' }),
    app({ id: 'a-lumen', companyId: 'lumen', role: 'Product Engineer', location: 'Hybrid', stage: 'offer', history: hist(['applied', 30], ['interview', 14], ['offer', 1]), summary: 'Offer: $128k base + equity. Reply by the deadline.', contact: { name: 'Priya Shah', email: 'priya@lumenlabs.com', title: 'Recruiting Lead' }, salary: '$128k + equity', deadline: iso(atTime(addDays(t, 12), 17)), deadlineLabel: 'Reply to offer' }),
    app({ id: 'a-kestrel', companyId: 'kestrel', role: 'Full-stack Engineer', location: 'Remote', stage: 'assessment', history: hist(['applied', 9], ['assessment', 1]), summary: '72-hour take-home challenge. Submission link inside.', contact: { name: 'Kestrel Talent', email: 'talent@kestrel.ai' }, deadline: iso(atTime(addWorkdays(t, 2), 23, 59)), deadlineLabel: 'Take-home due' }),
    app({ id: 'a-halcyon', companyId: 'halcyon', role: 'Software Engineer II', location: 'Remote', stage: 'interview', history: hist(['applied', 15], ['interview', 4]), summary: 'Hiring manager call booked.', contact: { name: 'Rae Lin', email: 'rae@halcyon.health', title: 'Hiring Manager' } }),
    app({ id: 'a-mosaic', companyId: 'mosaic', role: 'Design Engineer', location: 'Remote', stage: 'interview', history: hist(['applied', 12], ['interview', 3]), summary: 'Panel interview with 3 engineers.', contact: { name: 'Mo Reyes', email: 'mo@mosaic.design' } }),
    app({ id: 'a-fieldnote', companyId: 'fieldnote', role: 'React Developer', location: 'Contract', stage: 'applied', history: hist(['applied', 4]), summary: 'Application received. They review within 5 days.' }),
    app({ id: 'a-brightwave', companyId: 'brightwave', role: 'UI Engineer', location: 'Remote', stage: 'applied', history: hist(['applied', 8]), summary: 'Workday confirmation. Next steps in 1–2 weeks.' }),
    app({ id: 'a-quill', companyId: 'quill', role: 'Frontend Developer', location: 'Remote', stage: 'applied', history: hist(['applied', 9]) }),
    app({ id: 'a-plinth', companyId: 'plinth', role: 'Engineering Lead', location: 'Remote', stage: 'outreach', history: hist(['outreach', 3]), summary: 'Recruiter reached out about a lead role.', contact: { name: 'Sam Cole', email: 'sam@plinth.dev', title: 'Recruiter' } }),
    // The AI wasn't sure about this one: waits under "Needs review" and stays out of the pipeline.
    app({ id: 'a-stellar', companyId: 'stellar', role: 'Platform Engineer', location: '—', stage: 'interview', pending: true, history: [{ stage: 'interview', at: ago(0, 2), by: 'ai', confidence: 0.38, emailId: 'e-stellar' }], summary: 'Update on the application; unclear whether it moves forward.' }),
    app({ id: 'a-orbital', companyId: 'orbital', role: 'Frontend Engineer', location: 'On-site', stage: 'rejected', history: hist(['applied', 20], ['assessment', 12], ['rejected', 5]), summary: 'Moved forward with other candidates.' }),
  ];

  const e = (x: Omit<JobEmail, 'id'> & { id?: string }, i: number): JobEmail => ({ id: x.id ?? `e${i}`, ...x });
  const emails: JobEmail[] = [
    { id: 'e-stellar', applicationId: 'a-stellar', from: 'Stellar Team', fromEmail: 'team@stellar.space', subject: 'Quick update on your candidacy', snippet: "We wanted to share where things stand with your application for Platform Engineer…", stage: 'interview' as StageKey, category: 'Update', date: ago(0, 1), unread: true, source: 'ai' as const, confidence: 0.38, review: { stage: 'interview' as StageKey, confidence: 0.38, summary: 'Update on the application; unclear whether it moves forward.' } },
    { applicationId: 'a-northwind', from: 'Dana Okafor', fromEmail: 'dana@northwind.io', subject: 'Next steps: final round at Northwind', snippet: 'Great news! The panel really enjoyed speaking with you, and we would love to move you forward…', stage: 'interview' as StageKey, category: 'Next round', date: ago(0, 2), unread: true },
    { applicationId: 'a-northwind', from: 'Google Calendar', fromEmail: 'calendar-notification@google.com', subject: 'Invitation: Technical interview', snippet: '60-min pairing session with Marcus Lee and Leah Kim', stage: 'interview' as StageKey, category: 'Scheduled', date: ago(8) },
    { applicationId: 'a-northwind', from: 'Dana Okafor', fromEmail: 'dana@northwind.io', subject: 'Your take-home results', snippet: "Your submission stood out. We'd love to schedule the technical round…", stage: 'assessment' as StageKey, category: 'Passed', date: ago(12) },
    { applicationId: 'a-northwind', from: 'Greenhouse', fromEmail: 'no-reply@greenhouse.io', subject: 'Thanks for applying to Northwind', snippet: "We've received your application for Senior Frontend Engineer…", stage: 'applied' as StageKey, category: 'Received', date: ago(24) },
    { applicationId: 'a-lumen', from: 'Priya Shah', fromEmail: 'priya@lumenlabs.com', subject: 'Your offer from Lumen Labs', snippet: "We're thrilled to offer you the role of Product Engineer. Base $128k + equity…", stage: 'offer' as StageKey, category: 'Offer letter', date: ago(1), unread: true },
    { applicationId: 'a-lumen', from: 'Priya Shah', fromEmail: 'priya@lumenlabs.com', subject: 'Final interview recap', snippet: 'Thanks for meeting the founders. Feedback was very positive…', stage: 'interview' as StageKey, category: 'Final round', date: ago(6) },
    { applicationId: 'a-kestrel', from: 'Kestrel Talent', fromEmail: 'talent@kestrel.ai', subject: 'Your take-home challenge', snippet: 'You have 72 hours to complete the challenge. Submission link inside…', stage: 'assessment' as StageKey, category: 'Take-home', date: ago(1, 3) },
    { applicationId: 'a-halcyon', from: 'Rae Lin', fromEmail: 'rae@halcyon.health', subject: 'Hiring manager call confirmed', snippet: 'Looking forward to our call. Here is the Meet link…', stage: 'interview' as StageKey, category: 'Scheduled', date: ago(4) },
    { applicationId: 'a-mosaic', from: 'Mo Reyes', fromEmail: 'mo@mosaic.design', subject: 'Panel interview details', snippet: "You'll meet three engineers from the design systems team…", stage: 'interview' as StageKey, category: 'Scheduled', date: ago(3) },
    { applicationId: 'a-plinth', from: 'Sam Cole', fromEmail: 'sam@plinth.dev', subject: 'Engineering Lead at Plinth?', snippet: 'Hi Alex, your profile looks like a great fit for a lead role on our team…', stage: 'outreach' as StageKey, category: 'Recruiter', date: ago(3, 2) },
    { applicationId: 'a-orbital', from: 'Orbital Careers', fromEmail: 'careers@orbital.space', subject: 'Update on your application', snippet: "Unfortunately, we've decided to move forward with other candidates…", stage: 'rejected' as StageKey, category: 'Rejection', date: ago(5) },
    { applicationId: 'a-fieldnote', from: 'Lever', fromEmail: 'no-reply@hire.lever.co', subject: 'Application received: React Developer', snippet: 'Thanks for applying! We review every application within 5 days…', stage: 'applied' as StageKey, category: 'Received', date: ago(4) },
    { applicationId: 'a-brightwave', from: 'Workday', fromEmail: 'brightwave@myworkday.com', subject: 'Brightwave application confirmation', snippet: 'Thank you for applying to UI Engineer. Next steps in 1–2 weeks…', stage: 'applied' as StageKey, category: 'Received', date: ago(8) },
    { applicationId: 'a-quill', from: 'Quill & Co', fromEmail: 'jobs@quill.co', subject: 'We got your application', snippet: 'Thanks for your interest in Frontend Developer…', stage: 'applied' as StageKey, category: 'Received', date: ago(9) },
  ].map(e);

  const ev = (x: Omit<CalendarEvent, 'id' | 'start' | 'end'> & { start: Date; end: Date }, i: number): CalendarEvent => ({ ...x, id: `c${i}`, start: iso(x.start), end: iso(x.end) });
  const events: CalendarEvent[] = [
    { applicationId: 'a-mosaic', title: 'Mosaic · Panel interview', start: atTime(yesterdayWork, 10, 30), end: atTime(yesterdayWork, 11, 30), kind: 'interview' as const, stage: 'interview' as StageKey },
    { applicationId: 'a-plinth', title: 'Plinth · Intro call', start: work(0, 15), end: work(0, 15, 30), kind: 'outreach' as const, stage: 'outreach' as StageKey, meetUrl: 'https://meet.google.com/' },
    { applicationId: 'a-halcyon', title: 'Halcyon · Hiring manager', start: work(1, 11), end: work(1, 12), kind: 'interview' as const, stage: 'interview' as StageKey, meetUrl: 'https://meet.google.com/' },
    { applicationId: 'a-kestrel', title: 'Kestrel take-home focus', start: work(2, 9, 30), end: work(2, 11), kind: 'focus' as const, stage: 'assessment' as StageKey },
    { applicationId: 'a-northwind', title: 'Northwind final round', start: work(2, 14), end: work(2, 14, 45), kind: 'proposed' as const, stage: 'interview' as StageKey },
    { applicationId: 'a-northwind', title: 'Northwind final round', start: work(3, 11), end: work(3, 11, 45), kind: 'proposed' as const, stage: 'interview' as StageKey },
    { applicationId: 'a-lumen', title: 'Lumen · Benefits call', start: work(3, 16), end: work(3, 16, 30), kind: 'offer' as const, stage: 'offer' as StageKey, meetUrl: 'https://meet.google.com/' },
  ].map(ev);

  return {
    version: 1,
    companies,
    applications,
    emails,
    events,
    rules: [],
    settings: { notify: { interview: true, offer: true, assessment: true, rejected: false, alert: false }, onboarded: false, applyLabels: true, ai: true },
  };
}
