import styles from './ManualAddTab.module.css';
import { useState, type FormEvent } from 'react';
import { Alert } from '../../../../components/ui/Alert/Alert';
import { Button } from '../../../../components/ui/Button/Button';
import { Input } from '../../../../components/ui/Input/Input';
import { ApiError } from '../../../../lib/http/apiError';
import type { MovieCoverResponse } from '../../model/types';
import {
  MAX_MOVIE_TITLE_LENGTH,
  normalizeMovieDirector,
  normalizeMoviePosterUrl,
  normalizeMovieTitle,
  parseMovieYear,
  validateMovieDirector,
  validateMoviePosterUrl,
  validateMovieTitle,
  validateMovieYear,
} from '../../model/validation';
import { MoviePoster } from '../MoviePoster/MoviePoster';

export interface ManualMovieDraft {
  title: string;
  year: string;
  director: string;
  posterUrl: string;
}

export interface ManualAddPayload {
  title: string;
  year: number | null;
  director: string | null;
  posterUrl: string | null;
}

interface ManualAddTabProps {
  draft: ManualMovieDraft;
  onDraftChange: (draft: ManualMovieDraft) => void;
  onAdd: (payload: ManualAddPayload) => Promise<void>;
  onLookupCover: (title: string, year?: number | null) => Promise<MovieCoverResponse>;
}

export function ManualAddTab({ draft, onDraftChange, onAdd, onLookupCover }: ManualAddTabProps) {
  const [titleError, setTitleError] = useState<string | undefined>();
  const [yearError, setYearError] = useState<string | undefined>();
  const [directorError, setDirectorError] = useState<string | undefined>();
  const [posterUrlError, setPosterUrlError] = useState<string | undefined>();
  const [lookupNotice, setLookupNotice] = useState<string | null>(null);
  const [isLookingUpCover, setIsLookingUpCover] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const trimmedLength = normalizeMovieTitle(draft.title).length;
  const previewPosterUrl = !validateMoviePosterUrl(draft.posterUrl)
    ? normalizeMoviePosterUrl(draft.posterUrl)
    : null;

  async function handleLookupCover() {
    setLookupNotice(null);
    const nextTitleError = validateMovieTitle(draft.title);
    const nextYearError = validateMovieYear(draft.year);
    setTitleError(nextTitleError);
    setYearError(nextYearError);
    if (nextTitleError || nextYearError) {
      return;
    }

    setIsLookingUpCover(true);
    try {
      const result = await onLookupCover(draft.title, parseMovieYear(draft.year));
      const nextDraft: ManualMovieDraft = {
        ...draft,
        posterUrl: draft.posterUrl.trim().length === 0 && result.posterUrl ? result.posterUrl : draft.posterUrl,
        year: draft.year.trim().length === 0 && result.year !== null ? String(result.year) : draft.year,
        director: draft.director.trim().length === 0 && result.director ? result.director : draft.director,
      };
      onDraftChange(nextDraft);
      if (result.posterUrl || result.year !== null || result.director) {
        if (result.posterUrl) {
          setPosterUrlError(undefined);
        }
      } else {
        setLookupNotice('No matching movie details found. You can still enter them manually.');
      }
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 401)) {
        setLookupNotice('Auto-fill is currently unavailable. You can still enter details manually.');
      }
    } finally {
      setIsLookingUpCover(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);

    const nextTitleError = validateMovieTitle(draft.title);
    const nextYearError = validateMovieYear(draft.year);
    const nextDirectorError = validateMovieDirector(draft.director);
    const nextPosterUrlError = validateMoviePosterUrl(draft.posterUrl);
    setTitleError(nextTitleError);
    setYearError(nextYearError);
    setDirectorError(nextDirectorError);
    setPosterUrlError(nextPosterUrlError);
    if (nextTitleError || nextYearError || nextDirectorError || nextPosterUrlError) {
      return;
    }

    setIsSubmitting(true);
    try {
      await onAdd({
        title: draft.title,
        year: parseMovieYear(draft.year),
        director: normalizeMovieDirector(draft.director),
        posterUrl: normalizeMoviePosterUrl(draft.posterUrl),
      });
      onDraftChange({ title: '', year: '', director: '', posterUrl: '' });
      setTitleError(undefined);
      setYearError(undefined);
      setDirectorError(undefined);
      setPosterUrlError(undefined);
      setLookupNotice(null);
    } catch (error) {
      if (error instanceof ApiError) {
        const apiTitleError = error.firstFieldError('title');
        const apiYearError = error.firstFieldError('year');
        const apiDirectorError = error.firstFieldError('director');
        const apiPosterUrlError = error.firstFieldError('posterUrl');
        if (apiTitleError || apiYearError || apiDirectorError || apiPosterUrlError) {
          setTitleError(apiTitleError);
          setYearError(apiYearError);
          setDirectorError(apiDirectorError);
          setPosterUrlError(apiPosterUrlError);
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
        <div>
          <div className={styles.titleRow}>
            <div className={styles.titleInput}>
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
                  if (lookupNotice) {
                    setLookupNotice(null);
                  }
                }}
              />
            </div>
            <Button
              type="button"
              variant="secondary"
              disabled={trimmedLength === 0 || isLookingUpCover || isSubmitting}
              isLoading={isLookingUpCover}
              onClick={() => void handleLookupCover()}
              className={styles.lookupButton}
            >
              {isLookingUpCover ? 'Filling...' : 'Auto-fill'}
            </Button>
          </div>
          {lookupNotice ? <p className={styles.lookupNotice}>{lookupNotice}</p> : null}
        </div>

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

        <div className={styles.coverRow}>
          <MoviePoster
            posterUrl={previewPosterUrl}
            title={draft.title.trim() || undefined}
            subtitle={[draft.year.trim(), draft.director.trim() ? `Directed by ${draft.director.trim()}` : ''].filter(Boolean).join(' · ') || undefined}
          />
          <div className={styles.coverFields}>
            <Input
              label="Poster URL (optional)"
              type="url"
              name="posterUrl"
              placeholder="https://..."
              value={draft.posterUrl}
              error={posterUrlError}
              onChange={(event) => {
                onDraftChange({ ...draft, posterUrl: event.target.value });
                if (posterUrlError) {
                  setPosterUrlError(undefined);
                }
                if (lookupNotice) {
                  setLookupNotice(null);
                }
              }}
            />
          </div>
        </div>

        <Button type="submit" isLoading={isSubmitting} className={styles.submitButton}>
          {isSubmitting ? 'Adding...' : 'Add to watchlist'}
        </Button>
      </form>
    </div>
  );
}
