import { Box } from 'lucide-react';
import { useState } from 'react';
import { IconButton, PartlyIcon, Popover, showToast, Stepper, SystemIcon } from '@/design-system';
import type { SystemBarEntry } from '@/domain/hierarchy/schema';
import { systemBar, table } from '@/features/anatomy/anatomy';
import { switchOfEntry, systemStructureIds } from '@/features/anatomy/visibility';
import { actions } from '@/stores/actions';
import { BODY, useSceneStore } from '@/stores/scene';
import { useUiStore } from '@/stores/ui';
import { stepOf, switchOf, systemHasOverrides, useVisibilityStore } from '@/stores/visibility';
import styles from './SystemBar.module.css';

const systemOf = (nodeId: string): string | undefined => {
  const node = table.get(nodeId);
  return node && switchOf(node);
};

/**
 * One button per body system, with its state written on it ("Bone", "Off").
 * A system that has structures opens its layer control; the others say that
 * they are not available yet. A detailed model has no body systems: only the
 * button of the models stays (ADD-101).
 */
export function SystemBar() {
  const onBody = useSceneStore((state) => state.modelId === BODY);
  const modelsOpen = useUiStore((state) => state.modelsOpen);
  return (
    // The outer element is what the bar measures itself against: where there
    // is little room its labels are set smaller, so that all buttons fit.
    <div className={styles.dock}>
      <div
        className={styles.bar}
        role="group"
        aria-label={onBody ? 'Body systems' : 'Models'}
        data-alone={onBody ? undefined : ''}
      >
        <IconButton
          label="Models"
          showLabel
          size="lg"
          icon={<Box />}
          aria-expanded={modelsOpen}
          data-models-button=""
          onClick={() => {
            useUiStore.getState().setModelsOpen(!modelsOpen);
          }}
        />
        {(onBody ? systemBar : []).map((entry) =>
          table.require(entry.systemId).status === 'available' ? (
            <AvailableSystem key={entry.id} entry={entry} />
          ) : (
            <IconButton
              key={entry.id}
              label={entry.label}
              caption="Off"
              showLabel
              size="lg"
              icon={<SystemIcon name={entry.icon} />}
              aria-disabled="true"
              onClick={() => {
                showToast({
                  title: `${entry.label}: not available yet`,
                  description: 'This body system comes in a later phase.',
                });
              }}
            />
          ),
        )}
      </div>
    </div>
  );
}

/**
 * A system with structures, and its layer control (F-30, F-31).
 *
 * As observed in the reference: the control is a narrow column that rises
 * from the button, with a round plus above a round minus; it stays open while
 * they are pressed, and a second click on the system button closes it
 * (ADD-57). Minus steps down to "Off" and plus up again, one step and one
 * Undo step for each press; the button that cannot go further is dimmed
 * (ADD-58, ADD-73). While something of the system is hidden or faded the
 * button carries a badge and the column a third button on top, which shows
 * all of it again and leaves the column open (ADD-61).
 */
function AvailableSystem({ entry }: { entry: SystemBarEntry }) {
  const [open, setOpen] = useState(false);
  const systemId = switchOfEntry(entry);
  // Step 0 is "Off"; step n shows the layers up to the n-th.
  const step = useVisibilityStore((store) =>
    Math.min(entry.layers.length, stepOf(store.systems, systemId)),
  );
  const hasOverrides = useVisibilityStore((store) => systemHasOverrides(systemId, store, systemOf));
  const hasCuts = useVisibilityStore((store) =>
    systemHasOverrides(systemId, { overrides: {}, cuts: store.cuts }, systemOf),
  );
  const badgeText = hasCuts
    ? 'some structures are hidden, faded or cut'
    : 'some structures are hidden or faded';
  const stepLabel = (value: number): string =>
    value === 0 ? 'Off' : (entry.layers[value - 1]?.label ?? 'On');
  /** What a step is called in the history. */
  const actionLabel = (next: number): string =>
    next === 0
      ? `Hide ${entry.label}`
      : step === 0
        ? `Show ${entry.label}`
        : `Set ${entry.label} to ${stepLabel(next)}`;
  const structureIds = systemStructureIds(systemId);

  return (
    <Popover
      label={`${entry.label} layers`}
      side="top"
      sideOffset={2}
      open={open}
      onOpenChange={setOpen}
      className={styles.layers}
      trigger={
        <IconButton
          label={entry.label}
          caption={stepLabel(step)}
          showLabel
          size="lg"
          icon={<SystemIcon name={entry.icon} />}
          badge={hasOverrides ? badgeText : undefined}
          badgeIcon={<PartlyIcon />}
          className={step > 0 ? styles.on : undefined}
        />
      }
    >
      {hasOverrides ? (
        <button
          type="button"
          className={styles.showHidden}
          onClick={(event) => {
            // The button goes away with what it brought back. The keyboard
            // goes on from the buttons under it, not from the start of the page.
            const next = event.currentTarget.parentElement?.querySelector<HTMLElement>(
              '[role="group"] button:not([aria-disabled="true"])',
            );
            actions.showHidden(structureIds);
            next?.focus();
          }}
        >
          <span className={styles.showHiddenSign} aria-hidden="true">
            <PartlyIcon />
          </span>
          Show hidden
        </button>
      ) : null}
      <Stepper
        label={`${entry.label} layers`}
        value={step}
        min={0}
        max={entry.layers.length}
        format={stepLabel}
        orientation="vertical"
        appearance="round"
        valueHidden
        decreaseLabel="Show fewer layers"
        increaseLabel="Show more layers"
        onChange={(next) => {
          actions.setSystemStep(systemId, next, actionLabel(next), structureIds);
        }}
      />
    </Popover>
  );
}
