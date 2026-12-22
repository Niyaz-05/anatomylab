import { describe, expect, it } from 'vitest';
import { APP_NAME, STORAGE_NAMESPACE } from './config';

describe('app identity', () => {
  it('uses the product name from one constant', () => {
    expect(APP_NAME).toBe('AnatomyLab');
  });

  it('keeps the storage namespace independent of the display name', () => {
    expect(STORAGE_NAMESPACE).toMatch(/^[a-z]+$/);
    expect(STORAGE_NAMESPACE).not.toBe(APP_NAME.toLowerCase());
  });
});
