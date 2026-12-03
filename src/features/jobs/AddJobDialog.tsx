import { useEffect, useState } from 'react';
import { PlusSignIcon } from '@hugeicons/core-free-icons';
import { STAGES } from '@/shared/stages';
import { actions, type NewApplication } from '@/shared/store';
import type { StageKey } from '@/shared/types';
import { Button, Dialog, SelectField, TextArea, TextField } from '@/ui';

const STAGE_OPTIONS = (['applied', 'assessment', 'interview', 'offer', 'outreach', 'rejected'] as StageKey[]).map((s) => ({ value: s, label: STAGES[s].label }));

interface AddJobDialogProps {
  open: boolean;
  onClose: () => void;
  onCreated?: (id: string) => void;
  defaults?: Partial<NewApplication>;
  title?: string;
  fixed?: boolean;
}

/** Manual "Add job" form. Also used to track an email opened in Gmail (defaults prefilled). */
export function AddJobDialog({ open, onClose, onCreated, defaults, title = 'Add a job', fixed }: AddJobDialogProps) {
  const [form, setForm] = useState<NewApplication>({ company: '', role: '', stage: 'applied' });

  useEffect(() => {
    if (open) setForm({ company: '', role: '', location: '', link: '', contactName: '', contactEmail: '', notes: '', stage: 'applied', ...defaults });
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = <K extends keyof NewApplication>(k: K) => (v: NewApplication[K]) => setForm((f) => ({ ...f, [k]: v }));
  const valid = form.company.trim() && form.role.trim();

  const submit = () => {
    if (!valid) return;
    const id = actions.addApplication(form);
    onCreated?.(id);
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      fixed={fixed}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button icon={PlusSignIcon} disabled={!valid} onClick={submit}>Add job</Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <TextField label="Company" value={form.company} onChange={set('company')} placeholder="e.g. Northwind" autoFocus required />
          <TextField label="Role" value={form.role} onChange={set('role')} placeholder="e.g. Frontend Engineer" required />
          <SelectField<StageKey> label="Stage" value={form.stage} onChange={set('stage')} options={STAGE_OPTIONS} />
          <TextField label="Location" value={form.location ?? ''} onChange={set('location')} placeholder="Remote, Lagos, Hybrid…" />
          <TextField label="Contact name" value={form.contactName ?? ''} onChange={set('contactName')} placeholder="Recruiter or hiring manager" />
          <TextField label="Contact email" type="email" value={form.contactEmail ?? ''} onChange={set('contactEmail')} placeholder="name@company.com" />
        </div>
        <TextField label="Job link" value={form.link ?? ''} onChange={set('link')} placeholder="https://…" />
        <TextArea label="Notes" value={form.notes ?? ''} onChange={set('notes')} placeholder="Anything to remember about this role" />
        {form.email && <p className="rounded-xl bg-canvas px-3 py-2 text-caption text-ink-2">This email will be linked: “{form.email.subject}”</p>}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
