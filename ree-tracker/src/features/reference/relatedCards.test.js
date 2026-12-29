import { describe, expect, it } from 'vitest';
import { relatedCards } from './relatedCards';

const card = (id, name, formulaLatex, description, variables = [], subtopic = 'resistance') => (
  { id, name, formulaLatex, description, variables, subtopic: { id: subtopic } }
);
const v = (symbol, meaning) => ({ symbol, meaning });
const CARDS = [
  card('ohm', 'Ohm’s Law and Electric Power', '$V = IR$', 'Relates voltage, current and resistance.', [v('$V$', 'voltage'), v('$I$', 'current'), v('$R$', 'resistance')], 'laws'),
  card('temp', 'Temperature Dependence of Resistance', String.raw`$R_2 = R_1[1 + \alpha_1(T_2 - T_1)]$`, 'Resistance of a conductor at another temperature.', [v('$R_1$', 'resistance at the first temperature'), v(String.raw`$\alpha_1$`, 'temperature coefficient')]),
  card('rho', 'Resistance of a Conductor', String.raw`$R = \frac{\rho L}{A}$`, 'From its length and area.', [v(String.raw`$\rho$`, 'resistivity'), v('$L$', 'length'), v('$A$', 'area')]),
  card('par', 'Resistors in Parallel', String.raw`$\frac{1}{R} = \sum\frac{1}{R_k}$`, 'Combines parallel resistors.', [v('$R_k$', 'each resistor')]),
];
const HOT_COIL = {
  subtopicId: 'resistance',
  text: 'A copper coil has a resistance of 100 Ω at 0 °C. Find its resistance at a temperature of 70 °C if the temperature coefficient is 0.00427.',
  fixedExplanation: String.raw`**Solution:** Use the temperature coefficient: $R_2 = R_1(1 + \alpha_1\Delta T) = 100(1.2989) = 129.9$ Ω.`,
};
const ids = (q, cards = CARDS) => relatedCards(q, cards).map((c) => c.id);

describe('relatedCards', () => {
  it('finds the formula the solution worked with', () => {
    expect(ids(HOT_COIL)[0]).toBe('temp');
  });

  it('shows two at most, and nothing that only shares a word', () => {
    expect(ids(HOT_COIL).length).toBeLessThanOrEqual(2);
    expect(ids(HOT_COIL)).not.toContain('par');
    expect(ids({ ...HOT_COIL, text: 'Who invented the voltaic pile?', fixedExplanation: 'Volta, in $1800 = $ the year.' })).toEqual([]);
  });

  it('says nothing for a question with no working, or before there are cards', () => {
    expect(ids({ ...HOT_COIL, fixedExplanation: 'The temperature coefficient raises the resistance of the conductor with temperature.' })).toEqual([]);
    expect(ids({ ...HOT_COIL, fixedExplanation: null })).toEqual([]);
    expect(ids(HOT_COIL, [])).toEqual([]);
    expect(relatedCards(null, CARDS)).toEqual([]);
  });

  it('asks more of a card filed under another subtopic', () => {
    // Close enough under its own subtopic, not under another.
    const q = { subtopicId: 'resistance', text: 'What is the resistance of a wire 10 m in length?', fixedExplanation: String.raw`$R = \frac{\rho L}{A} = 2$ Ω for that length and area.` };
    const own = ids(q);
    const other = ids({ ...q, subtopicId: 'elsewhere' });
    expect(own).toContain('rho');
    expect(other.length).toBeLessThanOrEqual(own.length);
  });

  it('copes with cards that have no variables, no formula or no subtopic', () => {
    expect(() => relatedCards(HOT_COIL, [{ id: 'x', name: 'Bare' }, { id: 'y', name: 'Temperature', variables: null, description: null, formulaLatex: null, subtopic: null }])).not.toThrow();
  });
});
