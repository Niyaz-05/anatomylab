import { Play } from 'lucide-react';
import type { NodeContent } from '@/domain/content/schema';
import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { useNodeContent } from '@/features/anatomy/content';
import styles from './ClinicalList.module.css';
import { clock, mediaItem } from './media';
import { playVideo } from './playerStore';

export type ClinicalFamily = 'treatments' | 'conditions' | 'exercises' | 'stretches';

const entriesOf = (content: NodeContent | undefined, family: ClinicalFamily) =>
  content?.[family] ?? [];

/**
 * Treatments, Conditions, Exercises and Stretches of a structure (F-25, F-26):
 * a list of videos, each with a picture that carries a play sign, and its name
 * (INT-065, INT-115). An entry without a video shows its text only.
 */
export function ClinicalList({ node, family }: { node: AnatomyNode; family: ClinicalFamily }) {
  const state = useNodeContent(node);
  if (state.status === 'loading') return <p role="status">Loading…</p>;
  if (state.status === 'error') return <p role="alert">This list could not be loaded.</p>;
  const entries = entriesOf(state.content, family);
  return (
    <ul className={styles.list}>
      {entries.map((entry) => {
        const video = entry.mediaId ? mediaItem(entry.mediaId) : undefined;
        const text = (
          <span className={styles.text}>
            <span className={styles.title}>{entry.title}</span>
            <span className={styles.summary}>{entry.summary}</span>
          </span>
        );
        if (!video) {
          return (
            <li key={entry.key} className={styles.row}>
              {text}
            </li>
          );
        }
        return (
          <li key={entry.key}>
            <button
              type="button"
              className={styles.row}
              onClick={() => {
                playVideo(video.id);
              }}
            >
              <span className={styles.picture} aria-hidden="true">
                {video.poster ? <img src={video.poster} alt="" /> : null}
                <Play className={styles.play} />
                {video.durationSeconds ? (
                  <span className={styles.length}>{clock(video.durationSeconds)}</span>
                ) : null}
              </span>
              {text}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
