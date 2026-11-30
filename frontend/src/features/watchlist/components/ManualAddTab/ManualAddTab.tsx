import styles from './ManualAddTab.module.css';
import { useState, type FormEvent } from 'react';
import { Alert } from '../../../../components/ui/Alert/Alert';
import { Button } from '../../../../components/ui/Button/Button';
import { Input } from '../../../../components/ui/Input/Input';
import { ApiError } from '../../../../lib/http/apiError';
import { MAX_MOVIE_TITLE_LENGTH, normalizeMovieTitle, validateMovieTitle } from '../../model/validation';

interface ManualAddTabProps {
  title: string;
  onTitleChange: (title: string) => void;
  onAdd: (title: string) => Promise<void>;
}

export function ManualAddTab({ title, onTitleChange, onAdd }: ManualAddTabProps) {
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const trimmedLength = normalizeMovieTitle(title).length;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);

    const validationError = validateMovieTitle(title);
    setFieldError(validationError);
    if (validationError) {
      return;
    }

    setIsSubmitting(true);
    try {
      await onAdd(title);
      onTitleChange('');
      setFieldError(undefined);
    } catch (error) {
      if (error instanceof ApiError) {
        const titleFieldError = error.firstFieldError('title');
        if (titleFieldError) {
          setFieldError(titleFieldError);
        } else if (error.status !== 401) {
          setSubmitError(error.message);
        }
      } else {
        setSubmitError('Unable to add movie right now. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className={styles.fields}>
      <p className={styles.description}>
        Add any movie directly by title.
      </p>

      {submitError ? <Alert variant="error">{submitError}</Alert> : null}

      <form aria-label="Add movie manually" onSubmit={(event) => void handleSubmit(event)} noValidate className={styles.fields}>
        <Input
          label="Movie title"
          type="text"
          name="title"
          required
          placeholder="e.g. Arrival"
          value={title}
          error={fieldError}
          helperText={
            trimmedLength > 160
              ? `${trimmedLength}/${MAX_MOVIE_TITLE_LENGTH} characters`
              : 'Starts as Planned. Up to 200 characters.'
          }
          onChange={(event) => {
            onTitleChange(event.target.value);
            if (fieldError) {
              setFieldError(undefined);
            }
          }}
        />

        <Button type="submit" isLoading={isSubmitting} className={styles.submitButton}>
          {isSubmitting ? 'Adding...' : 'Add to watchlist'}
        </Button>
      </form>
    </div>
  );
}
