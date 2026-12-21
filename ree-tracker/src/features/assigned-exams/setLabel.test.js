import { describe, it, expect } from 'vitest'
import { setLabel, labelText } from './setLabel.js'
import liveTitles from './__fixtures__/liveTitles.json'

const rows = [
  ['Algebra - Test (MATH) CG2026A', 'Algebra', 'Test', 'CG2026A', 'MATH'],
  ['Calculus 2 - Practice Problems 1 (MATH) CG2026A', 'Calculus 2', 'Practice Problems 1', 'CG2026A', 'MATH'],
  ['Algebra - Topic Check (MATH)', 'Algebra', 'Topic Check', null, 'MATH'],
  ['EE Preboard 1 (EE) CG2026A', 'EE Preboard 1', null, 'CG2026A', 'EE'],
  ['Math Weekly Exam 1 (MATH) CG2026A', 'Math Weekly Exam 1', null, 'CG2026A', 'MATH'],
  ['Quantities/units/constants (EE) - Topic Check (EE)', 'Quantities/units/constants (EE)', 'Topic Check', null, 'EE'],
  ['D2026F Quiz No.1', 'Quiz No.1', null, 'D2026F', null],
  ['P2026L Math 01 Evaluation Exam', 'Math 01 Evaluation Exam', null, 'P2026L', null],
  ['Electromagnetics - Review Problems (EE) PSept2026L', 'Electromagnetics', 'Review Problems', 'PSept2026L', 'EE'],
  ['AC 3-Phase - Test (EE) CG2026A', 'AC 3-Phase', 'Test', 'CG2026A', 'EE'],
  ['Fault Analysis – Test (EE) CG2026A', 'Fault Analysis', 'Test', 'CG2026A', 'EE'],
  ['Algebra - Test (math) CG2026A', 'Algebra', 'Test', 'CG2026A', 'MATH'],
]

describe('setLabel', () => {
  it.each(rows)('%s', (title, name, part, series, subject) => {
    expect(setLabel(title)).toEqual({ name, part, series, subject })
  })

  it.each([[''], [null], [undefined]])('empty input %j', (t) => {
    expect(setLabel(t)).toEqual({ name: '', part: null, series: null, subject: null })
  })

  it('collapses whitespace', () => {
    expect(setLabel('  Algebra   -   Test  (MATH)   CG2026A ').name).toBe('Algebra')
  })

  it('every live title gets a non-empty name', () => {
    expect(liveTitles.length).toBeGreaterThan(0)
    for (const title of liveTitles) {
      expect(setLabel(title).name, title).not.toBe('')
      if (/\s[-–—]\s/.test(title)) {
        expect(labelText(setLabel(title)), title).not.toMatch(/^(Test|Practice Problems|Topic Check)/)
      }
    }
  })
})

describe('labelText', () => {
  it('joins name and part', () => {
    expect(labelText(setLabel('Algebra - Test (MATH) CG2026A'))).toBe('Algebra · Test')
  })
  it('a refresher’s month is its series', () => {
    expect(setLabel('EE Refresher 3 (EE) August 2024')).toEqual({ name: 'EE Refresher 3', part: null, series: 'August 2024', subject: 'EE' })
  })
  it('name alone without a part', () => {
    expect(labelText(setLabel('EE Preboard 1 (EE) CG2026A'))).toBe('EE Preboard 1')
  })
})
