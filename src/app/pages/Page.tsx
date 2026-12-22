import { X } from 'lucide-react';
import { type ReactNode, useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { APP_NAME } from '@/app/config';
import styles from './Page.module.css';

export interface PageProps {
  title: string;
  children: ReactNode;
}

/** A full-window page that covers the model. The model keeps its state underneath. */
export function Page({ title, children }: PageProps) {
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    document.title = `${title} · ${APP_NAME}`;
    // Tell keyboard and screen-reader users that the page has changed.
    heading.current?.focus();
    return () => {
      document.title = APP_NAME;
    };
  }, [title]);

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 ref={heading} tabIndex={-1} className={styles.title}>
          {title}
        </h1>
        <Link to="/" className={styles.back}>
          <X aria-hidden="true" />
          Back to the model
        </Link>
      </header>
      <main className={styles.content}>{children}</main>
    </div>
  );
}
