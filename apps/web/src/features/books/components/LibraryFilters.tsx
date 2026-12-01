import React from 'react';
import { Compass, X } from 'lucide-react';
import { BookFormat, BookQueryDto, BookStatus } from '@bookflow/shared-types';

interface LibraryFiltersProps {
  filters: BookQueryDto;
  onFilterChange: (updated: Partial<BookQueryDto>) => void;
  onUploadClick: () => void;
  onExploreClick?: () => void;
}

type SortOptionValue = 'createdAt:desc' | 'lastOpenedAt:desc' | 'title:asc' | 'author:asc';

export const LibraryFilters: React.FC<LibraryFiltersProps> = ({
  filters,
  onFilterChange,
  onUploadClick,
  onExploreClick,
}) => {
  const currentSort: SortOptionValue = `${filters.sortBy || 'createdAt'}:${
    filters.sortOrder || 'desc'
  }` as SortOptionValue;

  const handleSortChange = (val: SortOptionValue) => {
    const [sortBy, sortOrder] = val.split(':') as [
      BookQueryDto['sortBy'],
      BookQueryDto['sortOrder'],
    ];
    onFilterChange({ sortBy, sortOrder, page: 1 });
  };

  return (
    <div className="flex flex-col gap-4 mb-6 lg:flex-row lg:items-center lg:justify-between">
      {/* Search Input */}
      <div className="relative flex-1 max-w-md">
        <input
          type="text"
          placeholder="Search your library by title or author..."
          value={filters.search || ''}
          onChange={(e) => onFilterChange({ search: e.target.value, page: 1 })}
          className="w-full pl-10 pr-9 py-2 border rounded-lg bg-surface text-text border-border focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent text-sm"
        />
        <svg
          className="w-4 h-4 absolute left-3 top-3 text-text-muted pointer-events-none"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
          />
        </svg>
        {filters.search && (
          <button
            type="button"
            onClick={() => onFilterChange({ search: '', page: 1 })}
            aria-label="Clear search"
            title="Clear search"
            className="absolute right-2.5 top-2.5 p-0.5 rounded text-text-muted hover:text-text transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        {/* Format Filter Tabs */}
        <div className="flex border rounded-lg p-1 bg-surface border-border text-xs font-medium">
          <button
            type="button"
            onClick={() => onFilterChange({ format: undefined, page: 1 })}
            className={`px-3 py-1 rounded-md transition-colors ${
              !filters.format
                ? 'bg-primary text-primary-contrast shadow-sm'
                : 'text-text-muted hover:text-text'
            }`}
          >
            All Formats
          </button>
          <button
            type="button"
            onClick={() => onFilterChange({ format: BookFormat.EPUB, page: 1 })}
            className={`px-3 py-1 rounded-md transition-colors ${
              filters.format === BookFormat.EPUB
                ? 'bg-primary text-primary-contrast shadow-sm'
                : 'text-text-muted hover:text-text'
            }`}
          >
            EPUB
          </button>
          <button
            type="button"
            onClick={() => onFilterChange({ format: BookFormat.PDF, page: 1 })}
            className={`px-3 py-1 rounded-md transition-colors ${
              filters.format === BookFormat.PDF
                ? 'bg-primary text-primary-contrast shadow-sm'
                : 'text-text-muted hover:text-text'
            }`}
          >
            PDF
          </button>
        </div>

        {/* Status Filter */}
        <select
          aria-label="Filter by reading status"
          value={filters.status || ''}
          onChange={(e) =>
            onFilterChange({
              status: e.target.value ? (e.target.value as BookStatus) : undefined,
              page: 1,
            })
          }
          className="px-3 py-2 border rounded-lg bg-surface text-text border-border text-xs focus:outline-none focus:ring-2 focus:ring-primary"
        >
          <option value="">All Statuses</option>
          <option value={BookStatus.UNREAD}>Unread</option>
          <option value={BookStatus.READING}>Reading</option>
          <option value={BookStatus.COMPLETED}>Completed</option>
        </select>

        {/* Sort Order */}
        <select
          aria-label="Sort books"
          value={currentSort}
          onChange={(e) => handleSortChange(e.target.value as SortOptionValue)}
          className="px-3 py-2 border rounded-lg bg-surface text-text border-border text-xs focus:outline-none focus:ring-2 focus:ring-primary"
        >
          <option value="createdAt:desc">Newest Added</option>
          <option value="lastOpenedAt:desc">Recently Read</option>
          <option value="title:asc">Title (A–Z)</option>
          <option value="author:asc">Author (A–Z)</option>
        </select>

        {/* Explore Public Catalog Button */}
        {onExploreClick && (
          <button
            type="button"
            onClick={onExploreClick}
            className="flex items-center gap-1.5 px-3.5 py-2 border border-border bg-surface text-text hover:bg-surface-muted rounded-lg text-sm font-medium shadow-xs transition-colors"
          >
            <Compass className="w-4 h-4 text-primary" />
            <span>Explore Catalog</span>
          </button>
        )}

        {/* Upload Button */}
        <button
          type="button"
          onClick={onUploadClick}
          className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-contrast rounded-lg text-sm font-medium hover:bg-primary-hover shadow-sm transition-all focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          Upload Book
        </button>
      </div>
    </div>
  );
};
