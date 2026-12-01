import React from 'react';
import { BookFormat, BookStatus, BookSummaryDto } from '@bookflow/shared-types';
import { BookOpen, Trash2 } from 'lucide-react';
import { booksApi } from '../services/books-api';
import { RealisticBookCover, formatBookTitle } from './RealisticBookCover';

interface BookCardProps {
  book: BookSummaryDto;
  onSelect: (book: BookSummaryDto) => void;
  onRead?: (bookId: string) => void;
  onDelete: (id: string) => void;
}

export const BookCard: React.FC<BookCardProps> = ({ book, onSelect, onRead, onDelete }) => {
  const handlePrimaryOpen = () => {
    if (onRead) {
      onRead(book.id);
    } else {
      onSelect(book);
    }
  };

  const getFormatBadgeClass = (format: BookFormat) => {
    return format === BookFormat.EPUB
      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
      : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300';
  };

  const getStatusBadge = (status: BookStatus) => {
    switch (status) {
      case BookStatus.READING:
        return (
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300 font-medium">
            Reading
          </span>
        );
      case BookStatus.COMPLETED:
        return (
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300 font-medium">
            Finished
          </span>
        );
      default:
        return (
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-paper-200 text-ink-700 dark:bg-paper-800 dark:text-paper-300 font-medium">
            Unread
          </span>
        );
    }
  };

  return (
    <div className="group relative flex flex-col bg-surface border border-border rounded-xl p-3 shadow-xs hover:shadow-md transition-all duration-200">
      {/* 3D Realistic Book Cover — click opens reader directly */}
      <div
        onClick={handlePrimaryOpen}
        className="cursor-pointer mb-3 relative"
        title={onRead ? 'Open in 3D Reader' : 'View details'}
      >
        <RealisticBookCover
          title={book.title}
          author={book.author}
          coverUrl={book.hasCover ? booksApi.getBookCoverUrl(book.id) : null}
          format={book.format}
          isReading={book.status === BookStatus.READING}
        />
        {onRead && (
          <div className="absolute inset-x-2 bottom-2 z-20 opacity-0 group-hover:opacity-100 transition-opacity flex justify-center pointer-events-none">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/75 text-white text-[10px] font-semibold backdrop-blur-xs shadow">
              <BookOpen className="w-3 h-3" />
              {book.status === BookStatus.READING ? 'Continue Reading' : 'Read Now'}
            </span>
          </div>
        )}
      </div>

      {/* Delete Quick Action Top Right */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onDelete(book.id);
        }}
        className="absolute top-4 right-4 z-30 p-1.5 rounded-full bg-black/70 text-white opacity-0 group-hover:opacity-100 hover:bg-red-600 transition-all shadow-sm focus:opacity-100"
        title="Delete book"
        aria-label="Delete book"
      >
        <Trash2 className="w-3.5 h-3.5" />
      </button>

      {/* Book Metadata Footer */}
      <div className="flex flex-col flex-1 justify-between pt-1">
        <div>
          <div className="flex items-center justify-between gap-1 mb-1.5">
            <span
              className={`text-[10px] font-bold px-1.5 py-0.2 rounded ${getFormatBadgeClass(
                book.format,
              )}`}
            >
              {book.format}
            </span>
            {getStatusBadge(book.status)}
          </div>
          <h4
            onClick={handlePrimaryOpen}
            className="text-xs font-bold text-text line-clamp-2 cursor-pointer hover:text-primary transition-colors"
          >
            {formatBookTitle(book.title) || book.title}
          </h4>
          <p className="text-[11px] text-text-muted line-clamp-1 mt-0.5">
            {book.author || 'Unknown Author'}
          </p>
        </div>

        <div className="flex items-center justify-between gap-2 mt-2.5 pt-2 border-t border-border/40">
          {onRead && (
            <button
              type="button"
              onClick={() => onRead(book.id)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-primary/10 hover:bg-primary text-primary hover:text-primary-contrast text-[11px] font-semibold transition-colors"
            >
              <BookOpen className="w-3 h-3" />
              <span>{book.status === BookStatus.READING ? 'Continue' : 'Read'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onSelect(book)}
            className="text-[11px] font-semibold text-text-muted hover:text-primary transition-colors ml-auto"
          >
            Details →
          </button>
        </div>
      </div>
    </div>
  );
};
