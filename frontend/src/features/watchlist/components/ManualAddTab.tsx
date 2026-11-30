import { useState, type FormEvent } from 'react';
import { Alert } from '../../../components/ui/Alert';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { ApiError } from '../../../lib/http/apiError';
import { MAX_MOVIE_TITLE_LENGTH, normalizeMovieTitle, validateMovieTitle } from '../model/validation';

interface ManualAddTabProps {
  initialTitle?: string;
  onAdd: (title: string) => Promise<void>;
}

export function ManualAddTab({ initialTitle = '', onAdd }: ManualAddTabProps) {
  const [title, setTitle] = useState(initialTitle);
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
      setTitle('');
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
    <div className="space-y-4">
      <p className="text-xs text-slate-500">
        Add any movie directly by title. Works even when OMDb catalog search is offline.
      </p>

      {submitError ? <Alert variant="error">{submitError}</Alert> : null}

      <form onSubmit={(event) => void handleSubmit(event)} noValidate className="space-y-4">
        <Input
          label="Movie title"
          placeholder="e.g. Arrival"
          value={title}
          error={fieldError}
          helperText={
            trimmedLength > 160
              ? `${trimmedLength}/${MAX_MOVIE_TITLE_LENGTH} characters`
              : 'Starts as Planned. Up to 200 characters.'
          }
          onChange={(event) => {
            setTitle(event.target.value);
            if (fieldError) {
              setFieldError(undefined);
            }
          }}
        />

        <Button type="submit" isLoading={isSubmitting} className="w-full">
          {isSubmitting ? 'Adding...' : 'Add to watchlist'}
        </Button>
      </form>
    </div>
  );
}
