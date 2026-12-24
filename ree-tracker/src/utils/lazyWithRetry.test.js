// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { createElement as h, Suspense } from 'react';
import { render, screen } from '@testing-library/react';
import { importWithRetry, lazy } from './lazyWithRetry';

describe('importWithRetry', () => {
  it('tries a failed import again before giving up', async () => {
    const factory = vi.fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch dynamically imported module'))
      .mockResolvedValueOnce({ default: 'Screen' });
    await expect(importWithRetry(factory, [0, 0])).resolves.toEqual({ default: 'Screen' });
    expect(factory).toHaveBeenCalledTimes(2);
  });

  it('gives up after its retries, with the last error', async () => {
    const factory = vi.fn().mockRejectedValue(new Error('gone'));
    await expect(importWithRetry(factory, [0, 0])).rejects.toThrow('gone');
    expect(factory).toHaveBeenCalledTimes(3);
  });
});

describe('lazy', () => {
  const show = (Screen) => render(h(Suspense, { fallback: h('p', null, 'waiting') }, h(Screen)));

  it('a screen already fetched shows at once, with no placeholder', () => {
    const factory = vi.fn();
    show(lazy(factory, () => ({ default: () => h('p', null, 'the exam') })));
    expect(screen.getByText('the exam')).toBeInTheDocument();
    expect(factory).not.toHaveBeenCalled();
  });

  it('one that isn’t here yet waits for its download', async () => {
    show(lazy(() => Promise.resolve({ default: () => h('p', null, 'the exam') }), () => null));
    expect(screen.getByText('waiting')).toBeInTheDocument();
    expect(await screen.findByText('the exam')).toBeInTheDocument();
  });
});
