import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { setNavCount, clearNavCounts, useNavCount } from './navCounts';

beforeEach(() => { act(() => clearNavCounts()); });

describe('navCounts', () => {
  it('a screen that loads a number shares it with the sidebar', () => {
    const { result } = renderHook(() => useNavCount('practice'));
    expect(result.current).toBe(0);
    act(() => setNavCount('practice', 12));
    expect(result.current).toBe(12);
  });
  it('keeps the last number when a load has none, and drops them all on sign-out', () => {
    const { result } = renderHook(() => useNavCount('exams'));
    act(() => setNavCount('exams', 3));
    act(() => setNavCount('exams', undefined));
    expect(result.current).toBe(3);
    act(() => clearNavCounts());
    expect(result.current).toBe(0);
  });
});
