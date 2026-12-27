import {
  Bold,
  Heading1,
  Heading2,
  Italic,
  List,
  ListOrdered,
  type LucideIcon,
  Pilcrow,
  Underline,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { MARKS, setColour, setKind, setMark } from '@/features/annotations/writing';
import { actions } from '@/stores/actions';
import { type TextKind, useAnnotationsStore } from '@/stores/annotations';
import { INK_COLOURS, useToolsStore } from '@/stores/tools';
import { ToolFrame } from './ToolFrame';
import styles from './Tools.module.css';

const KINDS: readonly { kind: TextKind; label: string; icon: LucideIcon }[] = [
  { kind: 'heading', label: 'Large heading', icon: Heading1 },
  { kind: 'subheading', label: 'Small heading', icon: Heading2 },
  { kind: 'plain', label: 'Plain text', icon: Pilcrow },
];
const LISTS: readonly { kind: TextKind; label: string; icon: LucideIcon }[] = [
  { kind: 'numbered', label: 'List with numbers', icon: ListOrdered },
  { kind: 'dotted', label: 'List with dots', icon: List },
];
const MARK_ICONS = { bold: Bold, italic: Italic, underline: Underline } as const;

function Format({
  label,
  onChoose,
  children,
}: {
  label: string;
  onChoose: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={styles.format}
      aria-label={label}
      title={label}
      // The text keeps the focus and its selection while a format is chosen for it.
      onPointerDown={(event) => {
        event.preventDefault();
      }}
      onMouseDown={(event) => {
        event.preventDefault();
      }}
      onClick={onChoose}
    >
      {children}
    </button>
  );
}

/**
 * Text boxes (F-38, D-76). The banner holds the formats in place of an
 * instruction (ADD-95); the box itself lies on the view (TextBoxes.tsx).
 */
export function TextTool() {
  const any = useAnnotationsStore((state) => state.textBoxes.length > 0);
  const kindButton = ({ kind, label, icon: Icon }: (typeof KINDS)[number]) => (
    <Format
      key={kind}
      label={label}
      onChoose={() => {
        setKind(kind);
      }}
    >
      <Icon aria-hidden="true" />
    </Format>
  );
  return (
    <ToolFrame
      title="Textbox"
      clear={
        any
          ? {
              label: 'Delete all text boxes',
              onClear: () => {
                useToolsStore.getState().set({ editingId: null });
                actions.annotate('Delete all text boxes', { textBoxes: [] });
              },
            }
          : undefined
      }
    >
      <div className={styles.formats} role="toolbar" aria-label="Format of the text">
        {KINDS.map(kindButton)}
        {INK_COLOURS.map(({ name, value }) => (
          <Format
            key={value}
            label={name}
            onChoose={() => {
              setColour(value);
            }}
          >
            <span className={styles.formatColour} style={{ background: value }} />
          </Format>
        ))}
        {MARKS.map(({ command, label }) => {
          const Icon = MARK_ICONS[command];
          return (
            <Format
              key={command}
              label={label}
              onChoose={() => {
                setMark(command);
              }}
            >
              <Icon aria-hidden="true" />
            </Format>
          );
        })}
        {LISTS.map(kindButton)}
      </div>
    </ToolFrame>
  );
}
