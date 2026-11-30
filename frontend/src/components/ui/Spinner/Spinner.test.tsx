import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Spinner } from './Spinner';

describe('Spinner', () => {
  it('renders accessible status role with default and custom labels', () => {
    const { rerender } = render(<Spinner />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading');

    rerender(<Spinner size="lg" label="Checking session" />);
    expect(screen.getByRole('status')).toHaveTextContent('Checking session');
  });

  it('omits status role and label text when label is empty', () => {
    render(<Spinner size="sm" label="" />);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
