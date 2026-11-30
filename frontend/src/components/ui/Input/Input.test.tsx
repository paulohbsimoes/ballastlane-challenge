import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Input } from './Input';

describe('Input semantics', () => {
  it('preserves the control type, label, form name and required state', () => {
    render(<Input label="Catalog" type="search" name="title" required hideLabel />);
    const input = screen.getByRole('searchbox', { name: 'Catalog' });
    expect(input).toHaveAttribute('name', 'title');
    expect(input).toBeRequired();
  });

  it('combines external descriptions with helper and error messages', () => {
    render(<>
      <p id="instructions">Use your account email.</p>
      <Input label="Email" type="email" aria-describedby="instructions" aria-invalid={false}
        helperText="We never share it." error="Enter a valid email." />
    </>);
    const input = screen.getByRole('textbox', { name: 'Email' });
    expect(input).toHaveAccessibleDescription('Use your account email. Enter a valid email. We never share it.');
    expect(input).toBeInvalid();
  });
});
