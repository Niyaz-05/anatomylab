import type { AnatomyNode } from '../../src/domain/hierarchy/schema';
import { ATTACHMENTS, endOf, JOINS } from './attachments';

/**
 * Writes the attachments of every muscle into the hierarchy: the IDs of the
 * structures its origin and its insertion lie on, of the same side of the body.
 * A muscle in the middle, such as the diaphragm, gets both sides.
 */
export function attach(muscular: readonly AnatomyNode[], skeletal: readonly AnatomyNode[]): void {
  const known = new Set([...muscular, ...skeletal].map((node) => node.id));
  const resolve = (id: string, side: AnatomyNode['side']): string[] => {
    if (known.has(id)) return [id];
    const sides = side === 'L' ? ['left'] : side === 'R' ? ['right'] : ['left', 'right'];
    const found = sides.map((name) => `${id}.${name}`).filter((sided) => known.has(sided));
    if (found.length === 0) throw new Error(`Nothing is called ${id} on the side ${side}`);
    return found;
  };
  for (const node of muscular) {
    if (node.kind !== 'muscle' && node.kind !== 'tendon') continue;
    const slug = node.id.split('.')[1] ?? '';
    const attachment = ATTACHMENTS[slug];
    if (!attachment) throw new Error(`No attachments are written for ${node.id}`);
    const idsOf = (text: string): string[] => {
      const { bones, muscles } = endOf(text);
      const others = muscles.flatMap((name) =>
        resolve(
          known.has(`tendon.${name}`) || known.has(`tendon.${name}.left`)
            ? `tendon.${name}`
            : `muscle.${name}`,
          node.side,
        ),
      );
      return [...bones.flatMap((bone) => resolve(bone, node.side)), ...others];
    };
    const origin = idsOf(attachment[0]);
    const joined = JOINS[slug];
    const insertion = [
      ...idsOf(attachment[1]),
      ...(joined === undefined ? [] : resolve(`muscle.${joined}`, node.side)),
    ];
    if (origin.length + insertion.length === 0) continue;
    node.relations = {
      ...(origin.length > 0 ? { origin } : {}),
      ...(insertion.length > 0 ? { insertion } : {}),
    };
  }
}
