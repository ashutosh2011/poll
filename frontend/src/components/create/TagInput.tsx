import { useState } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface Props {
  value: string[];
  onChange: (tags: string[]) => void;
  placeholder?: string;
  id?: string;
  className?: string;
}

export function TagInput({ value, onChange, placeholder = 'Add a tag and press Enter', id, className }: Props) {
  const [text, setText] = useState('');

  const add = (raw: string) => {
    const parts = raw
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean)
      .map((t) => t.slice(0, 30));
    if (!parts.length) return;
    const next = Array.from(new Set([...value, ...parts])).slice(0, 10);
    onChange(next);
    setText('');
  };

  return (
    <div className={cn('flex min-h-11 flex-wrap items-center gap-1.5 rounded-xl border border-input bg-background/60 px-2 py-1.5 focus-within:ring-2 focus-within:ring-ring', className)}>
      {value.map((t) => (
        <span key={t} className="inline-flex items-center gap-1 rounded-full bg-secondary py-0.5 pl-2.5 pr-1 text-xs font-semibold">
          {t}
          <button type="button" className="rounded-full p-0.5 hover:bg-background/60" onClick={() => onChange(value.filter((x) => x !== t))} aria-label={`Remove tag ${t}`}>
            <X className="h-3 w-3" />
          </button>
        </span>
      ))}
      <input
        id={id}
        value={text}
        onChange={(e) => {
          const v = e.target.value;
          if (v.endsWith(',')) add(v);
          else setText(v);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            add(text);
          } else if (e.key === 'Backspace' && !text && value.length) {
            onChange(value.slice(0, -1));
          }
        }}
        onBlur={() => add(text)}
        placeholder={value.length ? '' : placeholder}
        className="h-7 min-w-[8rem] flex-1 bg-transparent px-1 text-sm outline-none placeholder:text-muted-foreground"
      />
    </div>
  );
}
