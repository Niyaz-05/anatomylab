import { Box } from 'lucide-react';
import { useState } from 'react';
import { Button, IconButton, Popover, showToast, Stepper, SystemIcon } from '@/design-system';
import type { SystemBarEntry } from '@/domain/hierarchy/schema';
import { structuresOf, systemBar, table } from '@/features/anatomy/anatomy';
import { actions } from '@/stores/actions';
import { systemHasOverrides, useVisibilityStore } from '@/stores/visibility';
import styles from './SystemBar.module.css';

const systemOf = (nodeId: string): string | undefined => table.get(nodeId)?.systemId;

/**
 * One button per body system, with its state written on it ("Bone", "Off").
 * A system that has structures opens a small layer control; the others say
 * that they are not available yet.
 */
export function SystemBar() {
  return (
    <div className={styles.bar} role="group" aria-label="Body systems">
      <IconButton
        label="Models"
        showLabel
        size="lg"
        icon={<Box />}
        aria-disabled="true"
        onClick={() => {
          showToast({ title: 'Models', description: 'The model picker is planned for Phase 6.' });
        }}
      />
      {systemBar.map((entry) =>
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
  );
}

function AvailableSystem({ entry }: { entry: SystemBarEntry }) {
  const [open, setOpen] = useState(false);
  const state = useVisibilityStore((store) => store.systems[entry.systemId]);
  const hasOverrides = useVisibilityStore((store) =>
    systemHasOverrides(entry.systemId, store.overrides, systemOf),
  );
  const enabled = state?.enabled ?? false;
  // Step 0 is "Off"; step n shows the layers up to the n-th.
  const step = enabled ? Math.min(entry.layers.length, (state?.depth ?? 0) + 1) : 0;
  const stepLabel = (value: number): string =>
    value === 0 ? 'Off' : (entry.layers[value - 1]?.label ?? 'On');

  return (
    <Popover
      label={`${entry.label} layers`}
      side="top"
      open={open}
      onOpenChange={setOpen}
      trigger={
        <IconButton
          label={entry.label}
          caption={stepLabel(step)}
          showLabel
          size="lg"
          icon={<SystemIcon name={entry.icon} />}
          badge={hasOverrides ? 'some structures are hidden or faded' : undefined}
          className={enabled ? styles.on : undefined}
        />
      }
    >
      <div className={styles.popover}>
        <Stepper
          label={`${entry.label} layers`}
          value={step}
          min={0}
          max={entry.layers.length}
          format={stepLabel}
          decreaseLabel="Show fewer layers"
          increaseLabel="Show more layers"
          onChange={(next) => {
            // Each system has one layer for now; deeper layers arrive with their systems.
            actions.setSystemEnabled(entry.systemId, next > 0, entry.label);
          }}
        />
        {hasOverrides ? (
          <Button
            size="sm"
            onClick={() => {
              actions.clearOverrides(structuresOf(entry.systemId).map((node) => node.id));
              setOpen(false);
            }}
          >
            Show hidden
          </Button>
        ) : null}
      </div>
    </Popover>
  );
}
