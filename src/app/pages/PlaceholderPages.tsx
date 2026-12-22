import { PlannedNote } from '@/features/shared/PlannedNote';
import { Page } from './Page';

export function HubPage() {
  return (
    <Page title="Hub">
      <PlannedNote phase={6}>
        The Hub will be the starting screen: models, atlas, videos and courses, with your recent
        views. The model you were working on stays as you left it.
      </PlannedNote>
    </Page>
  );
}

export function LibraryPage() {
  return (
    <Page title="Library">
      <PlannedNote phase={6}>
        The Library will list saved screens, atlas views, videos and quizzes, with search, sorting
        and filters.
      </PlannedNote>
    </Page>
  );
}

export function NotFoundPage() {
  return (
    <Page title="Page not found">
      <p>There is nothing at this address.</p>
    </Page>
  );
}
