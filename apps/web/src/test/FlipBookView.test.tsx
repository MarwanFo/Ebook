import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { FlipBookView, FlipPageData } from '../features/reading/components/FlipBookView';

describe('FlipBookView', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    if (!globalThis.ResizeObserver) {
      globalThis.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
      } as unknown as typeof ResizeObserver;
    }
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('mounts only visible spread pages even for large 1000-page books and displays Ex Libris', () => {
    const pages: FlipPageData[] = Array.from({ length: 1000 }, (_, i) => ({
      pageNumber: i + 1,
      content: `<p>Chapter sample text on page ${i + 1}</p>`,
      chapterTitle: `Chapter ${Math.floor(i / 10) + 1}`,
    }));

    render(
      <FlipBookView
        title="Pride and Prejudice"
        author="Jane Austen"
        totalPages={1000}
        pages={pages}
        currentPage={1}
        theme="sepia"
      />,
    );

    expect(screen.getByText('Ex Libris')).toBeInTheDocument();
    expect(screen.getByText('Chapter sample text on page 1')).toBeInTheDocument();
    expect(screen.queryByText('Chapter sample text on page 500')).not.toBeInTheDocument();
  });

  it('navigates forward and invokes onPageChange via Next Page control', () => {
    const onPageChange = vi.fn();
    const pages: FlipPageData[] = Array.from({ length: 10 }, (_, i) => ({
      pageNumber: i + 1,
      content: `<p>Content for page ${i + 1}</p>`,
    }));

    render(
      <FlipBookView
        title="Test Book"
        totalPages={10}
        pages={pages}
        currentPage={1}
        onPageChange={onPageChange}
      />,
    );

    fireEvent.click(screen.getByLabelText('Next Page'));
    act(() => {
      vi.advanceTimersByTime(50);
    });
    act(() => {
      vi.advanceTimersByTime(400);
    });

    expect(onPageChange).toHaveBeenCalledWith(2);
    expect(screen.getByText('Content for page 2')).toBeInTheDocument();
    expect(screen.getByText('Content for page 3')).toBeInTheDocument();
  });
});
