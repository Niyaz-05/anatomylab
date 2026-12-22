import type { ReactNode } from 'react';

/**
 * Icons for the body systems. Drawn for this product: simple line glyphs on a
 * 24 px grid that match the stroke weight of the general icon set (Lucide).
 */
export const SYSTEM_GLYPHS: Readonly<Record<string, ReactNode>> = {
  // A long bone seen at an angle.
  skeletal: (
    <>
      <circle cx="6.4" cy="15.6" r="2.1" />
      <circle cx="8.4" cy="17.6" r="2.1" />
      <circle cx="15.6" cy="6.4" r="2.1" />
      <circle cx="17.6" cy="8.4" r="2.1" />
      <path d="M8.1 14 14 8.1M10 15.9 15.9 10" />
    </>
  ),
  // Two crossing bands, like the ligaments inside a joint.
  connective: (
    <>
      <path d="M7 3.5c0 5.5 10 11.5 10 17M17 3.5c0 5.5-10 11.5-10 17" />
      <path d="M5 3.5h14M5 20.5h14" />
    </>
  ),
  // A spindle-shaped muscle belly with fibres.
  muscular: (
    <>
      <path d="M12 3c4 3 5.5 6 5.5 9s-1.5 6-5.5 9c-4-3-5.5-6-5.5-9S8 6 12 3Z" />
      <path d="M12 7v10M9.5 9.5v5M14.5 9.5v5" />
    </>
  ),
  // A vessel that branches away from the heart.
  arterial: (
    <>
      <path d="M12 21v-8M12 13c0-4.5-5-4.5-5-9.5M12 13c0-4.5 5-4.5 5-9.5" />
      <circle cx="12" cy="20.5" r="1.3" fill="currentColor" />
    </>
  ),
  // Tributaries that join on the way back, with a valve.
  venous: (
    <>
      <path d="M12 3v8M12 11c0 4.5-5 4.5-5 9.5M12 11c0 4.5 5 4.5 5 9.5" />
      <path d="m9.8 5.5 2.2 2 2.2-2" />
    </>
  ),
  // A chain of lymph nodes.
  lymphatic: (
    <>
      <circle cx="7" cy="6" r="2.3" />
      <circle cx="16" cy="12" r="2.7" />
      <circle cx="8" cy="18.5" r="2.3" />
      <path d="m9 7.3 4.7 3.2M13.7 13.7 9.9 17" />
    </>
  ),
  // A nerve cell: body, dendrites and a branching axon.
  nervous: (
    <>
      <circle cx="9" cy="9" r="3" />
      <path d="M9 3v3M3.8 6l2.6 1.5M3.9 12.6l2.5-1.7M11.2 11.2 17 17M17 17l3.2-.5M17 17l.5 3.2" />
    </>
  ),
  // Windpipe and two lungs.
  respiratory: (
    <>
      <path d="M12 3v7" />
      <path d="M12 10c-1.5 0-2.5 1-2.5 2.5v6c0 1.3-1 2-2.5 2s-3-1.2-3-3.7C4 13 6 8 8 8" />
      <path d="M12 10c1.5 0 2.5 1 2.5 2.5v6c0 1.3 1 2 2.5 2s3-1.2 3-3.7C20 13 18 8 16 8" />
    </>
  ),
  // Gullet and stomach.
  digestive: <path d="M9 3v4c0 2.5 6 1.5 8 4.5 2 3.2-.5 8-5 8-3 0-5-1.8-5-4 0-1.8 2-2.2 2-4.5" />,
  // A two-lobed gland.
  endocrine: (
    <>
      <path d="M12 9.5v5" />
      <path d="M12 12c-1-4-6-5-6-1 0 4.5 2 7.5 4 7.5 1.5 0 2-1.5 2-3.5" />
      <path d="M12 12c1-4 6-5 6-1 0 4.5-2 7.5-4 7.5-1.5 0-2-1.5-2-3.5" />
    </>
  ),
  // A kidney with its ureter.
  urogenital: (
    <>
      <path d="M9 4C6 4 4 7 4 12s2 8 5 8c2 0 3.2-1.5 3.2-3 0-1.8-1.7-2.2-1.7-5s1.7-3.2 1.7-5c0-1.5-1.2-3-3.2-3Z" />
      <path d="M11 12h3.5c2 0 3.5 2 3.5 5v3.5" />
    </>
  ),
  // Layers of skin with two hairs.
  integumentary: (
    <>
      <path d="M3 9c3-2 6 2 9 0s6 2 9 0M3 14c3-2 6 2 9 0s6 2 9 0M3 19h18" />
      <path d="M8 8.3V4M15.5 8V3.5" />
    </>
  ),
};

export const SYSTEM_ICON_NAMES: readonly string[] = Object.keys(SYSTEM_GLYPHS);
