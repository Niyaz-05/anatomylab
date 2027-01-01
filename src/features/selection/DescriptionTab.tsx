import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { useNodeContent } from '@/features/anatomy/content';
import styles from './Selection.module.css';

const QUICK_FACT_LABELS = {
  location: 'Location',
  boneType: 'Bone type',
  keyFeatures: 'Key features',
  articulatesWith: 'Articulates with',
  origin: 'Origin',
  insertion: 'Insertion',
  action: 'Action',
  innervation: 'Innervation',
  arterialSupply: 'Arterial supply',
  role: 'Function',
  arisesFrom: 'Arises from',
  drains: 'Drains',
  course: 'Course',
  branches: 'Branches',
  tributaries: 'Tributaries',
  supplies: 'Supplies',
  endsIn: 'Ends in',
} as const;

const asText = (value: string | readonly string[]): string =>
  typeof value === 'string' ? value : value.join(', ');

/**
 * Quick Facts and prose of a structure. Shows what exists and says what does
 * not. Its other names are behind the button beside its name (`NamesButton`).
 */
export function DescriptionTab({ node }: { node: AnatomyNode }) {
  const state = useNodeContent(node);
  if (state.status === 'loading') {
    return (
      <p className={styles.message} role="status">
        Loading the description…
      </p>
    );
  }
  if (state.status === 'error') {
    return (
      <p className={styles.message} role="alert">
        The description could not be loaded.
      </p>
    );
  }
  const description = state.content?.description;
  const facts = description?.quickFacts;
  const factKeys = facts
    ? (Object.keys(QUICK_FACT_LABELS) as (keyof typeof QUICK_FACT_LABELS)[]).filter(
        (key) => facts[key] !== undefined,
      )
    : [];

  return (
    <article className={styles.description}>
      {state.content?.sample ? (
        <p className={styles.sample}>
          Sample text written for development. It will be replaced by reviewed content.
        </p>
      ) : null}
      {description ? (
        <>
          {description.summary ? <p>{description.summary}</p> : null}
          {facts && factKeys.length > 0 ? (
            <section aria-labelledby="quick-facts-heading">
              <h3 id="quick-facts-heading">Quick facts</h3>
              <dl className={styles.facts}>
                {factKeys.map((key) => {
                  const value = facts[key];
                  return value === undefined ? null : (
                    <div key={key}>
                      <dt>{QUICK_FACT_LABELS[key]}</dt>
                      <dd>{asText(value)}</dd>
                    </div>
                  );
                })}
              </dl>
            </section>
          ) : null}
          {description.sections.map((section) => (
            <section key={section.heading}>
              <h3>{section.heading}</h3>
              {section.paragraphs.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </section>
          ))}
          {description.references.length > 0 ? (
            <section>
              <h3>References</h3>
              <ol className={styles.references}>
                {description.references.map((reference) => (
                  <li key={reference.citation}>{reference.citation}</li>
                ))}
              </ol>
            </section>
          ) : null}
        </>
      ) : (
        <p className={styles.message}>No description has been written for this structure yet.</p>
      )}
    </article>
  );
}
