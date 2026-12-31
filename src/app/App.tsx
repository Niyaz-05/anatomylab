import { Component, lazy, type ReactNode, Suspense, useEffect } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router';
import { Button, showToast, ToastProvider } from '@/design-system';
import { VideoPlayer } from '@/features/media/VideoPlayer';
import { keepModelForOffline } from '@/features/viewport/offlineModel';
import { createBrowserStorage } from '@/platform/storage';
import { registerServiceWorker } from '@/platform/pwa/registerServiceWorker';
import { useLibraryStore } from '@/stores/library';
import { usePreferencesStore } from '@/stores/preferences';
import { useQuizShelf } from '@/stores/quizShelf';
import { AppShell } from './AppShell';
import { APP_NAME, STORAGE_NAMESPACE } from './config';
import { AboutPage } from './pages/AboutPage';
import { HubPage } from './pages/HubPage';
import { LibraryPage } from './pages/LibraryPage';
import { NotFoundPage } from './pages/NotFoundPage';

const GalleryPage = lazy(() => import('./pages/GalleryPage'));

/** Reads the stored preferences and the library once, and keeps the reduced-motion choice on <html> for the style sheets. */
function usePreferences(): void {
  const reducedMotion = usePreferencesStore((state) => state.preferences.reducedMotion);

  useEffect(() => {
    const storage = createBrowserStorage(STORAGE_NAMESPACE);
    void usePreferencesStore.getState().hydrate(storage);
    void useLibraryStore.getState().hydrate(storage);
    void useQuizShelf.getState().hydrate(storage);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (reducedMotion === 'system') delete root.dataset.reducedMotion;
    else root.dataset.reducedMotion = reducedMotion;
  }, [reducedMotion]);
}

function useOfflineSupport(): void {
  useEffect(() => {
    registerServiceWorker({
      onOfflineReady: () => {
        // The app itself is stored. It is ready only when the 3D model is stored too.
        keepModelForOffline().then(
          () => {
            showToast({
              title: 'Ready to work offline',
              description: `${APP_NAME} now opens without a connection.`,
              tone: 'success',
            });
          },
          (error: unknown) => {
            console.warn('The 3D model could not be stored for offline use.', error);
          },
        );
      },
      onUpdateReady: (apply) => {
        showToast({
          title: 'A new version is ready',
          description: 'Reloading switches to it. Your current view will be reset.',
          duration: 60_000,
          action: { label: 'Reload', onSelect: apply },
        });
      },
    });
  }, []);
}

export function App() {
  usePreferences();
  useOfflineSupport();
  return (
    <AppErrorBoundary>
      <ToastProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<AppShell />}>
              <Route index element={null} />
              <Route path="hub" element={<HubPage />} />
              <Route path="library" element={<LibraryPage />} />
              <Route path="about" element={<AboutPage />} />
              <Route
                path="design-system"
                element={
                  <Suspense fallback={<p role="status">Loading…</p>}>
                    <GalleryPage />
                  </Suspense>
                }
              />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
          <VideoPlayer />
        </BrowserRouter>
      </ToastProvider>
    </AppErrorBoundary>
  );
}

/** Last line of defence: a readable message instead of an empty window. */
class AppErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(error: unknown): void {
    console.error(`${APP_NAME} stopped because of an error.`, error);
  }

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <div
        role="alert"
        style={{
          display: 'grid',
          placeContent: 'center',
          gap: '1rem',
          height: '100%',
          textAlign: 'center',
        }}
      >
        <p>Something went wrong and {APP_NAME} had to stop.</p>
        <Button
          variant="primary"
          onClick={() => {
            window.location.reload();
          }}
        >
          Reload
        </Button>
      </div>
    );
  }
}
