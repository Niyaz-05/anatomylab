import { Check } from 'lucide-react';
// The menu behind Radix's dropdown menu. Used directly because it can hang from
// any element: one menu then serves every row of a long list.
import { Menu as RadixMenu } from 'radix-ui/internal';
import { type RefObject, useRef } from 'react';
import styles from './Menu.module.css';

export interface MenuItem {
  id: string;
  label: string;
  /** Makes the item a switch and says whether it is on. */
  checked?: boolean | undefined;
  disabled?: boolean | undefined;
  /** Small text after the label, e.g. why the item cannot be used yet. */
  hint?: string | undefined;
}

export interface MenuProps {
  /** Accessible name of the menu. */
  label: string;
  items: readonly MenuItem[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The element the menu hangs from. */
  anchorRef: RefObject<HTMLElement | null>;
  onSelect: (id: string) => void;
  /**
   * Called when the menu has closed, to put the keyboard focus where the
   * user can go on. Without it the focus returns to where it was before.
   * Neither happens when the user closed the menu by going somewhere else.
   */
  onCloseFocus?: (() => void) | undefined;
  side?: 'top' | 'right' | 'bottom' | 'left';
  align?: 'start' | 'center' | 'end';
}

/**
 * A menu of actions that hangs from an element of the caller's choice. Arrow
 * keys move, Enter or Space chooses, Escape or a click elsewhere closes. The
 * rest of the page stays usable while it is open.
 */
export function Menu({
  label,
  items,
  open,
  onOpenChange,
  anchorRef,
  onSelect,
  onCloseFocus,
  side = 'bottom',
  align = 'start',
}: MenuProps) {
  const hasSwitches = items.some((item) => item.checked !== undefined);
  const wentElsewhere = useRef(false);
  return (
    <RadixMenu.Root open={open} onOpenChange={onOpenChange} modal={false}>
      <RadixMenu.Anchor virtualRef={anchorRef} />
      <RadixMenu.Portal>
        <RadixMenu.Content
          aria-label={label}
          side={side}
          align={align}
          sideOffset={4}
          collisionPadding={8}
          loop
          className={styles.menu}
          // The menu key opens a menu of the browser as well, on whatever has
          // the focus by then: these entries. They have no use for it.
          onContextMenu={(event) => {
            event.preventDefault();
          }}
          onInteractOutside={() => {
            wentElsewhere.current = true;
          }}
          onCloseAutoFocus={(event) => {
            const elsewhere = wentElsewhere.current;
            wentElsewhere.current = false;
            if (elsewhere) event.preventDefault();
            else if (onCloseFocus) {
              event.preventDefault();
              onCloseFocus();
            }
          }}
        >
          {items.map((item) => {
            const content = (
              <>
                {hasSwitches ? (
                  <span className={styles.tick} aria-hidden="true">
                    {item.checked ? <Check /> : null}
                  </span>
                ) : null}
                <span className={styles.label}>{item.label}</span>
                {item.hint ? <span className={styles.hint}>{item.hint}</span> : null}
              </>
            );
            const shared = {
              className: styles.item,
              disabled: item.disabled,
              textValue: item.label,
              onSelect: () => {
                onSelect(item.id);
              },
            };
            return item.checked === undefined ? (
              <RadixMenu.Item key={item.id} {...shared}>
                {content}
              </RadixMenu.Item>
            ) : (
              <RadixMenu.CheckboxItem key={item.id} {...shared} checked={item.checked}>
                {content}
              </RadixMenu.CheckboxItem>
            );
          })}
        </RadixMenu.Content>
      </RadixMenu.Portal>
    </RadixMenu.Root>
  );
}
