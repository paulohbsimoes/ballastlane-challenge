import styles from './Input.module.css';
import { useId, type InputHTMLAttributes } from 'react';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  type: NonNullable<InputHTMLAttributes<HTMLInputElement>['type']>;
  label: string;
  error?: string;
  helperText?: string;
  hideLabel?: boolean;
}

export function Input({
  label,
  error,
  helperText,
  hideLabel = false,
  id,
  className = '',
  'aria-describedby': externalDescription,
  'aria-invalid': externalInvalid,
  ...props
}: InputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = error ? `${inputId}-error` : undefined;
  const helperId = helperText ? `${inputId}-helper` : undefined;
  const describedBy = [externalDescription, errorId, helperId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={styles.field}>
      <label
        htmlFor={inputId}
        className={hideLabel ? styles.hiddenLabel : styles.label}
      >
        {label}
      </label>
      <input
        id={inputId}
        aria-invalid={error ? 'true' : externalInvalid}
        aria-describedby={describedBy}
        className={`${styles.input} ${
          error
            ? styles.invalid
            : styles.valid
        } ${className}`}
        {...props}
      />
      {error ? (
        <p id={errorId} role="alert" className={styles.error}>
          {error}
        </p>
      ) : null}
      {helperText ? (
        <p id={helperId} className={styles.helper}>
          {helperText}
        </p>
      ) : null}
    </div>
  );
}
