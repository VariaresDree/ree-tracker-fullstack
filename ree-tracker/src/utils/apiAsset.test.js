// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { apiAsset } from './apiAsset';

afterEach(() => { delete window.Capacitor; });

describe('apiAsset', () => {
  it('is the site’s own address on the web, and the API’s in the Android app', () => {
    expect(apiAsset('/photos/a.jpg')).toBe('/photos/a.jpg');
    window.Capacitor = { isNativePlatform: () => true };
    expect(apiAsset('/photos/a.jpg')).toMatch(/^https?:\/\/.+\/api\/photos\/a\.jpg$/);
  });
});
