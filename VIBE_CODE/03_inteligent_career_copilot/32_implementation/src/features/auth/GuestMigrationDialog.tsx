import { CloudUpload, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useStore } from '@/store/useStore';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';

export function GuestMigrationDialog() {
  const prompt = useStore((s) => s.guestMigrationPrompt);
  const authUser = useStore((s) => s.authUser);
  const resolveGuestMigration = useStore((s) => s.resolveGuestMigration);
  const [busy, setBusy] = useState(false);

  if (!prompt || !authUser) return null;

  const summary = [
    prompt.jobs ? `${prompt.jobs} job${prompt.jobs === 1 ? '' : 's'}` : '',
    prompt.resumes ? `${prompt.resumes} resume${prompt.resumes === 1 ? '' : 's'}` : '',
    prompt.interviews ? `${prompt.interviews} interview${prompt.interviews === 1 ? '' : 's'}` : '',
    prompt.tasks ? `${prompt.tasks} task${prompt.tasks === 1 ? '' : 's'}` : '',
  ]
    .filter(Boolean)
    .join(', ');

  async function choose(choice: 'merge' | 'discard') {
    setBusy(true);
    try {
      await resolveGuestMigration(choice);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={Boolean(prompt)}
      onClose={() => { /* explicit choice required on first login with guest data */ }}
      title="Local Guest Workspace Found"
      description={`You signed in as ${authUser.email || authUser.displayName || 'Google User'}. What would you like to do with your local Guest Mode data (${summary})?`}
      footer={
        <>
          <Button variant="danger" disabled={busy} onClick={() => void choose('discard')}>
            <Trash2 className="h-4 w-4" /> Discard Local Data
          </Button>
          <Button variant="primary" disabled={busy} onClick={() => void choose('merge')}>
            <CloudUpload className="h-4 w-4" /> Merge Local Data
          </Button>
        </>
      }
    >
      <div className="space-y-2 text-xs leading-relaxed text-muted">
        <p>
          <strong className="text-foreground">Merge Local Data:</strong> Copies your local jobs, tailored resume versions, uploaded resume files, interview workspaces, and tasks into your Google-synced cloud workspace.
        </p>
        <p>
          <strong className="text-foreground">Discard Local Data:</strong> Clears the local Guest workspace on this browser and loads only your Google cloud workspace.
        </p>
      </div>
    </Dialog>
  );
}
