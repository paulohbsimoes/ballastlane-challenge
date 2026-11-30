import styles from './AddMoviePanel.module.css';
import { useCallback, useId } from 'react';
import type { MovieSearchItem } from '../../model/types';
import type { MovieSearchState } from '../../hooks/useMovieSearch';
import { ManualAddTab, type ManualAddPayload, type ManualMovieDraft } from '../ManualAddTab/ManualAddTab';
import { MovieSearchTab } from '../MovieSearchTab/MovieSearchTab';

export type AddMode = 'search' | 'manual';

export interface AddMovieSharedProps {
  movieSearch: MovieSearchState;
  activeTab: AddMode;
  onActiveTabChange: (tab: AddMode) => void;
  manualDraft: ManualMovieDraft;
  onManualDraftChange: (draft: ManualMovieDraft) => void;
  addingImdbIds: Set<string>;
  searchAddError: string | null;
  onClearSearchAddError: () => void;
  trackedImdbIds: Set<string>;
  onAddSearchResult: (item: MovieSearchItem) => Promise<void>;
  onAddManual: (payload: ManualAddPayload) => Promise<void>;
}

interface AddMoviePanelProps extends AddMovieSharedProps {
  embedded?: boolean;
}

export function AddMoviePanel({
  movieSearch,
  activeTab,
  onActiveTabChange,
  manualDraft,
  onManualDraftChange,
  addingImdbIds,
  searchAddError,
  onClearSearchAddError,
  trackedImdbIds,
  onAddSearchResult,
  onAddManual,
  embedded = false,
}: AddMoviePanelProps) {
  const id = useId();

  const handleSwitchToManual = useCallback(
    (prefillTitle: string) => {
      onManualDraftChange({ title: prefillTitle, year: '', director: '', posterUrl: '' });
      onActiveTabChange('manual');
    },
    [onManualDraftChange, onActiveTabChange],
  );

  const content = (
    <>
      <div
        role="tablist"
        aria-label="Add movie method"
        className={`${styles.tabs} ${embedded ? '' : styles.content}`}
        onKeyDown={(event) => {
          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
          event.preventDefault();
          const next = event.key === 'Home' ? 'search'
            : event.key === 'End' ? 'manual'
            : activeTab === 'search' ? 'manual' : 'search';
          onActiveTabChange(next);
          event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next === 'search' ? 0 : 1]?.focus();
        }}
      >
        <button
          type="button"
          role="tab"
          id={`${id}-search-tab`}
          aria-controls={`${id}-search-panel`}
          tabIndex={activeTab === 'search' ? 0 : -1}
          aria-selected={activeTab === 'search'}
          onClick={() => onActiveTabChange('search')}
          className={`${styles.tab} ${
            activeTab === 'search'
              ? styles.activeTab
              : styles.inactiveTab
          }`}
        >
          Search Catalog
        </button>
        <button
          type="button"
          role="tab"
          id={`${id}-manual-tab`}
          aria-controls={`${id}-manual-panel`}
          tabIndex={activeTab === 'manual' ? 0 : -1}
          aria-selected={activeTab === 'manual'}
          onClick={() => onActiveTabChange('manual')}
          className={`${styles.tab} ${
            activeTab === 'manual'
              ? styles.activeTab
              : styles.inactiveTab
          }`}
        >
          Add Manually
        </button>
      </div>

      <div
        role="tabpanel"
        id={`${id}-search-panel`}
        aria-labelledby={`${id}-search-tab`}
        hidden={activeTab !== 'search'}
        className={styles.content}
      >
        {activeTab === 'search' && (
          <MovieSearchTab
            movieSearch={movieSearch}
            trackedImdbIds={trackedImdbIds}
            addingImdbIds={addingImdbIds}
            addError={searchAddError}
            onClearAddError={onClearSearchAddError}
            onAddResult={onAddSearchResult}
            onSwitchToManual={handleSwitchToManual}
          />
        )}
      </div>
      <div
        role="tabpanel"
        id={`${id}-manual-panel`}
        aria-labelledby={`${id}-manual-tab`}
        hidden={activeTab !== 'manual'}
        className={styles.content}
      >
        {activeTab === 'manual' && (
          <ManualAddTab
            draft={manualDraft}
            onDraftChange={onManualDraftChange}
            onAdd={onAddManual}
            onLookupCover={movieSearch.lookupCover}
          />
        )}
      </div>
    </>
  );

  if (embedded) {
    return <div>{content}</div>;
  }

  return (
    <section
      aria-label="Add movies"
      className={styles.panel}
    >
      <header className={styles.header}>
        <h2 className={styles.title}>Add movies</h2>
      </header>
      {content}
    </section>
  );
}
