import { useSearchParams } from 'react-router';
import { LIBRARY_TABS } from '@/features/library/shelves';
import { LibraryScreen } from '@/features/library/LibraryScreen';
import { Page } from './Page';

export function LibraryPage() {
  // The shelf is part of the address: the tiles of the Hub open one of their own, and Back in
  // the browser returns to the one a quiz or a screen was opened from. Changing it is no page
  // of its own to go back through.
  const [params, setParams] = useSearchParams();
  const asked = params.get('tab');
  const tab = LIBRARY_TABS.find((one) => one.id === asked)?.id ?? 'atlas';
  return (
    <Page title="Library">
      <LibraryScreen
        tab={tab}
        onTabChange={(id) => {
          setParams({ tab: id }, { replace: true });
        }}
      />
    </Page>
  );
}
