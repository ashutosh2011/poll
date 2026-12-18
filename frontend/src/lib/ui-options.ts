export type OptionShapeName = 'triangle' | 'diamond' | 'circle' | 'square';

export interface OptionStyle {
  key: 'a' | 'b' | 'c' | 'd';
  letter: string;
  shape: OptionShapeName;
  label: string;
  /** Solid tile classes (background + readable foreground). */
  tile: string;
  /** Bar / fill color only. */
  fill: string;
  /** Text color for use on neutral surfaces. */
  text: string;
  /** Ring color for selection states. */
  ring: string;
  /** Raw CSS color for charts. */
  css: string;
}

export const OPTION_STYLES: OptionStyle[] = [
  { key: 'a', letter: 'A', shape: 'triangle', label: 'Red triangle', tile: 'bg-opt-a text-opt-a-fg', fill: 'bg-opt-a', text: 'text-opt-a', ring: 'ring-opt-a', css: 'hsl(var(--opt-a))' },
  { key: 'b', letter: 'B', shape: 'diamond', label: 'Blue diamond', tile: 'bg-opt-b text-opt-b-fg', fill: 'bg-opt-b', text: 'text-opt-b', ring: 'ring-opt-b', css: 'hsl(var(--opt-b))' },
  { key: 'c', letter: 'C', shape: 'circle', label: 'Yellow circle', tile: 'bg-opt-c text-opt-c-fg', fill: 'bg-opt-c', text: 'text-opt-c', ring: 'ring-opt-c', css: 'hsl(var(--opt-c))' },
  { key: 'd', letter: 'D', shape: 'square', label: 'Green square', tile: 'bg-opt-d text-opt-d-fg', fill: 'bg-opt-d', text: 'text-opt-d', ring: 'ring-opt-d', css: 'hsl(var(--opt-d))' },
];

export function optionStyle(index: number): OptionStyle {
  return OPTION_STYLES[((index % 4) + 4) % 4];
}
