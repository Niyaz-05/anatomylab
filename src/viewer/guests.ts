import { Group } from 'three';
import type { GuestObject } from './types';

/**
 * What is shown beside the model without being a part of it: a 3D file of the
 * user's own (D-77). Each stands in a holder that says where, how large and
 * how far turned it is; the object itself is left as it was made.
 */
export class GuestLayer {
  readonly group = new Group();
  private readonly holders = new Map<string, Group>();

  show(guests: readonly GuestObject[]): void {
    const wanted = new Set(guests.map((guest) => guest.id));
    for (const [id, holder] of this.holders) {
      if (wanted.has(id)) continue;
      // The object is its maker's to dispose of: it may be shown again by Undo.
      holder.clear();
      this.group.remove(holder);
      this.holders.delete(id);
    }
    for (const guest of guests) {
      let holder = this.holders.get(guest.id);
      if (!holder) {
        holder = new Group();
        this.holders.set(guest.id, holder);
        this.group.add(holder);
      }
      if (holder.children[0] !== guest.object) {
        holder.clear();
        holder.add(guest.object);
      }
      holder.position.set(...guest.position);
      holder.rotation.y = guest.turn;
      holder.scale.setScalar(guest.scale);
    }
  }

  clear(): void {
    this.show([]);
  }
}
