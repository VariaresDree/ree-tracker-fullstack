import { useState } from 'react';
import { afterEach, describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

vi.mock('../../services/dbQueries', () => ({ apiRequest: vi.fn() }));
vi.mock('../../utils/prepareFigure', () => ({ prepareFigure: vi.fn(async () => 'data:image/webp;base64,UklGRg==') }));
import { apiRequest } from '../../services/dbQueries';
import { FormField } from '../../components/ui';
import PictureTextarea from './PictureTextarea';

const PATH = `/figures/${'a'.repeat(32)}-800x400.webp`;
function Field() {
  const [text, setText] = useState('Find the current.');
  return <FormField label="Question text"><PictureTextarea value={text} onText={setText} /></FormField>;
}
const shot = new File(['x'], 'shot.png', { type: 'image/png' });
afterEach(() => vi.clearAllMocks());

describe('PictureTextarea', () => {
  it('takes a pasted screenshot, asks what it shows, saves it and adds its line', async () => {
    apiRequest.mockResolvedValue({ path: PATH });
    render(<Field />);
    const box = screen.getByLabelText('Question text');
    fireEvent.paste(box, { clipboardData: { files: [shot] } });
    const alt = await screen.findByLabelText('What the picture shows');
    expect(screen.getByRole('button', { name: 'Add to the text' })).toBeDisabled();
    fireEvent.change(alt, { target: { value: 'RL circuit [12 V]' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add to the text' }));
    await waitFor(() => expect(box).toHaveValue(`Find the current.\n\n![RL circuit 12 V](${PATH})`));
    expect(apiRequest).toHaveBeenCalledWith('/api/figures', 'POST', { data: 'data:image/webp;base64,UklGRg==' }, expect.anything());
    expect(screen.queryByLabelText('What the picture shows')).toBeNull();
  });

  it('keeps the picture and the text when saving fails', async () => {
    apiRequest.mockRejectedValue(new Error('Couldn’t reach the server.'));
    render(<Field />);
    fireEvent.paste(screen.getByLabelText('Question text'), { clipboardData: { files: [shot] } });
    fireEvent.change(await screen.findByLabelText('What the picture shows'), { target: { value: 'RL circuit' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add to the text' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t reach the server.');
    expect(screen.getByLabelText('What the picture shows')).toHaveValue('RL circuit');
    expect(screen.getByLabelText('Question text')).toHaveValue('Find the current.');
  });
});
