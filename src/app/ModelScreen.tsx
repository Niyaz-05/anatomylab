import { type JSX, lazy, Suspense } from 'react';
import { useMediaQuery, WIDE_LAYOUT_MIN_WIDTH } from '@/design-system';
import { table } from '@/features/anatomy/anatomy';
import { SearchPanel } from '@/features/search/SearchPanel';
import { SelectionActions } from '@/features/selection/SelectionActions';
import { SelectionSheet } from '@/features/selection/SelectionSheet';
import { SettingsPanel } from '@/features/settings/SettingsPanel';
import { PANEL_REGION_ID } from '@/features/sidebar/panelRegion';
import { Sidebar } from '@/features/sidebar/Sidebar';
import { StudyScreen } from '@/features/study/StudyScreen';
import { SystemBar } from '@/features/system-bar/SystemBar';
import { ToolsPanel } from '@/features/tools/ToolsPanel';
import { TopBar } from '@/features/topbar/TopBar';
import { TreePanel } from '@/features/tree/TreePanel';
import { selectPrimaryId, useSelectionStore } from '@/stores/selection';
import { useStudyStore } from '@/stores/study';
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
 */
export function ModelScreen() {
  const wide = useMediaQuery(`(min-width: ${WIDE_LAYOUT_MIN_WIDTH}px)`);
  const selectedId = useSelectionStore(selectPrimaryId);
  const openPanel = useUiStore((state) => state.openPanel);
  const mode = useStudyStore((state) => state.mode);
  const node = selectedId === undefined ? undefined : table.get(selectedId);
  const OpenPanel = openPanel === null ? null : PANELS[openPanel];

  return (
    <div className={styles.screen}>
      <h1 className="visually-hidden">3D model</h1>
      <div className={styles.stage}>
        {mode ? null : <TopBar />}
        {/* A cut covers the view completely: nobody may turn what cannot be seen. */}
        <main className={styles.viewport} aria-label="3D model" inert={mode?.kind === 'slices'}>
          <Suspense
            fallback={
              <p className={styles.loading} role="status">
                Loading the 3D view…
              </p>
            }
          >
            <ModelViewport />
          </Suspense>
        </main>
        {mode ? (
          <StudyScreen mode={mode} />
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
          </>
        )}
      </div>
      {mode === null ? <Sidebar /> : null}
      {mode?.kind === 'slices' ? (
        <div className={styles.resting} inert>
          <Sidebar />
        </div>
      ) : null}
    </div>
  );
}
