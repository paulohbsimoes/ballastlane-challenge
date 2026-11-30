import styles from './ManualAddTab.module.css';
import { useState, type FormEvent } from 'react';
import { Alert } from '../../../../components/ui/Alert/Alert';
import { Button } from '../../../../components/ui/Button/Button';
import { Input } from '../../../../components/ui/Input/Input';
import { ApiError } from '../../../../lib/http/apiError';
import {
  MAX_MOVIE_TITLE_LENGTH,
  normalizeMovieDirector,
  normalizeMovieTitle,
  parseMovieYear,
  validateMovieDirector,
  validateMovieTitle,
  validateMovieYear,
} from '../../model/validation';

export interface ManualMovieDraft {
  title: string;
  year: string;
  director: string;
}

export interface ManualAddPayload {
  title: string;
  year: number | null;
  director: string | null;
}

interface ManualAddTabProps {
  draft: ManualMovieDraft;
  onDraftChange: (draft: ManualMovieDraft) => void;
  onAdd: (payload: ManualAddPayload) => Promise<void>;
}

export function ManualAddTab({ draft, onDraftChange, onAdd }: ManualAddTabProps) {
  const [titleError, setTitleError] = useState<string | undefined>();
  const [yearError, setYearError] = useState<string | undefined>();
  const [directorError, setDirectorError] = useState<string | undefined>();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const trimmedLength = normalizeMovieTitle(draft.title).length;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);

    const nextTitleError = validateMovieTitle(draft.title);
    const nextYearError = validateMovieYear(draft.year);
    const nextDirectorError = validateMovieDirector(draft.director);
    setTitleError(nextTitleError);
    setYearError(nextYearError);
    setDirectorError(nextDirectorError);
    if (nextTitleError || nextYearError || nextDirectorError) {
      return;
    }

    setIsSubmitting(true);
    try {
      await onAdd({
        title: draft.title,
        year: parseMovieYear(draft.year),
        director: normalizeMovieDirector(draft.director),
      });
      onDraftChange({ title: '', year: '', director: '' });
      setTitleError(undefined);
      setYearError(undefined);
      setDirectorError(undefined);
    } catch (error) {
      if (error instanceof ApiError) {
        const apiTitleError = error.firstFieldError('title');
        const apiYearError = error.firstFieldError('year');
        const apiDirectorError = error.firstFieldError('director');
        if (apiTitleError || apiYearError || apiDirectorError) {
          setTitleError(apiTitleError);
          setYearError(apiYearError);
          setDirectorError(apiDirectorError);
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
          value={draft.title}
          error={titleError}
          helperText={
            trimmedLength > 160
              ? `${trimmedLength}/${MAX_MOVIE_TITLE_LENGTH} characters`
              : 'Starts as Planned. Up to 200 characters.'
          }
          onChange={(event) => {
            onDraftChange({ ...draft, title: event.target.value });
            if (titleError) {
              setTitleError(undefined);
            }
          }}
        />

        <div className={styles.metaFields}>
          <Input
            label="Year (optional)"
            type="text"
            inputMode="numeric"
            name="year"
            placeholder="e.g. 2016"
            value={draft.year}
            error={yearError}
            onChange={(event) => {
              onDraftChange({ ...draft, year: event.target.value });
              if (yearError) {
                setYearError(undefined);
              }
            }}
          />

          <Input
            label="Director (optional)"
            type="text"
            name="director"
            placeholder="e.g. Denis Villeneuve"
            value={draft.director}
            error={directorError}
            onChange={(event) => {
              onDraftChange({ ...draft, director: event.target.value });
              if (directorError) {
                setDirectorError(undefined);
              }
            }}
          />
        </div>

        <Button type="submit" isLoading={isSubmitting} className={styles.submitButton}>
          {isSubmitting ? 'Adding...' : 'Add to watchlist'}
        </Button>
      </form>
    </div>
  );
}
