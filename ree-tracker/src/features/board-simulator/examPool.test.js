import { describe, it, expect, vi, beforeEach } from 'vitest';

// The short mock's paper: split by the board's weights, on a clock at each subject's own pace.

const fetchVaultQuestions = vi.fn();
vi.mock('../../services/dbQueries', () => ({
  fetchVaultQuestions: (...a) => fetchVaultQuestions(...a),
  fetchBoardGroups: vi.fn(async () => null),
  fetchSyllabusWeights: vi.fn(async () => ({ Mathematics: 0.25, ESAS: 0.3, EE: 0.45 })),
}));
vi.mock('../../services/loadAi', () => ({ loadAi: vi.fn() }));
vi.mock('react-hot-toast', () => ({ default: vi.fn() }));
const { buildExamPool } = await import('./examPool');
const { configForProfile } = await import('./profiles');

beforeEach(() => {
  fetchVaultQuestions.mockImplementation(async (subject) => Array.from({ length: 80 }, (_, i) => ({ id: `${subject}${i}`, subject, subtopic: `t${i % 8}`, text: 'q', options: ['A', 'B'], answer: 'A' })));
});

describe('a short mock', () => {
  it.each([[30, { Mathematics: 7, ESAS: 9, EE: 14 }, 93], [20, { Mathematics: 5, ESAS: 6, EE: 9 }, 62], [50, { Mathematics: 12, ESAS: 15, EE: 23 }, 155]])('%i questions, by weight, at the board’s pace', async (count, split, minutes) => {
    const { pool, timeLimitSecs } = await buildExamPool({ ...configForProfile('short', {}), count }, { isOnline: true });
    expect(pool).toHaveLength(count);
    const of = (s) => pool.filter((q) => q.subject === s).length;
    expect({ Mathematics: of('Mathematics'), ESAS: of('ESAS'), EE: of('EE') }).toEqual(split);
    expect(timeLimitSecs).toBe(minutes * 60);
  });

  it('the mixed paper keeps its 100 items and five hours', async () => {
    const { pool, timeLimitSecs } = await buildExamPool(configForProfile('prc_blended', {}), { isOnline: true });
    expect(pool).toHaveLength(100);
    expect(timeLimitSecs).toBe(5 * 3600);
  });
});
