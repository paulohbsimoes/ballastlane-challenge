import { useCallback, useState } from 'react';
import type { MovieSearchItem } from '../model/types';
import { ManualAddTab } from './ManualAddTab';
import { MovieSearchTab } from './MovieSearchTab';

type AddMode = 'search' | 'manual';

interface AddMoviePanelProps {
  trackedImdbIds: Set<string>;
  onAddSearchResult: (item: MovieSearchItem) => Promise<void>;
  onAddManual: (title: string) => Promise<void>;
  embedded?: boolean;
}

export function AddMoviePanel({
  trackedImdbIds,
  onAddSearchResult,
  onAddManual,
  embedded = false,
}: AddMoviePanelProps) {
  const [activeTab, setActiveTab] = useState<AddMode>('search');
  const [manualPrefill, setManualPrefill] = useState({ title: '', version: 0 });

  const handleSwitchToManual = useCallback((prefillTitle: string) => {
    setManualPrefill((prev) => ({ title: prefillTitle, version: prev.version + 1 }));
    setActiveTab('manual');
  }, []);

  const content = (
    <>
      <div
        role="tablist"
        aria-label="Add movie method"
        className={`${embedded ? '' : 'mt-4 '}grid grid-cols-2 rounded-lg bg-slate-100 p-1`}
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'search'}
          onClick={() => setActiveTab('search')}
          className={`cursor-pointer rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
            activeTab === 'search'
              ? 'bg-white text-slate-900 shadow-2xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Search Catalog
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'manual'}
          onClick={() => setActiveTab('manual')}
          className={`cursor-pointer rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
            activeTab === 'manual'
              ? 'bg-white text-slate-900 shadow-2xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Add Manually
        </button>
      </div>

      <div className="mt-4">
        {activeTab === 'search' ? (
          <MovieSearchTab
            trackedImdbIds={trackedImdbIds}
            onAddResult={onAddSearchResult}
            onSwitchToManual={handleSwitchToManual}
          />
        ) : (
          <ManualAddTab
            key={manualPrefill.version}
            initialTitle={manualPrefill.title}
            onAdd={onAddManual}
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
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:sticky lg:top-6"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-slate-900">Add movies</h2>
      </div>
      {content}
    </section>
  );
}
