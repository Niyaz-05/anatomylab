import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { APP_DESCRIPTION, APP_NAME } from '@/app/config';
import {
  type LicenceUse,
  loadContentLicences,
  loadModelLicences,
} from '@/features/anatomy/licences';
import styles from './AboutPage.module.css';
import { Page } from './Page';

interface Credits {
  readonly models: readonly LicenceUse[];
  readonly content: readonly LicenceUse[];
}

type CreditsState =
  { status: 'loading' } | { status: 'ready'; credits: Credits } | { status: 'error' };

function LicenceList({ uses }: { uses: readonly LicenceUse[] }) {
  return (
    <ul>
      {uses.map((use) => (
        <li key={use.key}>
          <strong>{use.licence.name}</strong>, {use.licence.holder} ({use.files}{' '}
          {use.files === 1 ? 'file' : 'files'}
          {use.sample ? ', sample material' : ''})
          {use.licence.attribution ? `. ${use.licence.attribution}` : ''}
          {use.licence.url ? (
            <>
              {' '}
              <a href={use.licence.url} target="_blank" rel="noreferrer">
                Licence text
              </a>
            </>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/** Help, privacy and the attribution list (DR-44). */
export function AboutPage() {
  const [state, setState] = useState<CreditsState>({ status: 'loading' });

  useEffect(() => {
    let active = true;
    Promise.all([loadModelLicences(), loadContentLicences()]).then(
      ([models, content]) => {
        if (active) setState({ status: 'ready', credits: { models, content } });
      },
      (error: unknown) => {
        console.error('The attribution list could not be loaded.', error);
        if (active) setState({ status: 'error' });
      },
    );
    return () => {
      active = false;
    };
  }, []);

  return (
    <Page title="Help & About">
      <section>
        <h2>{APP_NAME}</h2>
        <p>{APP_DESCRIPTION}</p>
        <p>
          Version {__APP_VERSION__}. {APP_NAME} is an independent product. Its program code,
          interface design, 3D models and anatomy text are its own or separately licensed, as listed
          below.
        </p>
      </section>

      <section>
        <h2>Using the 3D view</h2>
        <dl className={styles.keys}>
          <div>
            <dt>Rotate</dt>
            <dd>
              Drag with the left mouse button, or with one finger. Let go while moving and the view
              turns on a little.
            </dd>
          </div>
          <div>
            <dt>Zoom</dt>
            <dd>
              Turn the mouse wheel, or pinch with two fingers. The view zooms towards the pointer.
            </dd>
          </div>
          <div>
            <dt>Move</dt>
            <dd>Drag with the right or the middle mouse button, or with two fingers.</dd>
          </div>
          <div>
            <dt>Select</dt>
            <dd>
              Click a structure, or choose it in the Anatomy Tree. Click empty space to clear the
              selection.
            </dd>
          </div>
          <div>
            <dt>Go to a structure</dt>
            <dd>
              Choose it in the Anatomy Tree or in the path at the top, or double-click it. The Home
              button brings back the whole body.
            </dd>
          </div>
          <div>
            <dt>Study one structure</dt>
            <dd>
              Isolate shows it by itself. Parts, Surfaces, Landmarks, Sutures and Craniometrics mark
              places on it, and Slices cuts through it. The cross, Back or Escape leads out again.
            </dd>
          </div>
          <div>
            <dt>Keyboard</dt>
            <dd>
              Press Tab until the 3D view has a ring around it. The arrow keys turn it; plus and
              minus zoom.
            </dd>
          </div>
          <div>
            <dt>Undo, redo</dt>
            <dd>
              Ctrl+Z and Ctrl+Y (Cmd+Z and Shift+Cmd+Z on a Mac), or the buttons at the top left.
            </dd>
          </div>
        </dl>
      </section>

      <section>
        <h2>Privacy</h2>
        <p>
          {APP_NAME} collects no usage data and sends nothing about you anywhere. Your settings, the
          screens you save and what you opened last are stored in this browser only.
        </p>
      </section>

      <section>
        <h2>Attributions</h2>
        {state.status === 'loading' ? <p role="status">Loading the attribution list…</p> : null}
        {state.status === 'error' ? (
          <p role="alert">The attribution list could not be loaded.</p>
        ) : null}
        {state.status === 'ready' ? (
          <>
            <h3>3D models</h3>
            {state.credits.models.length > 0 ? (
              <LicenceList uses={state.credits.models} />
            ) : (
              <p>
                No model files are installed yet. The skeleton on screen is a schematic placeholder
                that the app generates itself; it is not anatomically exact.
              </p>
            )}
            {state.credits.models.length > 0 ? (
              <p>
                Some of what you see is worked out by {APP_NAME} from the shape of the model and is
                approximate: the joint surfaces, where the parts, landmarks and sutures of a bone
                lie, and the cuts in Slices. The spongy inside of a bone in a cut is a drawing.
              </p>
            ) : null}
            <h3>Anatomy text and media</h3>
            {state.credits.content.length > 0 ? (
              <LicenceList uses={state.credits.content} />
            ) : (
              <p>No content files are installed.</p>
            )}
          </>
        ) : null}
        <h3>Software</h3>
        <p>
          Built with open-source software, including React, three.js, React Three Fiber, Zustand,
          Zod, React Router, Radix UI, Workbox, the Lucide icons and the Inter typeface.{' '}
          <a
            href={`${import.meta.env.BASE_URL}third-party-notices.txt`}
            target="_blank"
            rel="noreferrer"
          >
            Open-source licences and notices
          </a>
        </p>
      </section>

      <section>
        <h2>For reviewers</h2>
        <p>
          <Link to="/design-system">Design system gallery</Link>: the colours, type, spacing and
          components the interface is built from.
        </p>
      </section>
    </Page>
  );
}
