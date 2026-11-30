import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Alert } from './Alert';

describe('Alert', () => {
  it('renders polite status role by default with optional title and action', () => {
    render(
      <Alert title="Heads up" action={<button type="button">Dismiss</button>}>
        Informational message
      </Alert>,
    );

    const status = screen.getByRole('status');
    expect(status).toHaveAttribute('aria-live', 'polite');
    expect(screen.getByText('Heads up')).toBeInTheDocument();
    expect(screen.getByText('Informational message')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Dismiss' })).toBeInTheDocument();
  });

  it('uses assertive alert role for error variant', () => {
    render(<Alert variant="error">Something went wrong</Alert>);

    const alert = screen.getByRole('alert');
    expect(alert).toHaveAttribute('aria-live', 'assertive');
    expect(alert).toHaveTextContent('Something went wrong');
  });
});
