import { useId } from 'react';
import { Panel } from '@/design-system';
import { type Preferences, usePreferencesStore } from '@/stores/preferences';
import { PANEL_BUTTON } from '@/features/sidebar/panelRegion';
import { useUiStore } from '@/stores/ui';
import styles from './SettingsPanel.module.css';

const MOTION: readonly { value: Preferences['reducedMotion']; label: string }[] = [
  { value: 'system', label: 'Follow the system setting' },
  { value: 'on', label: 'Reduce motion' },
  { value: 'off', label: 'Full motion' },
];
const QUALITY: readonly { value: Preferences['quality']; label: string }[] = [
  { value: 'auto', label: 'Automatic' },
  { value: 'low', label: 'Low (fastest)' },
  { value: 'high', label: 'High (sharpest)' },
];

/** Preferences that are stored on this device. */
export function SettingsPanel() {
  const preferences = usePreferencesStore((state) => state.preferences);
  const update = usePreferencesStore((state) => state.update);
  const close = useUiStore((state) => state.closePanel);
  const motionId = useId();
  const qualityId = useId();
  return (
    <Panel
      title="Settings"
      onClose={close}
      closeOnEscape={false}
      findOpener={PANEL_BUTTON.settings}
    >
      <div className={styles.body}>
        <div className={styles.field}>
          <label htmlFor={motionId}>Motion</label>
          <select
            id={motionId}
            value={preferences.reducedMotion}
            onChange={(event) => {
              const choice = MOTION.find((option) => option.value === event.target.value);
              if (choice) update({ reducedMotion: choice.value });
            }}
          >
            {MOTION.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <p>
            With reduced motion the view jumps instead of gliding, and it stops as soon as you let
            go.
          </p>
        </div>
        <div className={styles.field}>
          <label htmlFor={qualityId}>Rendering quality</label>
          <select
            id={qualityId}
            value={preferences.quality}
            onChange={(event) => {
              const choice = QUALITY.find((option) => option.value === event.target.value);
              if (choice) update({ quality: choice.value });
            }}
          >
            {QUALITY.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <p>Lower quality draws fewer pixels, which helps on slow graphics hardware.</p>
        </div>
        <p className={styles.note}>
          Settings are kept in this browser only. Nothing is sent anywhere.
        </p>
      </div>
    </Panel>
  );
}
