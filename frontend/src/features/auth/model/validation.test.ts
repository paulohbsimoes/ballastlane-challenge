import { describe, expect, it } from 'vitest';
import { validateEmail, validateLoginForm, validatePassword, validateRegisterForm } from './validation';

describe('auth validation', () => {
  it('trims and validates email addresses up to 254 characters', () => {
    expect(validateEmail('  person@example.com  ')).toBeUndefined();
    expect(validateEmail('')).toBeDefined();
    expect(validateEmail('   ')).toBeDefined();
    expect(validateEmail('not-an-email')).toBeDefined();
    expect(validateEmail(`${'a'.repeat(245)}@example.com`)).toBeDefined();
  });

  it('validates password length 12-128 WITHOUT trimming whitespace', () => {
    expect(validatePassword('12345678901')).toBeDefined();
    expect(validatePassword(' 1234567890 ')).toBeUndefined(); // 12 chars including surrounding spaces
    expect(validatePassword('a'.repeat(128))).toBeUndefined();
    expect(validatePassword('a'.repeat(129))).toBeDefined();
  });

  it('validates register form including exact confirmPassword match', () => {
    const errors = validateRegisterForm({
      email: 'person@example.com',
      password: ' my passphrase ',
      confirmPassword: 'my passphrase',
    });
    expect(errors.email).toBeUndefined();
    expect(errors.password).toBeUndefined();
    expect(errors.confirmPassword).toBeDefined();

    const valid = validateRegisterForm({
      email: ' person@example.com ',
      password: ' my passphrase ',
      confirmPassword: ' my passphrase ',
    });
    expect(Object.keys(valid)).toHaveLength(0);

    const invalidAll = validateRegisterForm({
      email: 'bad-email',
      password: 'short',
      confirmPassword: 'mismatch',
    });
    expect(invalidAll).toMatchObject({
      email: expect.any(String),
      password: expect.any(String),
      confirmPassword: expect.any(String),
    });
  });

  it('validates login form without trimming password', () => {
    expect(validateLoginForm({ email: 'person@example.com', password: '            ' })).toEqual({});
    expect(validateLoginForm({ email: 'bad', password: '' })).toMatchObject({
      email: expect.any(String),
      password: expect.any(String),
    });
  });
});
