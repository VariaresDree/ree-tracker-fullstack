import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import BattleRivals from './BattleRivals';

const rival = (id, itemsAnswered, finished = false) => ({ id, displayName: id, itemsAnswered, finished });

describe('the other players while you answer', () => {
  it('says how many are ahead, someone who has handed in included, then each one’s count', () => {
    render(<BattleRivals answered={5} rivals={[rival('Ana', 7), rival('Ben', 5), rival('Carlo', 3, true), rival('Dina', 0)]} />);
    expect(screen.getByRole('region', { name: 'Other players' })).toHaveTextContent('2 of 4 ahead');
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Ana7', 'Ben5', 'Carlodone', 'Dina0']);
  });

  it('is nothing at all with nobody else in the room', () => {
    const { container } = render(<BattleRivals answered={0} rivals={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
