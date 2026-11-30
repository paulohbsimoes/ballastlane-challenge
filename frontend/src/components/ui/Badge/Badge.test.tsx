import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Badge } from './Badge';

describe('Badge', () => {
  it('renders children with default and explicit variants', () => {
    const { rerender } = render(<Badge>Manual</Badge>);
    expect(screen.getByText('Manual')).toBeInTheDocument();

    rerender(
      <Badge variant="imdb" className="extra-class">
        tt0133093
      </Badge>,
    );
    const badge = screen.getByText('tt0133093');
    expect(badge).toHaveClass('extra-class');
  });
});
