import { type SyntheticEvent, useEffect, useId, useState } from 'react';
import { Button, Modal, showToast } from '@/design-system';
import { titleOf } from '@/features/models/catalogue';
import { useViewerAccess } from '@/features/viewport/viewerAccess';
import { actions } from '@/stores/actions';
import { useAnnotationsStore } from '@/stores/annotations';
import { type ScreenView, useLibraryStore } from '@/stores/library';
import styles from './Library.module.css';
import { viewNow } from './screens';

const NEW_GROUP = 'new';
/** The bones are back in their own colour by then: a change of the view fades for a quarter of a second. */
const PICTURE_AFTER_MS = 350;
const PICTURE = { width: 400, height: 300 } as const;

let count = 0;
/** An ID of our own: letters, digits and dashes, as the storage asks for. */
const newId = (kind: string): string => {
  count += 1;
  return `${kind}-${Date.now().toString(36)}-${count}`;
};

/**
 * Save New Screen (F-43, DR-38, ADD-108): the title with the picture of the view
 * under it; beside it where to save it, the model it belongs to, a line that
 * adds a description, and Save. The picture shows the bones in their own
 * colour: the dialog ends the selection, as it does in the reference.
 *
 * It is kept on this device only.
 */
export function SaveScreenDialog({ onClose }: { onClose: () => void }) {
  const groups = useLibraryStore((state) => state.groups);
  const [title, setTitle] = useState('');
  const [place, setPlace] = useState('');
  const [groupName, setGroupName] = useState('');
  const [describing, setDescribing] = useState(false);
  const [description, setDescription] = useState('');
  const [shot, setShot] = useState<{ view: ScreenView; picture: string } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const formId = useId();
  const importCount = useAnnotationsStore((state) => state.imports.length);

  useEffect(() => {
    useViewerAccess.getState().handle?.flushGesture();
    actions.clearSelection();
    const timer = setTimeout(() => {
      const picture = useViewerAccess.getState().handle?.picture(PICTURE.width, PICTURE.height);
      if (picture) setShot({ view: viewNow(), picture });
      else setProblem('There is no view to save yet.');
    }, PICTURE_AFTER_MS);
    return () => {
      clearTimeout(timer);
    };
  }, []);

  const save = async (): Promise<void> => {
    if (!shot) return;
    const library = useLibraryStore.getState();
    let groupId: string | null = place === '' ? null : place;
    if (place === NEW_GROUP) {
      const name = groupName.trim();
      if (name === '') {
        setProblem('The new group needs a name.');
        return;
      }
      groupId = newId('group');
      library.addGroup({ id: groupId, name });
    }
    setSaving(true);
    try {
      await library.saveScreen({
        id: newId('saved'),
        title: title.trim(),
        groupId,
        description: description.trim(),
        savedAt: new Date().toISOString(),
        picture: shot.picture,
        view: shot.view,
      });
      showToast({ title: 'Screen saved', description: title.trim(), tone: 'success' });
      onClose();
    } catch (error) {
      console.warn('The screen could not be saved.', error);
      setProblem('This device did not keep the screen. Its storage may be full or switched off.');
      setSaving(false);
    }
  };
  const submit = (event: SyntheticEvent): void => {
    event.preventDefault();
    if (title.trim() === '') setProblem('The screen needs a title.');
    else void save();
  };

  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Save New Screen"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} variant="primary" disabled={!shot || saving}>
            Save
          </Button>
        </>
      }
    >
      <form id={formId} className={styles.save} onSubmit={submit}>
        <div className={styles.fields}>
          <label className={styles.field}>
            Title
            <input
              value={title}
              maxLength={80}
              onChange={(event) => {
                setTitle(event.target.value);
                setProblem(null);
              }}
            />
          </label>
          {shot ? (
            <img src={shot.picture} alt="The view as it will be saved" className={styles.preview} />
          ) : (
            <span className={styles.preview} aria-hidden="true" />
          )}
        </div>
        <div className={styles.fields}>
          <label className={styles.field}>
            Save to
            <select
              value={place}
              onChange={(event) => {
                setPlace(event.target.value);
              }}
            >
              <option value="">My Screens</option>
              {groups.map((group) => (
                <option key={group.id} value={group.id}>
                  {group.name}
                </option>
              ))}
              <option value={NEW_GROUP}>New group…</option>
            </select>
          </label>
          {place === NEW_GROUP ? (
            <label className={styles.field}>
              Name of the group
              <input
                value={groupName}
                maxLength={60}
                onChange={(event) => {
                  setGroupName(event.target.value);
                  setProblem(null);
                }}
              />
            </label>
          ) : null}
          <p className={styles.field}>
            Model
            <b>{shot ? titleOf(shot.view.regionId ?? shot.view.modelId) : '…'}</b>
          </p>
          {describing ? (
            <label className={styles.field}>
              Description
              <textarea
                rows={3}
                value={description}
                maxLength={600}
                onChange={(event) => {
                  setDescription(event.target.value);
                }}
              />
            </label>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setDescribing(true);
              }}
            >
              Add description
            </Button>
          )}
          {importCount > 0 ? (
            <p className={styles.field}>Files you have brought in are not saved with a screen.</p>
          ) : null}
          {problem ? (
            <p className={styles.problem} role="alert">
              {problem}
            </p>
          ) : null}
        </div>
      </form>
    </Modal>
  );
}
