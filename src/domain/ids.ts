/**
 * Identifier conventions shared by the hierarchy, the content files and the
 * 3D assets. A node ID is `<kind>.<slug>[.<slug>][.left|.right]`, for example
 * `bone.femur.left` or `feature.atlas.facet-for-dens`. Mesh names in model
 * files are the same strings (docs/ASSET_SPEC.md).
 */

export type Side = 'L' | 'R' | 'none';

export const SIDE_SUFFIX: Readonly<Record<Side, string>> = { L: '.left', R: '.right', none: '' };
export const SIDE_LABEL: Readonly<Record<Side, string>> = {
  L: ' (Left)',
  R: ' (Right)',
  none: '',
};

const SIDE_PATTERN = /\.(left|right)$/;

export function sideOfId(id: string): Side {
  if (id.endsWith('.left')) return 'L';
  if (id.endsWith('.right')) return 'R';
  return 'none';
}

/** `bone.femur.left` -> `bone.femur`; unsided IDs are returned unchanged. */
export function stripSide(id: string): string {
  return id.replace(SIDE_PATTERN, '');
}

/** The ID of the same structure on the other side of the body, if it has one. */
export function twinIdOf(id: string): string | undefined {
  if (id.endsWith('.left')) return `${id.slice(0, -'.left'.length)}.right`;
  if (id.endsWith('.right')) return `${id.slice(0, -'.right'.length)}.left`;
  return undefined;
}

/** The `<kind>` prefix of an ID. */
export function kindPrefixOf(id: string): string {
  const dot = id.indexOf('.');
  return dot === -1 ? id : id.slice(0, dot);
}

/**
 * Content is written once per structure and shared by its left and right
 * twins: `bone.femur.left` and `bone.femur.right` both read `bone.femur`.
 * A node may point somewhere else with an explicit `contentRef`.
 */
export function contentKeyOf(node: { id: string; contentRef?: string | undefined }): string {
  return node.contentRef ?? stripSide(node.id);
}

/** Removes the " (Left)" / " (Right)" suffix from a display name. */
export function stripSideLabel(name: string): string {
  return name.replace(/ \((Left|Right)\)$/, '');
}
