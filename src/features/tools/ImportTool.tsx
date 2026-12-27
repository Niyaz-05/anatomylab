import { Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { IconButton, showToast, Slider } from '@/design-system';
import { actions } from '@/stores/actions';
import { type ImportedModel, newId, useAnnotationsStore } from '@/stores/annotations';
import { useImportedObjects } from './importedObjects';
import { RoundButton } from './RoundButton';
import { ToolFrame } from './ToolFrame';
import styles from './Tools.module.css';

const importsNow = (): readonly ImportedModel[] => useAnnotationsStore.getState().imports;
const withImport = (model: ImportedModel): ImportedModel[] =>
  importsNow().map((other) => (other.id === model.id ? model : other));

async function open(file: File): Promise<void> {
  // The readers of the file formats are loaded when the first file is chosen.
  const { ImportError, readModelFile } = await import('./importModel');
  try {
    const object = await readModelFile(file);
    const id = newId('import');
    useImportedObjects.setState({ [id]: object });
    actions.annotate(`Import ${file.name}`, {
      imports: [...importsNow(), { id, name: file.name, scale: 1, turn: 0 }],
    });
  } catch (error) {
    if (!(error instanceof ImportError)) console.warn('The file could not be read.', error);
    showToast({
      title: `${file.name} could not be opened`,
      description:
        error instanceof ImportError ? error.message : 'The file is damaged or of another kind.',
    });
  }
}

/** The size and the turn of one object, and its bin. */
function ImportRow({ model }: { model: ImportedModel }) {
  // What it was when a slider was taken hold of: the whole drag is one step for Undo.
  const before = useRef<ImportedModel | null>(null);
  const show = (next: ImportedModel): void => {
    before.current ??= model;
    useAnnotationsStore.getState().change({ imports: withImport(next) });
  };
  const record = (next: ImportedModel): void => {
    const start = before.current;
    before.current = null;
    if (start) useAnnotationsStore.getState().change({ imports: withImport(start) });
    actions.annotate(`Change ${model.name}`, { imports: withImport(next) });
  };
  // A slider of sizes: each step makes it larger by the same share.
  const steps = Math.round(Math.log2(model.scale) * 10);
  const turned = Math.round((model.turn * 180) / Math.PI);
  return (
    <li className={styles.importRow}>
      <span className={styles.importName}>{model.name}</span>
      <Slider
        label="Size"
        value={steps}
        min={-40}
        max={40}
        format={(value) => `${Math.round(2 ** (value / 10) * 100)} %`}
        onValueChange={(value) => {
          show({ ...model, scale: 2 ** (value / 10) });
        }}
        onValueCommit={(value) => {
          record({ ...model, scale: 2 ** (value / 10) });
        }}
      />
      <Slider
        label="Turn"
        value={turned}
        min={-180}
        max={180}
        step={5}
        format={(value) => `${value}°`}
        onValueChange={(value) => {
          show({ ...model, turn: (value * Math.PI) / 180 });
        }}
        onValueCommit={(value) => {
          record({ ...model, turn: (value * Math.PI) / 180 });
        }}
      />
      <IconButton
        label={`Remove ${model.name}`}
        icon={<Trash2 />}
        onClick={() => {
          actions.annotate(`Remove ${model.name}`, {
            imports: importsNow().filter((other) => other.id !== model.id),
          });
        }}
      />
    </li>
  );
}

/**
 * Import (F-38, D-77): shows a 3D file of the user's own beside the body. Our
 * design throughout: what this tool of the reference does could not be seen
 * (ADD-98). The brief asks for GLB and OBJ.
 */
export function ImportTool() {
  const imports = useAnnotationsStore((state) => state.imports);
  const inputRef = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  return (
    <ToolFrame
      title="Import"
      clear={
        imports.length > 0
          ? {
              label: 'Remove all imports',
              onClear: () => {
                actions.annotate('Remove all imports', { imports: [] });
              },
            }
          : undefined
      }
      options={
        <div className={styles.importPanel}>
          {imports.length > 0 ? (
            <ul className={styles.importList}>
              {imports.map((model) => (
                <ImportRow key={model.id} model={model} />
              ))}
            </ul>
          ) : null}
          <input
            ref={inputRef}
            type="file"
            accept=".glb,.gltf,.obj"
            className="visually-hidden"
            tabIndex={-1}
            aria-label="3D file"
            onChange={(event) => {
              const file = event.target.files?.[0];
              // The same file can be chosen again afterwards.
              event.target.value = '';
              if (!file) return;
              setReading(true);
              void open(file).finally(() => {
                setReading(false);
              });
            }}
          />
          <RoundButton
            label={reading ? 'Reading the file…' : 'Choose a 3D file'}
            disabled={reading}
            onClick={() => {
              inputRef.current?.click();
            }}
          >
            <Upload aria-hidden="true" />
          </RoundButton>
        </div>
      }
    >
      <p>Choose a GLB or OBJ file. It stays on this computer.</p>
    </ToolFrame>
  );
}
