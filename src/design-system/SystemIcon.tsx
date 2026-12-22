import type { SVGProps } from 'react';
import { SYSTEM_GLYPHS } from './systemGlyphs';

export interface SystemIconProps extends SVGProps<SVGSVGElement> {
  /** Icon key from content/hierarchy/systems.json. An unknown key draws a neutral ring. */
  name: string;
}

export function SystemIcon({ name, ...rest }: SystemIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {SYSTEM_GLYPHS[name] ?? <circle cx="12" cy="12" r="7" />}
    </svg>
  );
}
