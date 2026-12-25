import type { SVGProps } from 'react';

/**
 * The sign for "shown in part": a disc of which one half is filled. Our own
 * drawing. It marks a group of which some members are hidden, and the system
 * they belong to.
 */
export function PartlyIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 16 16"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden="true"
      {...props}
    >
      <circle cx="8" cy="8" r="6.25" />
      <path d="M8 1.75a6.25 6.25 0 0 0 0 12.5z" fill="currentColor" stroke="none" />
    </svg>
  );
}
