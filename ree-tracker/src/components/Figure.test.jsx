import { describe, it, expect } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { axe } from 'vitest-axe';
import LatexRenderer from './LatexRenderer';
import QuestionCard from '../features/quiz/QuestionCard';

const SRC = `/figures/${'a'.repeat(32)}-800x400.webp`;
const TEXT = `Find $i(t)$ in the circuit.\n\n![Series RL circuit](${SRC})`;

describe('pictures in question text', () => {
  it('shows the picture with its description and its space kept, and opens it', async () => {
    const { container } = render(<LatexRenderer content={TEXT} />);
    const img = screen.getByRole('img', { name: 'Series RL circuit' });
    expect(img).toHaveAttribute('src', SRC);
    expect(img).toHaveAttribute('width', '800');
    expect(container.querySelector('.katex')).not.toBeNull();
    expect((await axe(container)).violations).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Enlarge picture: Series RL circuit' }));
    expect(await screen.findByRole('dialog', { name: 'Picture' })).toBeInTheDocument();
  });

  it('never loads a picture from another site', () => {
    render(<LatexRenderer content="See ![net](https://example.com/n.png) and ![x](data:image/svg+xml;base64,PHN2Zz4=)" />);
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByText('[net]')).toBeInTheDocument();
  });

  it('says what it was when it doesn’t load, and tries again', () => {
    render(<LatexRenderer content={TEXT} />);
    fireEvent.error(screen.getByRole('img'));
    expect(screen.getByText(/Picture didn’t load: Series RL circuit/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByRole('img', { name: 'Series RL circuit' })).toBeInTheDocument();
  });

  it('keeps a picture choice one button, so tapping it answers', () => {
    const options = [`![Star](${SRC})`, 'Delta'];
    let picked = null;
    render(<QuestionCard question={{ text: TEXT, options }} selectedOption={null} showConfidence={false} onSelect={(o) => { picked = o; }} />);
    fireEvent.click(screen.getByRole('img', { name: 'Star' }));
    expect(picked).toBe(options[0]);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.querySelector('button button')).toBeNull();
  });
});
