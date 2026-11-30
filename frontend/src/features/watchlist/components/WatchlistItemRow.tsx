import { useId, useState, type FormEvent } from 'react';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import type { UpdateWatchlistEntryRequest, WatchlistEntry, WatchlistStatus } from '../model/types';
import { validateMovieTitle } from '../model/validation';

interface WatchlistItemRowProps {
  entry: WatchlistEntry;
  isBusy: boolean;
  isEditing: boolean;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onToggleStatus: (entry: WatchlistEntry) => Promise<void>;
  onSaveEdit: (id: string, request: UpdateWatchlistEntryRequest) => Promise<void>;
  onRequestDelete: (entry: WatchlistEntry) => void;
}

interface WatchlistEditFormProps {
  entry: WatchlistEntry;
  isBusy: boolean;
  onCancelEdit: () => void;
  onSaveEdit: (id: string, request: UpdateWatchlistEntryRequest) => Promise<void>;
}

function WatchlistEditForm({ entry, isBusy, onCancelEdit, onSaveEdit }: WatchlistEditFormProps) {
  const statusSelectId = useId();
  const [editTitle, setEditTitle] = useState(entry.title);
  const [editStatus, setEditStatus] = useState<WatchlistStatus>(entry.status);
  const [titleError, setTitleError] = useState<string | undefined>();

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validationError = validateMovieTitle(editTitle);
    setTitleError(validationError);
    if (validationError) {
      return;
    }

    try {
      await onSaveEdit(entry.id, { title: editTitle, status: editStatus });
      onCancelEdit();
    } catch {
      // Error feedback is displayed by useWatchlist; keep editor open so user can adjust.
    }
  }

  return (
    <div
      className="w-full"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !isBusy) {
          onCancelEdit();
        }
      }}
    >
      <form onSubmit={(event) => void handleSave(event)} noValidate className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <Input
              label="Title"
              value={editTitle}
              error={titleError}
              disabled={isBusy}
              onChange={(event) => {
                setEditTitle(event.target.value);
                if (titleError) {
                  setTitleError(undefined);
                }
              }}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor={statusSelectId} className="block text-sm font-medium text-slate-700">
              Status
            </label>
            <select
              id={statusSelectId}
              value={editStatus}
              disabled={isBusy}
              onChange={(event) => setEditStatus(event.target.value as WatchlistStatus)}
              className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-2xs focus:border-indigo-500 focus:outline-2 focus:outline-indigo-500/25 disabled:bg-slate-100"
            >
              <option value="planned">Planned</option>
              <option value="watched">Watched</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-slate-500">
            {entry.imdbId ? `IMDb ID: ${entry.imdbId} (immutable)` : 'Manual entry'}
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="secondary" disabled={isBusy} onClick={onCancelEdit}>
              Cancel
            </Button>
            <Button size="sm" type="submit" isLoading={isBusy}>
              {isBusy ? 'Saving...' : 'Save'}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}

export function WatchlistItemRow({
  entry,
  isBusy,
  isEditing,
  onStartEdit,
  onCancelEdit,
  onToggleStatus,
  onSaveEdit,
  onRequestDelete,
}: WatchlistItemRowProps) {
  if (isEditing) {
    return (
      <li className="bg-indigo-50/40 p-4">
        <WatchlistEditForm
          entry={entry}
          isBusy={isBusy}
          onCancelEdit={onCancelEdit}
          onSaveEdit={onSaveEdit}
        />
      </li>
    );
  }

  const nextStatus: WatchlistStatus = entry.status === 'planned' ? 'watched' : 'planned';

  return (
    <li className="flex items-start justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-slate-50 sm:items-center">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <button
          type="button"
          disabled={isBusy}
          aria-label={`Mark ${entry.title} as ${nextStatus}`}
          title={`Click to mark as ${nextStatus}`}
          onClick={() => void onToggleStatus(entry)}
          className={`mt-0.5 inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-60 ${
            entry.status === 'watched'
              ? 'bg-emerald-50 text-emerald-700 ring-emerald-200 hover:bg-emerald-100'
              : 'bg-indigo-50 text-indigo-700 ring-indigo-200 hover:bg-indigo-100'
          }`}
        >
          <span
            aria-hidden="true"
            className={`h-2 w-2 rounded-full ${
              entry.status === 'watched' ? 'bg-emerald-500' : 'bg-indigo-500'
            }`}
          />
          {entry.status === 'watched' ? 'Watched' : 'Planned'}
        </button>

        <div className="min-w-0 flex-1">
          <p
            className={`break-words text-sm font-medium ${
              entry.status === 'watched' ? 'text-slate-600' : 'text-slate-900'
            }`}
          >
            {entry.title}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            {entry.imdbId ? (
              <a
                href={`https://www.imdb.com/title/${entry.imdbId}/`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center hover:opacity-80"
              >
                <Badge variant="imdb">IMDb {entry.imdbId}</Badge>
              </a>
            ) : (
              <Badge variant="neutral">Manual</Badge>
            )}
          </div>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          disabled={isBusy}
          aria-label={`Edit ${entry.title}`}
          title="Edit movie"
          onClick={onStartEdit}
          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-2xs transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            className="h-4 w-4"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M14.85 3.15a2.12 2.12 0 0 1 3 3L7.25 16.75l-4 1 1-4L14.85 3.15Z"
            />
          </svg>
        </button>
        <button
          type="button"
          disabled={isBusy}
          aria-label={`Remove ${entry.title}`}
          title="Remove movie"
          onClick={() => onRequestDelete(entry)}
          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 shadow-2xs transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            className="h-4 w-4"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M3.75 5.5h12.5M8 5.5V4a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v1.5m-6.75 0 .7 10.1a1.5 1.5 0 0 0 1.5 1.4h5.1a1.5 1.5 0 0 0 1.5-1.4l.7-10.1M8.25 9v4.75M11.75 9v4.75"
            />
          </svg>
        </button>
      </div>
    </li>
  );
}
