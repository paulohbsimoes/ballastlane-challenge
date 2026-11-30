import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from './ConfirmDialog';

describe('ConfirmDialog', () => {
  it('renders nothing when closed', () => {
    render(
      <ConfirmDialog
        open={false}
        title="Remove movie"
        description="Are you sure?"
        confirmLabel="Remove"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('renders accessible dialog and handles confirm, cancel, and Escape', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onCancel = vi.fn();

    render(
      <ConfirmDialog
        open
        title="Remove Inception"
        description="This movie will be removed from your watchlist."
        confirmLabel="Remove"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );

    const dialog = screen.getByRole('dialog', { name: 'Remove Inception' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByText('This movie will be removed from your watchlist.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Remove' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);

    await user.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalledTimes(2);

    const backdrop = dialog.parentElement!;
    await user.click(backdrop);
    expect(onCancel).toHaveBeenCalledTimes(3);
  });

  it('disables buttons and ignores Escape and backdrop clicks while busy', async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();

    render(
      <ConfirmDialog
        open
        isBusy
        title="Remove Inception"
        description="Removing..."
        confirmLabel="Removing..."
        onConfirm={vi.fn()}
        onCancel={onCancel}
      />,
    );

    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Removing...' })).toBeDisabled();

    await user.keyboard('{Escape}');
    const backdrop = screen.getByRole('dialog').parentElement!;
    await user.click(backdrop);
    expect(onCancel).not.toHaveBeenCalled();
  });
});
