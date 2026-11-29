import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Tag } from '../../data/types';
import { renderWithProviders } from '../../test/render';
import { TagPicker } from './TagPicker';

const tags: Tag[] = [
  { id: 'calm', kind: 'emotion', label: 'Calm', sort: 1, archived: false },
  { id: 'fomo', kind: 'emotion', label: 'FOMO', sort: 2, archived: false },
  { id: 'bored', kind: 'emotion', label: 'Bored', sort: 3, archived: true },
  { id: 'ob', kind: 'poi_type', label: 'OB', sort: 1, archived: false },
];
const create = vi.fn(async ({ label }: { label: string }) => ({ id: 'new', label }));

vi.mock('../../data/tags', async (orig) => ({
  ...(await orig<typeof import('../../data/tags')>()),
  useTags: () => ({ data: tags }),
  useCreateTag: () => ({ mutateAsync: create }),
}));

describe('TagPicker', () => {
  it('shows only active tags of its kind', () => {
    renderWithProviders(<TagPicker kind="emotion" selected={[]} onChange={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Calm' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Bored' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'OB' })).not.toBeInTheDocument();
  });

  it('still shows an archived tag the trade already uses', () => {
    renderWithProviders(<TagPicker kind="emotion" selected={['bored']} onChange={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Bored' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('toggles multi-select and replaces in single mode', () => {
    const onChange = vi.fn();
    const { rerender } = renderWithProviders(
      <TagPicker kind="emotion" selected={['calm']} onChange={onChange} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'FOMO' }));
    expect(onChange).toHaveBeenLastCalledWith(['calm', 'fomo']);

    rerender(<TagPicker kind="emotion" single selected={['calm']} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'FOMO' }));
    expect(onChange).toHaveBeenLastCalledWith(['fomo']);
  });

  it('adds a new tag on Enter and selects it', async () => {
    const onChange = vi.fn();
    renderWithProviders(
      <TagPicker kind="emotion" label="emotion" selected={[]} onChange={onChange} />,
    );
    const input = screen.getByLabelText('Add emotion');
    fireEvent.change(input, { target: { value: 'Tired' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await vi.waitFor(() => expect(onChange).toHaveBeenCalledWith(['new']));
    expect(create).toHaveBeenCalledWith({ kind: 'emotion', label: 'Tired' });
  });

  it('reuses an existing tag instead of creating a duplicate', async () => {
    create.mockClear();
    const onChange = vi.fn();
    renderWithProviders(
      <TagPicker kind="emotion" label="emotion" selected={[]} onChange={onChange} />,
    );
    const input = screen.getByLabelText('Add emotion');
    fireEvent.change(input, { target: { value: 'fomo' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await vi.waitFor(() => expect(onChange).toHaveBeenCalledWith(['fomo']));
    expect(create).not.toHaveBeenCalled();
  });
});
