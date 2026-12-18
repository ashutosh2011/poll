import { Volume2, VolumeX } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { isSoundEnabled, playSound, setSoundEnabled } from '@/lib/sound';

export function useSoundSetting() {
  const [on, setOn] = useState(isSoundEnabled);
  const toggle = () => {
    const next = !on;
    setSoundEnabled(next);
    setOn(next);
    if (next) playSound('tap', true);
  };
  return { on, toggle };
}

export function SoundToggle({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <Button variant="ghost" size="icon" onClick={onToggle} aria-pressed={on} aria-label={on ? 'Mute sound effects' : 'Turn on sound effects'} title={on ? 'Sound on' : 'Sound off'}>
      {on ? <Volume2 /> : <VolumeX />}
    </Button>
  );
}
