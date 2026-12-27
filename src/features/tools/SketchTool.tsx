import { Eraser } from 'lucide-react';
import { actions } from '@/stores/actions';
import { useAnnotationsStore } from '@/stores/annotations';
import { useToolsStore } from '@/stores/tools';
import { InkPicker } from './InkPicker';
import { RoundButton } from './RoundButton';
import { ToolFrame } from './ToolFrame';

/** Pads to draw on (F-38, D-76): an eraser and a swatch at the bottom, the pad on the view (ADD-96). */
export function SketchTool() {
  const ink = useToolsStore((state) => state.sketchInk);
  const erases = useToolsStore((state) => state.sketchErases);
  const any = useAnnotationsStore((state) => state.sketches.length > 0);
  return (
    <ToolFrame
      title="Sketch"
      clear={
        any
          ? {
              label: 'Delete all sketches',
              onClear: () => {
                useToolsStore.getState().set({ editingId: null });
                actions.annotate('Delete all sketches', { sketches: [] });
              },
            }
          : undefined
      }
      options={
        <>
          <RoundButton
            label="Eraser"
            pressed={erases}
            onClick={() => {
              useToolsStore.getState().set({ sketchErases: !erases });
            }}
          >
            <Eraser aria-hidden="true" />
          </RoundButton>
          <InkPicker
            ink={ink}
            onChange={(sketchInk) => {
              // Whoever chooses a colour wants to draw.
              useToolsStore.getState().set({ sketchInk, sketchErases: false });
            }}
          />
        </>
      }
    >
      <p>{erases ? 'Drag over a line to erase it.' : 'Draw on the pad.'}</p>
    </ToolFrame>
  );
}
