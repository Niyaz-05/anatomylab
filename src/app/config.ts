/**
 * Product identity. The display name lives here and nowhere else:
 * the HTML title, the web manifest and every UI string read it from this file.
 */
export const APP_NAME = 'AnatomyLab';

/** One-line description used in metadata and on the About screen. */
export const APP_DESCRIPTION = 'Interactive 3D human anatomy for study and teaching.';

/**
 * Prefix for everything the app stores on the device. It is deliberately
 * independent of APP_NAME so that renaming the product never orphans saved data.
 */
export const STORAGE_NAMESPACE = 'alab';

/** Theme colour of the browser chrome and the installed app window. */
export const APP_THEME_COLOR = '#14161a';
