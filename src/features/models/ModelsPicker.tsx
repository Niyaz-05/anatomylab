import clsx from 'clsx';
import { X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { IconButton, TabList, TabPanel, TabsRoot } from '@/design-system';
import { PlannedNote } from '@/features/shared/PlannedNote';
import { BODY, useSceneStore } from '@/stores/scene';
import { useUiStore } from '@/stores/ui';
import { useVisibilityStore } from '@/stores/visibility';
import { detailedModels, FULL_BODY, modelPicture, regionModels } from './catalogue';
import styles from './Models.module.css';
import { showModel } from './open';

const TABS = [
  { id: 'female', label: 'Female' },
  { id: 'male', label: 'Male' },
  { id: 'detailed', label: 'Detailed' },
];

/** The model in view, as the picker marks it. */
function useModelInView(): string {
  const modelId = useSceneStore((state) => state.modelId);
  const regionId = useVisibilityStore((state) => state.region?.id);
  return modelId === BODY ? (regionId ?? BODY) : modelId;
}

/** One model: its picture and its name. */
export function ModelTile({
  id,
  title,
  current,
  large = false,
}: {
  id: string;
  title: string;
  current: boolean;
  large?: boolean;
}) {
  return (
    <li className={clsx(large && styles.large)}>
      <button
        type="button"
        className={styles.tile}
        aria-current={current || undefined}
        data-model={id}
        onClick={() => {
          showModel(id);
        }}
      >
        <img src={modelPicture(id)} alt="" className={styles.picture} loading="lazy" />
        <span className={styles.name}>{title}</span>
      </button>
    </li>
  );
}

/** The tiles of the body: all of it, large, and its regions. */
export function BodyTiles({ current }: { current: string }) {
  return (
    <ul className={styles.tiles}>
      <ModelTile id={BODY} title={FULL_BODY.title} current={current === BODY} large />
      {regionModels.map((model) => (
        <ModelTile
          key={model.id}
          id={model.id}
          title={model.title}
          current={current === model.id}
        />
      ))}
    </ul>
  );
}

export function DetailedTiles({ current }: { current: string }) {
  return (
    <ul className={styles.tiles}>
      {detailedModels.map((model) => (
        <ModelTile
          key={model.id}
          id={model.id}
          title={model.title}
          current={current === model.id}
        />
      ))}
    </ul>
  );
}

/**
 * The picker of the models (F-24, INT-012, ADD-99): it opens from the left
 * over half the window, with the tabs Female, Male and Detailed and tiles of
 * four to a row; Full Body is two rows high, and the one in use has a frame.
 *
 * There is one body so far, that of an adult man: the data set has no other.
 * The Female tab is there because the reference has it, and it says so.
 */
export function ModelsPicker() {
  const current = useModelInView();
  const close = (): void => {
    useUiStore.getState().setModelsOpen(false);
    document.querySelector<HTMLElement>('[data-models-button]')?.focus();
  };
  const [tab, setTab] = useState(
    detailedModels.some((model) => model.id === current) ? 'detailed' : 'male',
  );
  const titleId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <section className={styles.picker} aria-labelledby={titleId}>
      <header className={styles.head}>
        <h2 id={titleId} ref={titleRef} tabIndex={-1} className={styles.title}>
          Models
        </h2>
        <IconButton label="Close Models" icon={<X />} onClick={close} />
      </header>
      <TabsRoot value={tab} onValueChange={setTab} className={styles.tabs}>
        <TabList label="Kinds of models" tabs={TABS} even />
        <TabPanel id="female" className={styles.panel}>
          <PlannedNote>
            There is no female body yet. The skeleton of this app comes from an open data set that
            holds the body of one adult man.
          </PlannedNote>
        </TabPanel>
        <TabPanel id="male" focusable={false} className={styles.panel}>
          <BodyTiles current={current} />
        </TabPanel>
        <TabPanel id="detailed" focusable={false} className={styles.panel}>
          <DetailedTiles current={current} />
        </TabPanel>
      </TabsRoot>
    </section>
  );
}
