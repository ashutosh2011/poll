import { avatarHue, initials } from '@/lib/ui-format';
import { cn } from '@/lib/utils';

interface Props {
  name: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  ring?: boolean;
}

const SIZES = {
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-14 w-14 text-lg',
  xl: 'h-24 w-24 text-3xl',
};

export function PlayerAvatar({ name, size = 'md', className, ring }: Props) {
  const hue = avatarHue(name);
  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center rounded-full font-display font-bold text-white shadow-sm',
        SIZES[size],
        ring && 'ring-4 ring-background',
        className,
      )}
      style={{ background: `linear-gradient(135deg, hsl(${hue} 70% 46%), hsl(${(hue + 40) % 360} 72% 38%))` }}
    >
      {initials(name)}
    </span>
  );
}
