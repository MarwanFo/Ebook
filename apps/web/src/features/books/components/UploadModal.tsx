import React, { useRef, useState, useEffect } from 'react';
import { BookUploadResponseDto } from '@bookflow/shared-types';
import { X, UploadCloud, AlertCircle, CheckCircle2, BookOpen, Plus } from 'lucide-react';
import { useUploadBook } from '../hooks/useUploadBook';
import { formatBookTitle } from './RealisticBookCover';

interface UploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (data: BookUploadResponseDto) => void;
  onRead?: (bookId: string) => void;
}

export const UploadModal: React.FC<UploadModalProps> = ({ isOpen, onClose, onSuccess, onRead }) => {
  const [isDragging, setIsDragging] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [uploadedBook, setUploadedBook] = useState<BookUploadResponseDto | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const uploadMutation = useUploadBook();

  // Reset modal state whenever opened/closed
  useEffect(() => {
    if (!isOpen) {
      setErrorMessage(null);
      setUploadedBook(null);
      setIsDragging(false);
    }
  }, [isOpen]);

  // Handle ESC key to dismiss modal
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !uploadMutation.isPending) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, uploadMutation.isPending]);

  if (!isOpen) return null;

  const handleFileProcess = async (file: File) => {
    setErrorMessage(null);

    // Client-side quick validation
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (ext !== 'epub' && ext !== 'pdf') {
      setErrorMessage('Please select a valid .epub or .pdf ebook file.');
      return;
    }

    if (file.size > 100 * 1024 * 1024) {
      setErrorMessage('File exceeds the 100MB size limit.');
      return;
    }

    try {
      const result = await uploadMutation.mutateAsync(file);
      onSuccess(result);
      if (onRead) {
        setUploadedBook(result);
      } else {
        onClose();
      }
    } catch (err) {
      setErrorMessage((err as Error).message || 'Upload failed. Please try again.');
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const file = e.dataTransfer.files[0];
      if (file) {
        handleFileProcess(file);
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
      onClick={() => !uploadMutation.isPending && onClose()}
    >
      <div
        className="w-full max-w-lg bg-surface border border-border rounded-2xl shadow-2xl overflow-hidden p-6 relative"
        role="dialog"
        aria-modal="true"
        aria-labelledby="upload-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-border">
          <h2 id="upload-modal-title" className="text-lg font-bold text-text">
            {uploadedBook ? 'Book Added to Library' : 'Upload Ebook to Library'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={uploadMutation.isPending}
            className="text-text-muted hover:text-text hover:bg-surface-muted p-1.5 rounded-lg transition-colors disabled:opacity-50"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {uploadedBook ? (
          /* Post-Upload Confirmation & Instant Read CTA */
          <div className="mt-6 space-y-5">
            <div className="p-5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-start gap-3.5">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 flex-shrink-0 mt-0.5" />
              <div className="min-w-0">
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                  {uploadedBook.book.format}
                </span>
                <h3 className="text-base font-serif font-bold text-text mt-1.5 line-clamp-2">
                  {formatBookTitle(uploadedBook.book.title) || uploadedBook.book.title}
                </h3>
                {uploadedBook.book.author && (
                  <p className="text-xs text-text-muted mt-0.5">by {uploadedBook.book.author}</p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-border">
              <button
                type="button"
                onClick={() => setUploadedBook(null)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-border rounded-lg text-xs font-medium text-text-muted hover:text-text hover:bg-surface-muted transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Upload Another</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 border border-border rounded-lg text-xs font-medium text-text-muted hover:text-text hover:bg-surface-muted transition-colors"
              >
                Done
              </button>
              {onRead && (
                <button
                  type="button"
                  onClick={() => onRead(uploadedBook.book.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-contrast text-xs font-semibold hover:bg-primary-hover shadow-sm transition-all"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Read Now</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Dropzone Area */}
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => !uploadMutation.isPending && fileInputRef.current?.click()}
              className={`mt-6 border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all duration-200 ${
                isDragging
                  ? 'border-primary bg-primary/10 scale-[1.01]'
                  : 'border-border hover:border-primary/60 bg-surface-muted/50'
              }`}
            >
              <input
                type="file"
                ref={fileInputRef}
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    handleFileProcess(e.target.files[0]);
                  }
                }}
                accept=".epub,.pdf,application/epub+zip,application/pdf"
                className="hidden"
                disabled={uploadMutation.isPending}
              />

              <div className="flex flex-col items-center justify-center space-y-3">
                <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                  <UploadCloud className="w-6 h-6" />
                </div>

                <div>
                  <p className="text-sm font-medium text-text">
                    <span className="text-primary hover:underline">Click to browse</span> or drag
                    and drop
                  </p>
                  <p className="text-xs text-text-muted mt-1">
                    Supported formats: <strong className="text-text">EPUB</strong> and{' '}
                    <strong className="text-text">PDF</strong> (up to 100MB)
                  </p>
                </div>
              </div>
            </div>

            {/* Error Notification */}
            {errorMessage && (
              <div className="mt-4 p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-400 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Upload Progress State */}
            {uploadMutation.isPending && (
              <div className="mt-4 p-4 rounded-xl bg-surface-muted border border-border">
                <div className="flex items-center justify-between text-xs font-medium text-text mb-2">
                  <span className="flex items-center gap-2">
                    <svg
                      className="w-4 h-4 animate-spin text-primary"
                      fill="none"
                      viewBox="0 0 24 24"
                    >
                      <circle
                        className="opacity-25"
                        cx="12"
                        cy="12"
                        r="10"
                        stroke="currentColor"
                        strokeWidth="4"
                      />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                    </svg>
                    Processing & extracting metadata...
                  </span>
                  <span>Please wait</span>
                </div>
                <div className="w-full bg-border rounded-full h-1.5 overflow-hidden">
                  <div className="bg-primary h-1.5 rounded-full animate-pulse w-full" />
                </div>
              </div>
            )}

            {/* Footer */}
            <div className="mt-6 flex justify-end gap-3 pt-4 border-t border-border">
              <button
                type="button"
                onClick={onClose}
                disabled={uploadMutation.isPending}
                className="px-4 py-2 border rounded-lg text-sm font-medium text-text-muted hover:text-text hover:bg-surface-muted border-border transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
