import { Volume2 } from 'lucide-react';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { IconButton, showToast } from '@/design-system';
import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { useNodeContent } from '@/features/anatomy/content';
import styles from './SpeakButton.module.css';
import { localVoice, onVoicesChange, play, silence, sourceOf, voicesNow } from './voice';

/** The device's own English voice; a stable value for React: the same object as long as it is the same voice. */
const useLocalVoice = (): SpeechSynthesisVoice | null =>
  useSyncExternalStore(onVoicesChange, () => localVoice(voicesNow()));

/**
 * The speaker beside the name of a structure (F-14, INT-053): a click says the
 * name, a second click stops it. Where the device has no voice of its own and
 * there is no recording, there is no speaker either: a button that cannot do
 * anything would look like a fault.
 */
export function SpeakButton({ node }: { node: AnatomyNode }) {
  const state = useNodeContent(node);
  const voice = useLocalVoice();
  const [speaking, setSpeaking] = useState(false);
  // Another structure, or none: the name of the last one is not wanted any more.
  useEffect(() => silence, [node.id]);

  const content = state.status === 'ready' ? state.content : undefined;
  const source = sourceOf(node.name, content, voice ? [voice] : []);
  if (!source) return null;
  return (
    <IconButton
      label={speaking ? 'Stop' : `Hear the name ${node.name}`}
      icon={<Volume2 className={speaking ? styles.speaking : undefined} />}
      onClick={() => {
        if (speaking) {
          silence();
          setSpeaking(false);
          return;
        }
        setSpeaking(true);
        play(source, (failed) => {
          setSpeaking(false);
          if (failed) {
            showToast({ title: 'The name could not be played', description: node.name });
          }
        });
      }}
    />
  );
}
