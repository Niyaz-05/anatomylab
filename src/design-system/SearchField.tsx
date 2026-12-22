import clsx from 'clsx';
import { Search, X } from 'lucide-react';
import { type KeyboardEvent, useId, useRef } from 'react';
import styles from './SearchField.module.css';

export interface SearchFieldProps {
  /** Accessible name; not shown. */
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
  className?: string;
}

/**
 * Search input with a clear button. Clearing keeps the focus in the field so
 * the user can type again at once. Escape clears a non-empty field; on an
 * empty field it is left alone so that it can close the surrounding panel.
 */
export function SearchField({
  label,
  value,
  onChange,
  placeholder,
  autoFocus,
  className,
}: SearchFieldProps) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Escape' && value !== '') {
      event.preventDefault();
      event.stopPropagation();
      onChange('');
    }
  };

  return (
    <div className={clsx(styles.field, className)}>
      <label htmlFor={id} className={styles.visuallyHidden}>
        {label}
      </label>
      <Search className={styles.icon} aria-hidden="true" />
      <input
        ref={input}
        id={id}
        type="search"
        className={styles.input}
        value={value}
        placeholder={placeholder}
        autoComplete="off"
        spellCheck={false}
        // The tree panel opens with the cursor in its search field, as the reference does.
        // eslint-disable-next-line jsx-a11y/no-autofocus
        autoFocus={autoFocus}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        onKeyDown={onKeyDown}
      />
      {value !== '' ? (
        <button
          type="button"
          className={styles.clear}
          aria-label="Clear search"
          onClick={() => {
            onChange('');
            input.current?.focus();
          }}
        >
          <X aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
