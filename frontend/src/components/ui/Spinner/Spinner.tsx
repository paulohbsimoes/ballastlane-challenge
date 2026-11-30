import styles from './Spinner.module.css';

interface SpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  label?: string;
}

export function Spinner({ size = 'md', label = 'Loading' }: SpinnerProps) {
  return (
    <span className={styles.container} role={label ? 'status' : undefined}>
      <span
        aria-hidden="true"
        className={`${styles.spinner} ${styles[size]}`}
      />
      {label ? <span className={styles.label}>{label}</span> : null}
    </span>
  );
}
