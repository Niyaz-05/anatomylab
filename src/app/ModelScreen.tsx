import { type JSX, lazy, Suspense } from 'react';
import { useMediaQuery, WIDE_LAYOUT_MIN_WIDTH } from '@/design-system';
import { table } from '@/features/anatomy/anatomy';
import { AnnotationLayer } from '@/features/annotations/AnnotationLayer';
import { SaveScreenDialog } from '@/features/library/SaveScreenDialog';
import { ModelsPicker } from '@/features/models/ModelsPicker';
import { SceneName } from '@/features/models/SceneName';
import { QuizScreen } from '@/features/quiz/QuizScreen';
import { SearchPanel } from '@/features/search/SearchPanel';
import { SelectionActions } from '@/features/selection/SelectionActions';
import { SelectionSheet } from '@/features/selection/SelectionSheet';
import { SettingsPanel } from '@/features/settings/SettingsPanel';
import { PANEL_REGION_ID } from '@/features/sidebar/panelRegion';
import { Sidebar } from '@/features/sidebar/Sidebar';
import { StudyScreen } from '@/features/study/StudyScreen';
import { SystemBar } from '@/features/system-bar/SystemBar';
import { ToolScreen } from '@/features/tools/ToolScreen';
import { ToolsPanel } from '@/features/tools/ToolsPanel';
import { TopBar } from '@/features/topbar/TopBar';
import { TreePanel } from '@/features/tree/TreePanel';
import { questionOf } from '@/domain/quiz/run';
import { useQuizStore } from '@/stores/quiz';
import { selectPrimaryId, useSelectionStore } from '@/stores/selection';
import { useStudyStore } from '@/stores/study';
import { useToolsStore } from '@/stores/tools';
import { type PanelId, useUiStore } from '@/stores/ui';
import styles from './ModelScreen.module.css';

// three.js and the model code load after the shell is on screen.
const ModelViewport = lazy(() => import('@/features/viewport/ModelViewport'));

const PANELS: Readonly<Record<PanelId, () => JSX.Element>> = {
  search: SearchPanel,
  tree: TreePanel,
  tools: ToolsPanel,
  settings: SettingsPanel,
};

/**
 * The model view: the 3D viewport with the interface laid over it
 * (UI Inventory §1). Three rows: top bar, a middle band for the panels, and
 * the bottom edge for the system bar or the selection sheet. Because the
 * panels live in the middle band, the bottom sheet can never cover them
 * (the reference hides the lower tree rows behind its sheet, INT-143).
 *
 * A study mode (Isolate and the viewers that go with it) takes the whole
 * window instead: its screen lies over the same 3D view, and the bars and
 * panels of the main screen are away until it is left (`06_21`, `08_04`).
 * Slices is the exception: there the side bar stays, dimmed (`06_18`).
 *
 * A tool changes the frame as well (ADD-85): its banner and its list stand in
 * place of the side bar, the panels and the bar of the systems. What the tools
 * leave on the view is there with and without a tool, but not in a mode.
 *
 * A quiz replaces all of it too, and the 3D view gives way to its panel (D-87).
 *
 * The picker of the models comes in from the left over all of it (ADD-99).
 */
export function ModelScreen() {
  const wide = useMediaQuery(`(min-width: ${WIDE_LAYOUT_MIN_WIDTH}px)`);
  const selectedId = useSelectionStore(selectPrimaryId);
  const openPanel = useUiStore((state) => state.openPanel);
  const modelsOpen = useUiStore((state) => state.modelsOpen);
  const saving = useUiStore((state) => state.saving);
  const mode = useStudyStore((state) => state.mode);
  const active = useToolsStore((state) => state.active);
  const run = useQuizStore((state) => state.run);
  const finding = run?.phase === 'question' && questionOf(run)?.type === 'identify-structure';
  // A mode is opened from the main screen only, where no tool is in use.
  const tool = mode || run ? null : active;
  const node = selectedId === undefined ? undefined : table.get(selectedId);
  const OpenPanel = openPanel === null ? null : PANELS[openPanel];

  return (
    <div className={styles.screen}>
      <h1 className="visually-hidden">3D model</h1>
      <div className={styles.stage}>
        {mode || tool || run ? null : (
          <div className={styles.top}>
            <SceneName />
            <TopBar />
          </div>
        )}
        {/* A cut covers the view completely: nobody may turn what cannot be seen. */}
        <main
          className={styles.viewport}
          aria-label="3D model"
          data-tool={tool ?? undefined}
          data-quiz={run ? (finding ? 'find' : 'look') : undefined}
          inert={!run && mode?.kind === 'slices'}
        >
          <Suspense
            fallback={
              <p className={styles.loading} role="status">
                Loading the 3D view…
              </p>
            }
          >
            <ModelViewport />
          </Suspense>
          {mode || run ? null : <AnnotationLayer />}
        </main>
        {run ? (
          <QuizScreen />
        ) : mode ? (
          <StudyScreen mode={mode} />
        ) : tool ? (
          <ToolScreen key={tool} tool={tool} />
        ) : (
          <>
            <div className={styles.middle}>
              <div className={styles.left}>
                {wide && node ? <SelectionSheet node={node} placement="side" /> : null}
              </div>
              <div className={styles.right} id={PANEL_REGION_ID}>
                {OpenPanel ? <OpenPanel /> : null}
              </div>
            </div>
            <div className={styles.bottom}>
              {!wide && node ? (
                <>
                  <SelectionActions node={node} floating />
                  <SelectionSheet node={node} placement="bottom" />
                </>
              ) : (
                <SystemBar />
              )}
            </div>
            {modelsOpen ? <ModelsPicker /> : null}
          </>
        )}
      </div>
      {saving ? (
        <SaveScreenDialog
          onClose={() => {
            useUiStore.getState().setSaving(false);
          }}
        />
      ) : null}
      {mode === null && tool === null && run === null ? <Sidebar /> : null}
      {mode?.kind === 'slices' && run === null ? (
        <div className={styles.resting} inert>
          <Sidebar />
        </div>
      ) : null}
    </div>
  );
}
