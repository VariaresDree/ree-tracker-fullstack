// @vitest-environment jsdom
import { afterEach, describe, it, expect, vi } from 'vitest';
import { shareText } from './shareText';

const set = (key, value) => Object.defineProperty(navigator, key, { value, configurable: true });
afterEach(() => { set('share', undefined); });

describe('shareText', () => {
  it('uses the share sheet, and a closed sheet copies nothing', async () => {
    const writeText = vi.fn().mockResolvedValue();
    set('clipboard', { writeText });
    set('share', vi.fn().mockResolvedValue());
    expect(await shareText({ title: 't', text: 'hi' })).toBe('shared');
    set('share', vi.fn().mockRejectedValue(Object.assign(new Error('x'), { name: 'AbortError' })));
    expect(await shareText({ title: 't', text: 'hi' })).toBe('closed');
    expect(writeText).not.toHaveBeenCalled();
  });
  it('copies when there is no share sheet, or it fails', async () => {
    const writeText = vi.fn().mockResolvedValue();
    set('clipboard', { writeText });
    expect(await shareText({ title: 't', text: 'hi' })).toBe('copied');
    set('share', vi.fn().mockRejectedValue(new Error('not allowed')));
    expect(await shareText({ title: 't', text: 'hi' })).toBe('copied');
    writeText.mockRejectedValue(new Error('blocked'));
    expect(await shareText({ title: 't', text: 'hi' })).toBe('failed');
  });
});
