import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { InfoTip } from './InfoTip';

describe('InfoTip', () => {
  it('shows its text on focus and hides it on blur or Escape', () => {
    render(<InfoTip label="Win rate" text="Wins as a share of closed trades." />);
    const button = screen.getByRole('button', { name: 'About Win rate' });
    expect(screen.queryByRole('tooltip')).toBeNull();

    fireEvent.focus(button);
    expect(screen.getByRole('tooltip')).toHaveTextContent('Wins as a share of closed trades.');
    expect(button).toHaveAttribute('aria-describedby', screen.getByRole('tooltip').id);

    fireEvent.keyDown(button, { key: 'Escape' });
    expect(screen.queryByRole('tooltip')).toBeNull();

    fireEvent.focus(button);
    fireEvent.blur(button);
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('shows on hover', () => {
    render(<InfoTip label="Lots" text="Total lot size." />);
    fireEvent.mouseEnter(screen.getByRole('button', { name: 'About Lots' }).parentElement!);
    expect(screen.getByRole('tooltip')).toHaveTextContent('Total lot size.');
  });
});
