import { describe, it, expect } from 'vitest'
import { centerOf, codeChoices, codeOf, OWN } from './source.js'

describe('review-center codes', () => {
  it.each([
    ['Electromagnetism - Review Problems (EE) P2026L', 'P2026L', 'Powerline'],
    ['Algebra - Test (MATH) CG2024A', 'CG2024A', 'Coach G'],
    ['P2026L Math 01 Evaluation Exam', 'P2026L', 'Powerline'],
    ['Algebra - Test (MATH) PApril2027L', 'PApril2027L', 'Powerline'],
    ['D2026F Quiz No.1', 'D2026F', 'Dreamforce'],
    ['Math Preboard 1 (MATH) M2022V', 'M2022V', 'Multivector'],
    ['EE Refresher 1 - Solving (EE) U2024G', 'U2024G', 'Undergrounds'],
    ['EE Refresher 1 (EE) O2026S', 'O2026S', 'OpenSource'],
    ['EE Refresher 1 (EE) A2022C', 'A2022C', 'ACES'],
    ['EE Refresher 1 (EE) E2020X', 'E2020X', 'Excel'],
    ['Topic - Test (EE) RMay2027X', 'RMay2027X', null],
  ])('%s', (title, code, center) => {
    expect(codeOf(title)).toBe(code)
    expect(centerOf(code)).toBe(center)
  })

  it('a month series or no series is no code', () => {
    expect(codeOf('EE Refresher 1 (EE) August 2024')).toBeNull()
    expect(codeOf('Algebra - Topic Check (MATH)')).toBeNull()
  })

  it('lists codes by center, newest season first, then other codes, then sets with no code', () => {
    const items = ['A (MATH) CG2024A', 'B (EE) P2026L', 'C - Topic Check (EE)', 'D (EE) CG2024A', 'P2025L Quiz 1', 'F (EE) Z2026Q']
      .map((title) => ({ title }))
    expect(codeChoices(items)).toEqual([
      { key: 'CG2024A', count: 2 },
      { key: 'P2026L', count: 1 },
      { key: 'P2025L', count: 1 },
      { key: 'Z2026Q', count: 1 },
      { key: OWN, count: 1 },
    ])
  })
})
