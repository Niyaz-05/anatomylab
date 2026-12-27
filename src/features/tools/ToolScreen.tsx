import type { JSX } from 'react';
import type { ToolId } from '@/stores/tools';
import { CutTool } from './CutTool';
import { ImportTool } from './ImportTool';
import { LabelsTool } from './LabelsTool';
import { PenTool } from './PenTool';
import { SketchTool } from './SketchTool';
import { TextTool } from './TextTool';

const TOOLS: Readonly<Record<ToolId, () => JSX.Element>> = {
  labels: LabelsTool,
  cut: CutTool,
  pen: PenTool,
  textbox: TextTool,
  sketch: SketchTool,
  import: ImportTool,
};

/** The screen of the tool that is in use. It lies over the 3D view in place of the main screen. */
export function ToolScreen({ tool }: { tool: ToolId }) {
  const Tool = TOOLS[tool];
  return <Tool />;
}
