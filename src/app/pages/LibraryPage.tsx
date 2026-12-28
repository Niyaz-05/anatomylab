import { useSearchParams } from 'react-router';
import { LIBRARY_TABS } from '@/features/library/shelves';
import { LibraryScreen } from '@/features/library/LibraryScreen';
import { Page } from './Page';

export function LibraryPage() {
  // The tiles of the Hub open a shelf of their own.
  const [params] = useSearchParams();
  const asked = params.get('tab');
  const tab = LIBRARY_TABS.find((one) => one.id === asked)?.id;
  return (
    <Page title="Library">
      <LibraryScreen key={tab ?? 'atlas'} startTab={tab} />
    </Page>
  );
}
