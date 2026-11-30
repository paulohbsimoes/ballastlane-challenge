import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { MoviePoster } from './MoviePoster';

describe('MoviePoster', () => {
  it('renders a non-interactive placeholder when posterUrl is null', () => {
    render(<MoviePoster posterUrl={null} title="Arrival" />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens a lightbox dialog on click and closes via button, backdrop, and Escape without propagating Escape', async () => {
    const user = userEvent.setup();
    const parentEscapeSpy = vi.fn();
    const onWindowKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        parentEscapeSpy();
      }
    };
    window.addEventListener('keydown', onWindowKeyDown);

    try {
      render(
        <MoviePoster
          posterUrl="https://example.com/inception.jpg"
          title="Inception"
          subtitle="2010 · Directed by Christopher Nolan"
        />,
      );

      const trigger = screen.getByRole('button', { name: /view poster for inception/i });
      await user.click(trigger);

      const dialog = screen.getByRole('dialog', { name: /inception/i });
      expect(dialog).toHaveAttribute('aria-modal', 'true');
      expect(dialog.querySelector('img')).toHaveAttribute('src', 'https://example.com/inception.jpg');
      expect(screen.getByText('2010 · Directed by Christopher Nolan')).toBeInTheDocument();

      // Escape closes ONLY the lightbox and does not bubble to parent window keydown handlers
      await user.keyboard('{Escape}');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(parentEscapeSpy).not.toHaveBeenCalled();
      expect(trigger).toHaveFocus();

      // Reopen and close via Close button
      await user.click(trigger);
      await user.click(screen.getByRole('button', { name: /close poster preview/i }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

      // Reopen and close via backdrop click
      await user.click(trigger);
      const backdrop = screen.getByRole('dialog').parentElement!;
      await user.click(backdrop);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    } finally {
      window.removeEventListener('keydown', onWindowKeyDown);
    }
  });

  it('falls back to placeholder when image fails to load', () => {
    render(<MoviePoster posterUrl="https://example.com/broken.jpg" title="Broken" />);
    const img = screen.getByRole('button', { name: /view poster for broken/i }).querySelector('img')!;
    fireEvent.error(img);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('uses fallback label when title is omitted and closes lightbox if full image errors', async () => {
    const user = userEvent.setup();
    render(<MoviePoster posterUrl="https://example.com/poster.jpg" />);

    const trigger = screen.getByRole('button', { name: /view movie poster/i });
    await user.click(trigger);

    const dialog = screen.getByRole('dialog', { name: 'Movie poster' });
    const lightboxImg = dialog.querySelector('img')!;
    fireEvent.error(lightboxImg);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /view movie poster/i })).not.toBeInTheDocument();
  });
});
