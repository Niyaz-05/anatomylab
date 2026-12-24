import { table } from '@/features/anatomy/anatomy';

/**
 * Where the path in the top bar ends.
 *
 * Observed (research screenshot 12_35): with the left femur selected and then
 * the Skeletal System row chosen, the path still ran down to the femur and
 * "Skeletal System" was the marked level. So a step back to a level of the
 * path keeps the path; any other selection starts a new one, and without a
 * selection there is none.
 */
export function trailEndFor(
  selectedId: string | undefined,
  previousEnd: string | undefined,
): string | undefined {
  if (selectedId === undefined) return undefined;
  if (previousEnd === undefined || previousEnd === selectedId) return selectedId;
  if (table.get(previousEnd) === undefined) return selectedId;
  const onOldPath = table.path(previousEnd).some((node) => node.id === selectedId);
  return onOldPath ? previousEnd : selectedId;
}
