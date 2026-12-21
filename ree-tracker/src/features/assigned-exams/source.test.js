import { describe, it, expect } from 'vitest'
import { parseCode, seriesText, sourceChoices, sourceOf } from './source.js'

describe('review center codes', () => {
  it.each([
    ['CG2026A', 'coach-g', 'Coach G', '2026'],
    ['PSept2026L', 'powerline', 'Powerline', 'Sept 2026'],
    ['P2026L', 'powerline', 'Powerline', '2026'],
    ['D2026F', 'dreamforce', 'Dreamforce', '2026'],
    ['DDec2026F', 'dreamforce', 'Dreamforce', 'Dec 2026'],
    ['RMay2027X', 'r-x', 'R…X', 'May 2027'],
  ])('%s', (code, key, name, season) => {
    expect(parseCode(code)).toEqual({ key, name, season, code })
  })

  it('a month series or no series is not a code', () => {
    expect(parseCode('August 2024')).toBeNull()
    expect(parseCode(null)).toBeNull()
    expect(seriesText('August 2024')).toBe('August 2024')
  })

  it('reads the code at either end of a title', () => {
    expect(sourceOf('Electromagnetics - Review Problems (EE) PSept2026L').name).toBe('Powerline')
    expect(sourceOf('P2026L Math 01 Evaluation Exam').name).toBe('Powerline')
    expect(sourceOf('Algebra - Topic Check (MATH)').key).toBe('own')
    expect(seriesText('PSept2026L')).toBe('Powerline · Sept 2026')
  })

  it('lists centers known first, own sets last, with counts', () => {
    const items = ['A - Test (MATH) CG2026A', 'B - Test (EE) PSept2026L', 'C - Topic Check (EE)', 'D - Test (EE) CG2026A']
      .map((title) => ({ title }))
    expect(sourceChoices(items)).toEqual([
      { key: 'coach-g', name: 'Coach G', count: 2 },
      { key: 'powerline', name: 'Powerline', count: 1 },
      { key: 'own', name: 'Own sets', count: 1 },
    ])
  })
})
