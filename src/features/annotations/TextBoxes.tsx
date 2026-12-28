import { useEffect, useRef, useState } from 'react';
import { openTool } from '@/features/tools/open';
import { actions } from '@/stores/actions';
import { type TextBox, useAnnotationsStore } from '@/stores/annotations';
import { useToolsStore } from '@/stores/tools';
import styles from './Annotations.module.css';
import { BoxFrame } from './BoxFrame';
import { isEmptyText, plainText, readBlocks, writeBlocks } from './richText';
import type { LayerSize } from './useLayerSize';
import { noteSelection, pastePlain, writeInParagraphs } from './writing';

/** Puts a changed box in the place of the one with its name. */
function withBox(box: TextBox): TextBox[] {
  return useAnnotationsStore
    .getState()
    .textBoxes.map((other) => (other.id === box.id ? box : other));
}

function removeBox(id: string): void {
  useToolsStore.getState().set({ editingId: null });
  actions.annotate('Remove a text box', {
    textBoxes: useAnnotationsStore.getState().textBoxes.filter((box) => box.id !== id),
  });
}

/** The text of a box, which is written in while its tool is in use. */
function TextOfBox({ box, editing }: { box: TextBox; editing: boolean }) {
  const textRef = useRef<HTMLDivElement>(null);
  const [empty, setEmpty] = useState(isEmptyText(box.blocks));

  // The text is put in from outside (when the box appears, and after Undo),
  // but not while it says the same already: the caret would be lost.
  useEffect(() => {
    const text = textRef.current;
    if (!text) return;
    if (JSON.stringify(readBlocks(text)) !== JSON.stringify(box.blocks)) {
      writeBlocks(text, box.blocks);
    }
    setEmpty(isEmptyText(box.blocks));
  }, [box.blocks]);
  useEffect(() => {
    const text = textRef.current;
    if (!editing || !text) return;
    writeInParagraphs();
    text.focus({ preventScroll: true });
    // The caret stands behind what is there.
    const selection = document.getSelection();
    selection?.selectAllChildren(text);
    selection?.collapseToEnd();
    return () => {
      // What was marked for a format is not marked any more once the box is left.
      const left = document.getSelection();
      if (left?.anchorNode && text.contains(left.anchorNode)) left.removeAllRanges();
    };
  }, [editing]);

  return (
    <div className={styles.textArea}>
      {/* It has the role of a text field and a place among the tab stops while it is written in. */}
      {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions */}
      <div
        ref={textRef}
        className={styles.text}
        contentEditable={editing}
        suppressContentEditableWarning
        data-writing={editing}
        {...(editing
          ? { role: 'textbox', 'aria-multiline': true, 'aria-label': 'Text', tabIndex: 0 }
          : {})}
        onInput={(event) => {
          setEmpty((event.currentTarget.textContent ?? '').trim() === '');
          noteSelection();
        }}
        onKeyUp={noteSelection}
        onPointerUp={noteSelection}
        onPaste={(event) => {
          event.preventDefault();
          pastePlain(event.clipboardData.getData('text/plain'));
        }}
        onDrop={(event) => {
          event.preventDefault();
        }}
        onBlur={(event) => {
          // One visit to the box is one step for Undo.
          const blocks = readBlocks(event.currentTarget);
          const now = useAnnotationsStore.getState().textBoxes.find(({ id }) => id === box.id);
          if (!now || JSON.stringify(blocks) === JSON.stringify(now.blocks)) return;
          actions.annotate('Write in the text box', { textBoxes: withBox({ ...now, blocks }) });
        }}
      />
      {empty ? (
        <p className={styles.hint} aria-hidden="true">
          {editing ? 'Write here' : 'Double-click to write'}
        </p>
      ) : null}
    </div>
  );
}

/** A text box on the view (F-38, D-76). It stays after its tool is left (ADD-95). */
export function TextBoxOnView({ box, view }: { box: TextBox; view: LayerSize }) {
  const active = useToolsStore((state) => state.active === 'textbox');
  const editing = useToolsStore((state) => state.editingId === box.id) && active;
  const text = plainText(box.blocks);
  return (
    <BoxFrame
      kind="text box"
      label={text === '' ? 'Empty text box' : `Text box: ${text.slice(0, 80)}`}
      place={box.place}
      view={view}
      editing={editing}
      opensAtOnce={active}
      onOpen={() => {
        if (active) useToolsStore.getState().set({ editingId: box.id });
        else openTool('textbox', box.id);
      }}
      onRemove={() => {
        removeBox(box.id);
      }}
      onPlace={(place) => {
        actions.annotate('Move the text box', { textBoxes: withBox({ ...box, place }) });
      }}
    >
      <TextOfBox box={box} editing={editing} />
    </BoxFrame>
  );
}
