import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Repeat } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { storeReplay, type HistoryView } from '@/lib/ui-history';

export function ReplayDialog({ view, onClose }: { view: HistoryView | null; onClose: () => void }) {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  useEffect(() => {
    if (view) setName(`${view.name} (replay)`);
  }, [view]);

  return (
    <Dialog open={!!view} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Replay this quiz</DialogTitle>
          <DialogDescription>
            {view ? `${view.questions.length} question${view.questions.length === 1 ? '' : 's'} will open in the builder, ready to edit and launch.` : ''}
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!view || !name.trim()) return;
            storeReplay(view, name.trim());
            onClose();
            navigate('/create');
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="replay-name">New quiz name</Label>
            <Input id="replay-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} autoFocus />
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!name.trim()}>
              <Repeat /> Open in builder
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
