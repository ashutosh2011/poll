import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Smartphone } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import { CodeInput } from '@/components/quiz/CodeInput';
import { ServerStatus } from '@/components/quiz/ServerStatus';
import { normalizeCode } from '@/lib/quiz';

const Join = () => {
  const [params] = useSearchParams();
  const [code, setCode] = useState(() => normalizeCode(params.get('code') || '').slice(0, 4));
  const [invalid, setInvalid] = useState(false);
  const navigate = useNavigate();

  const go = (value = code) => {
    const c = normalizeCode(value);
    if (c.length !== 4) {
      setInvalid(true);
      window.setTimeout(() => setInvalid(false), 500);
      return;
    }
    navigate(`/join/${c}`);
  };

  return (
    <AppShell>
      <section className="container flex min-h-[calc(100dvh-8rem)] max-w-lg flex-col items-center justify-center py-12 text-center">
        <span className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl border border-primary/30 bg-primary/10 text-primary animate-pop">
          <Smartphone className="h-7 w-7" />
        </span>
        <h1 className="text-3xl font-extrabold sm:text-4xl animate-rise">Join a game</h1>
        <p className="mt-2 text-muted-foreground animate-rise">Enter the 4-letter code shown on the host’s screen.</p>
        <form
          className="mt-8 w-full animate-rise"
          onSubmit={(e) => {
            e.preventDefault();
            go();
          }}
        >
          <CodeInput value={code} onChange={setCode} onComplete={(v) => go(v)} autoFocus invalid={invalid} />
          <Button type="submit" size="xl" className="mt-6 w-full max-w-[22rem]" disabled={code.length < 4}>
            Continue <ArrowRight />
          </Button>
        </form>
        <ServerStatus className="mt-8" />
      </section>
    </AppShell>
  );
};

export default Join;
