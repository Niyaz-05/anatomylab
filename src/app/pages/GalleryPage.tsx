import { DesignGallery } from '@/features/gallery/DesignGallery';
import { Page } from './Page';

/** The design-system gallery as a page. Loaded on demand: it is a review tool, not part of the product. */
export default function GalleryPage() {
  return (
    <Page title="Design system">
      <DesignGallery />
    </Page>
  );
}
