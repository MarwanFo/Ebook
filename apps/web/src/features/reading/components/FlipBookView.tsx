import React, { useRef, useState, useCallback, useEffect, useMemo } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import {
  ChevronLeft,
  ChevronRight,
  BookOpen,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  Loader2,
  Bookmark,
  Palette,
} from 'lucide-react';
import { formatBookTitle } from '../../books/components/RealisticBookCover';

export interface FlipPageData {
  pageNumber: number;
  content?: string;
  canvasDataUrl?: string;
  title?: string;
  chapterTitle?: string;
}

export interface FlipBookViewProps {
  title: string;
  author?: string | null;
  totalPages: number;
  pdfDoc?: pdfjsLib.PDFDocumentProxy | null;
  pages?: FlipPageData[];
  currentPage?: number;
  onPageChange?: (page: number) => void;
  theme?: 'light' | 'sepia' | 'dark';
}

/* -------------------------------------------------------------------------- */
/* Bounded LRU PDF Page Canvas Cache (Eliminates re-renders & flip flashes)   */
/* -------------------------------------------------------------------------- */
class PdfCanvasCache {
  private readonly maxEntries: number;
  private cache = new Map<string, HTMLCanvasElement>();
  private inFlight = new Map<string, Promise<HTMLCanvasElement | null>>();

  constructor(maxEntries = 12) {
    this.maxEntries = maxEntries;
  }

  private key(pageNumber: number, targetWidth: number, targetHeight: number): string {
    return `${pageNumber}:${targetWidth}x${targetHeight}`;
  }

  get(pageNumber: number, targetWidth: number, targetHeight: number): HTMLCanvasElement | null {
    const k = this.key(pageNumber, targetWidth, targetHeight);
    const existing = this.cache.get(k);
    if (!existing) return null;
    // Refresh LRU order
    this.cache.delete(k);
    this.cache.set(k, existing);
    return existing;
  }

  async render(
    pdfDoc: pdfjsLib.PDFDocumentProxy,
    pageNumber: number,
    targetWidth: number,
    targetHeight: number,
  ): Promise<HTMLCanvasElement | null> {
    const cached = this.get(pageNumber, targetWidth, targetHeight);
    if (cached) return cached;

    const k = this.key(pageNumber, targetWidth, targetHeight);
    const pending = this.inFlight.get(k);
    if (pending) return pending;

    const promise = (async (): Promise<HTMLCanvasElement | null> => {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        const unscaledViewport = page.getViewport({ scale: 1.0 });
        const scaleX = (targetWidth * 1.15) / unscaledViewport.width;
        const scaleY = (targetHeight * 1.15) / unscaledViewport.height;
        const fitScale = Math.min(scaleX, scaleY);
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        const viewport = page.getViewport({ scale: fitScale * dpr });

        const offscreen = document.createElement('canvas');
        offscreen.width = Math.max(1, Math.floor(viewport.width));
        offscreen.height = Math.max(1, Math.floor(viewport.height));

        const ctx = offscreen.getContext('2d', { alpha: false });
        if (!ctx) return null;

        const renderTask = page.render({
          canvas: offscreen,
          canvasContext: ctx,
          viewport,
        });
        await renderTask.promise;

        if (this.cache.size >= this.maxEntries) {
          const oldestKey = this.cache.keys().next().value;
          if (oldestKey !== undefined) {
            const oldestCanvas = this.cache.get(oldestKey);
            if (oldestCanvas) {
              oldestCanvas.width = 0;
              oldestCanvas.height = 0;
            }
            this.cache.delete(oldestKey);
          }
        }
        this.cache.set(k, offscreen);
        return offscreen;
      } catch (err: unknown) {
        const errorObj = err as { name?: string };
        if (errorObj?.name !== 'RenderingCancelledException') {
          console.error(`Page ${pageNumber} render failed:`, err);
        }
        return null;
      } finally {
        this.inFlight.delete(k);
      }
    })();

    this.inFlight.set(k, promise);
    return promise;
  }

  clear(): void {
    this.cache.forEach((canvas) => {
      canvas.width = 0;
      canvas.height = 0;
    });
    this.cache.clear();
    this.inFlight.clear();
  }
}

/* -------------------------------------------------------------------------- */
/* Inside Front Cover (Marbled Endpaper with Ornate "Ex Libris" Bookplate)     */
/* -------------------------------------------------------------------------- */
interface InsideCoverProps {
  title: string;
  author?: string | null;
  theme: 'light' | 'sepia' | 'dark';
}

const InsideCoverPage = React.memo<InsideCoverProps>(({ title, author, theme }) => {
  const cleanTitle = formatBookTitle(title);

  const marbledBg = {
    light: 'radial-gradient(ellipse at 30% 40%, #e2d3be 0%, #b89c80 45%, #7a5d46 100%)',
    sepia: 'radial-gradient(ellipse at 30% 40%, #3e2723 0%, #2b1810 50%, #150904 100%)',
    dark: 'radial-gradient(ellipse at 30% 40%, #24201c 0%, #161412 50%, #0c0b0a 100%)',
  }[theme];

  return (
    <div
      className="group w-full h-full relative flex flex-col items-center justify-center p-6 sm:p-10 overflow-hidden select-none"
      style={{
        background: marbledBg,
        boxShadow: 'inset -24px 0 32px -10px rgba(0,0,0,0.38), inset -2px 0 6px rgba(0,0,0,0.22)',
        contain: 'layout style paint',
      }}
    >
      {/* Cylindrical Curvature Shadow into Binding Gutter */}
      <div
        className="absolute inset-0 pointer-events-none z-20"
        style={{
          background:
            'linear-gradient(to right, rgba(0,0,0,0.15) 0%, transparent 40%, rgba(0,0,0,0.3) 95%, rgba(0,0,0,0.55) 100%)',
        }}
      />

      {/* Engraved Antique Parchment "Ex Libris" Bookplate */}
      <div
        className="relative z-10 w-full max-w-[340px] sm:max-w-[440px] lg:max-w-[480px] p-6 sm:p-8 rounded-xs shadow-2xl flex flex-col items-center text-center transition-transform duration-300 group-hover:scale-[1.01]"
        style={{
          background: 'radial-gradient(ellipse at 50% 50%, #fefcf6 0%, #f6edd9 80%, #ebd7b5 100%)',
          border: '1px solid rgba(139, 94, 60, 0.45)',
          boxShadow: '0 14px 28px rgba(0,0,0,0.4), inset 0 0 18px rgba(160, 110, 60, 0.25)',
        }}
      >
        <div className="absolute inset-2 border border-amber-900/30 rounded-xs pointer-events-none" />
        <div className="absolute inset-3 border-2 border-amber-900/20 rounded-xs pointer-events-none" />

        <span className="absolute top-3.5 left-4 text-amber-900/40 text-xs font-serif select-none">
          ❧
        </span>
        <span className="absolute top-3.5 right-4 text-amber-900/40 text-xs font-serif select-none scale-x-[-1]">
          ❧
        </span>
        <span className="absolute bottom-3.5 left-4 text-amber-900/40 text-xs font-serif select-none scale-y-[-1]">
          ❧
        </span>
        <span className="absolute bottom-3.5 right-4 text-amber-900/40 text-xs font-serif select-none scale-[-1]">
          ❧
        </span>

        <div className="mb-2 flex items-center justify-center gap-2 text-amber-900/80">
          <span className="h-px w-8 bg-amber-900/40" />
          <span className="text-[10px] font-serif uppercase tracking-[0.3em] font-semibold">
            Ex Libris
          </span>
          <span className="h-px w-8 bg-amber-900/40" />
        </div>

        <div className="my-2 p-2.5 rounded-full border border-amber-900/30 bg-amber-900/5 text-amber-950 shadow-inner">
          <BookOpen className="w-8 h-8" strokeWidth={1.5} />
        </div>

        <p className="text-[11px] font-serif italic text-amber-950/70 tracking-wide mb-3">
          From the Private Library Collection
        </p>

        <h2 className="text-base sm:text-lg font-serif font-bold text-neutral-900 tracking-tight leading-snug line-clamp-3 mb-1 px-2">
          {cleanTitle}
        </h2>

        {author && (
          <p className="text-xs font-serif text-neutral-700 tracking-wider mb-3">
            by <span className="font-semibold text-neutral-900">{author}</span>
          </p>
        )}

        <div className="mt-2 pt-3 border-t border-amber-900/25 w-full flex flex-col items-center">
          <p className="text-[10px] font-serif italic text-amber-900/70 tracking-wider">
            « Verba volant, scripta manent »
          </p>
          <span className="text-[9px] font-mono uppercase tracking-widest text-amber-950/45 mt-1">
            BookFlow Edition ❖ Turn page to read ➔
          </span>
        </div>
      </div>
    </div>
  );
});
InsideCoverPage.displayName = 'InsideCoverPage';

/* -------------------------------------------------------------------------- */
/* Inside Back Cover (Colophon & Endpaper)                                     */
/* -------------------------------------------------------------------------- */
interface InsideBackCoverProps {
  title: string;
  theme: 'light' | 'sepia' | 'dark';
}

const InsideBackCoverPage = React.memo<InsideBackCoverProps>(({ title, theme }) => {
  const cleanTitle = formatBookTitle(title);

  const marbledBg = {
    light: 'radial-gradient(ellipse at 70% 40%, #e2d3be 0%, #b89c80 45%, #7a5d46 100%)',
    sepia: 'radial-gradient(ellipse at 70% 40%, #3e2723 0%, #2b1810 50%, #150904 100%)',
    dark: 'radial-gradient(ellipse at 70% 40%, #24201c 0%, #161412 50%, #0c0b0a 100%)',
  }[theme];

  return (
    <div
      className="w-full h-full relative flex flex-col items-center justify-center p-6 sm:p-10 overflow-hidden select-none"
      style={{
        background: marbledBg,
        boxShadow: 'inset 24px 0 32px -10px rgba(0,0,0,0.38), inset 2px 0 6px rgba(0,0,0,0.22)',
        contain: 'layout style paint',
      }}
    >
      <div
        className="absolute inset-0 pointer-events-none z-20"
        style={{
          background:
            'linear-gradient(to left, rgba(0,0,0,0.15) 0%, transparent 40%, rgba(0,0,0,0.3) 95%, rgba(0,0,0,0.55) 100%)',
        }}
      />

      <div
        className="relative z-10 w-full max-w-[320px] p-6 rounded-xs shadow-xl flex flex-col items-center text-center text-neutral-800"
        style={{
          background: 'radial-gradient(ellipse at 50% 50%, #fefcf6 0%, #f6edd9 80%, #ebd7b5 100%)',
          border: '1px solid rgba(139, 94, 60, 0.45)',
        }}
      >
        <div className="absolute inset-1.5 border border-amber-900/20 rounded-xs pointer-events-none" />
        <span className="text-[10px] font-serif uppercase tracking-[0.3em] text-amber-900/80 mb-2 font-semibold">
          Finis
        </span>
        <p className="text-xs font-serif font-semibold text-neutral-900 mb-1">{cleanTitle}</p>
        <p className="text-[11px] font-serif italic text-neutral-600 mb-3">
          End of volume. Rendered with BookFlow 3D Engine.
        </p>
        <div className="w-12 h-px bg-amber-900/30 mb-2" />
        <span className="text-[9px] font-serif text-amber-900/60 uppercase tracking-widest">
          ❖ All Rights Reserved ❖
        </span>
      </div>
    </div>
  );
});
InsideBackCoverPage.displayName = 'InsideBackCoverPage';

/* -------------------------------------------------------------------------- */
/* Real PDF Page Component (Cached Bitmap Blit with 3D curvature)             */
/* -------------------------------------------------------------------------- */
interface FlipPdfPageProps {
  pageNumber: number;
  pdfDoc: pdfjsLib.PDFDocumentProxy;
  pdfCache: PdfCanvasCache;
  theme: 'light' | 'sepia' | 'dark';
  totalPages: number;
  isLeftPage: boolean;
  isMobile?: boolean;
  targetWidth: number;
  targetHeight: number;
}

const FlipPdfPage = React.memo<FlipPdfPageProps>(
  ({
    pageNumber,
    pdfDoc,
    pdfCache,
    theme,
    totalPages,
    isLeftPage,
    isMobile = false,
    targetWidth,
    targetHeight,
  }) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const [isRendered, setIsRendered] = useState(() =>
      Boolean(pdfCache.get(pageNumber, targetWidth, targetHeight)),
    );

    useEffect(() => {
      let isCancelled = false;

      const drawFromCanvas = (sourceCanvas: HTMLCanvasElement) => {
        const dest = canvasRef.current;
        if (!dest || sourceCanvas.width === 0 || sourceCanvas.height === 0) return;
        if (dest.width !== sourceCanvas.width || dest.height !== sourceCanvas.height) {
          dest.width = sourceCanvas.width;
          dest.height = sourceCanvas.height;
        }
        const ctx = dest.getContext('2d', { alpha: false });
        if (!ctx) return;
        ctx.drawImage(sourceCanvas, 0, 0);
        setIsRendered(true);
      };

      const cached = pdfCache.get(pageNumber, targetWidth, targetHeight);
      if (cached) {
        drawFromCanvas(cached);
        return;
      }

      setIsRendered(false);
      pdfCache.render(pdfDoc, pageNumber, targetWidth, targetHeight).then((rendered) => {
        if (!isCancelled && rendered) {
          drawFromCanvas(rendered);
        }
      });

      return () => {
        isCancelled = true;
      };
    }, [pdfDoc, pdfCache, pageNumber, targetWidth, targetHeight]);

    const pageBgClass = {
      light: 'bg-[#faf8f5]',
      sepia: 'bg-[#fbf7ee]',
      dark: 'bg-[#1e1c1a]',
    }[theme];

    return (
      <div
        className={`group w-full h-full ${pageBgClass} relative flex flex-col justify-between overflow-hidden select-none`}
        style={{
          contain: 'layout style paint',
          boxShadow: isLeftPage
            ? 'inset -22px 0 30px -10px rgba(0,0,0,0.24), inset -2px 0 6px rgba(0,0,0,0.10)'
            : 'inset 22px 0 30px -10px rgba(0,0,0,0.24), inset 2px 0 6px rgba(0,0,0,0.10)',
        }}
      >
        {/* 1. Realistic Page Cylindrical Curvature Lighting Overlay */}
        <div
          className="absolute inset-0 pointer-events-none z-20"
          style={{
            background: isLeftPage
              ? 'linear-gradient(to right, rgba(0,0,0,0.05) 0%, rgba(255,255,255,0.07) 25%, transparent 60%, rgba(0,0,0,0.20) 95%, rgba(0,0,0,0.42) 100%)'
              : 'linear-gradient(to left, rgba(0,0,0,0.05) 0%, rgba(255,255,255,0.07) 25%, transparent 60%, rgba(0,0,0,0.20) 95%, rgba(0,0,0,0.42) 100%)',
          }}
        />

        {/* 2. Outer Fore-edge Paper Trim Shadow & Bevel */}
        <div
          className={`absolute top-0 bottom-0 pointer-events-none z-20 ${
            isLeftPage
              ? 'left-0 w-2.5 bg-gradient-to-r from-black/12 to-transparent border-r border-black/5'
              : 'right-0 w-2.5 bg-gradient-to-l from-black/12 to-transparent border-l border-black/5'
          }`}
        />

        {/* 3. Interactive Bottom Corner Lift Affordance */}
        <div
          className={`opacity-30 group-hover:opacity-90 transition-opacity duration-200 absolute bottom-0 pointer-events-none z-20 ${
            isLeftPage ? 'left-0' : 'right-0'
          }`}
        >
          <div
            className={`w-12 h-12 ${
              isLeftPage
                ? 'bg-gradient-to-tr from-black/30 via-black/10 to-transparent'
                : 'bg-gradient-to-tl from-black/30 via-black/10 to-transparent'
            }`}
            style={{
              clipPath: isLeftPage
                ? 'polygon(0 calc(100% - 28px), 28px 100%, 0 100%)'
                : 'polygon(100% calc(100% - 28px), calc(100% - 28px) 100%, 100% 100%)',
            }}
          />
        </div>

        {/* Actual PDF Page Canvas */}
        <div
          className={`flex-1 w-full h-full flex items-center justify-center overflow-hidden relative z-0 ${
            isMobile ? 'p-1' : isLeftPage ? 'pl-2 pr-4 sm:pr-6 py-0.5' : 'pl-4 sm:pl-6 pr-2 py-0.5'
          }`}
        >
          {!isRendered && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 opacity-60">
              <Loader2 className="w-7 h-7 animate-spin text-amber-600" />
              <span className="text-xs font-serif italic text-text-muted">
                Rendering page {pageNumber}...
              </span>
            </div>
          )}
          <canvas
            ref={canvasRef}
            className={`block w-full h-full object-contain ${
              isRendered ? 'opacity-100' : 'opacity-0'
            }`}
          />
        </div>

        {/* Discreet Physical Page Number Overlay */}
        <div
          className={`absolute bottom-2 pointer-events-none z-20 px-4 text-[10px] font-serif tracking-widest opacity-45 select-none ${
            isLeftPage ? 'left-2 text-left' : 'right-2 text-right'
          }`}
        >
          <span className="font-mono text-neutral-700 dark:text-neutral-300">
            {isLeftPage ? pageNumber : `${pageNumber} / ${totalPages}`}
          </span>
        </div>
      </div>
    );
  },
);
FlipPdfPage.displayName = 'FlipPdfPage';

/* -------------------------------------------------------------------------- */
/* Blank End Page (Used to balance odd page counts in spreads)                */
/* -------------------------------------------------------------------------- */
interface BlankEndPageProps {
  theme: 'light' | 'sepia' | 'dark';
  isLeft?: boolean;
}

const BlankEndPage = React.memo<BlankEndPageProps>(({ theme, isLeft = false }) => {
  const pageBgClass = {
    light: 'bg-[#faf8f5]',
    sepia: 'bg-[#fbf7ee]',
    dark: 'bg-[#1e1c1a]',
  }[theme];

  return (
    <div
      className={`w-full h-full ${pageBgClass} relative flex items-center justify-center overflow-hidden select-none`}
      style={{
        contain: 'layout style paint',
        boxShadow: isLeft
          ? 'inset -20px 0 28px -10px rgba(0,0,0,0.22)'
          : 'inset 20px 0 28px -10px rgba(0,0,0,0.22)',
      }}
    >
      <div className="opacity-20 flex flex-col items-center gap-2 font-serif text-text-muted">
        <BookOpen className="w-12 h-12" />
      </div>
    </div>
  );
});
BlankEndPage.displayName = 'BlankEndPage';

/* -------------------------------------------------------------------------- */
/* Soft Flexible Page Component (EPUB / Text DOM)                             */
/* -------------------------------------------------------------------------- */
interface SoftPageProps {
  pageNumber: number;
  total: number;
  theme: 'light' | 'sepia' | 'dark';
  content?: string;
  title?: string;
  chapterTitle?: string;
  isLeftPage?: boolean;
}

const SoftPage = React.memo<SoftPageProps>(
  ({
    pageNumber,
    total,
    theme,
    content,
    title,
    chapterTitle,
    isLeftPage = pageNumber % 2 === 0,
  }) => {
    const pageBgClass = {
      light: 'bg-[#faf8f5]',
      sepia: 'bg-[#fbf7ee]',
      dark: 'bg-[#1e1c1a]',
    }[theme];

    const textClass = {
      light: 'text-neutral-900',
      sepia: 'text-[#423321]',
      dark: 'text-[#e7e5e4]',
    }[theme];

    return (
      <div
        className={`group w-full h-full ${pageBgClass} ${textClass} relative flex flex-col justify-between overflow-hidden select-none`}
        style={{
          contain: 'layout style paint',
          boxShadow: isLeftPage
            ? 'inset -22px 0 30px -10px rgba(0,0,0,0.24), inset -2px 0 6px rgba(0,0,0,0.10)'
            : 'inset 22px 0 30px -10px rgba(0,0,0,0.24), inset 2px 0 6px rgba(0,0,0,0.10)',
        }}
      >
        {/* 1. Realistic Page Cylindrical Curvature Lighting Overlay */}
        <div
          className="absolute inset-0 pointer-events-none z-20"
          style={{
            background: isLeftPage
              ? 'linear-gradient(to right, rgba(0,0,0,0.05) 0%, rgba(255,255,255,0.07) 25%, transparent 60%, rgba(0,0,0,0.20) 95%, rgba(0,0,0,0.42) 100%)'
              : 'linear-gradient(to left, rgba(0,0,0,0.05) 0%, rgba(255,255,255,0.07) 25%, transparent 60%, rgba(0,0,0,0.20) 95%, rgba(0,0,0,0.42) 100%)',
          }}
        />

        {/* 2. Outer Fore-edge Paper Trim Shadow & Bevel */}
        <div
          className={`absolute top-0 bottom-0 pointer-events-none z-20 ${
            isLeftPage
              ? 'left-0 w-2.5 bg-gradient-to-r from-black/12 to-transparent border-r border-black/5'
              : 'right-0 w-2.5 bg-gradient-to-l from-black/12 to-transparent border-l border-black/5'
          }`}
        />

        {/* 3. Interactive Bottom Corner Lift Affordance */}
        <div
          className={`opacity-30 group-hover:opacity-90 transition-opacity duration-200 absolute bottom-0 pointer-events-none z-20 ${
            isLeftPage ? 'left-0' : 'right-0'
          }`}
        >
          <div
            className={`w-12 h-12 ${
              isLeftPage
                ? 'bg-gradient-to-tr from-black/30 via-black/10 to-transparent'
                : 'bg-gradient-to-tl from-black/30 via-black/10 to-transparent'
            }`}
            style={{
              clipPath: isLeftPage
                ? 'polygon(0 calc(100% - 28px), 28px 100%, 0 100%)'
                : 'polygon(100% calc(100% - 28px), calc(100% - 28px) 100%, 100% 100%)',
            }}
          />
        </div>

        {/* Running Book Header */}
        <div
          className={`flex items-center justify-between text-[10px] sm:text-[11px] uppercase font-serif tracking-widest opacity-60 pt-3 pb-2 border-b border-current/10 relative z-10 ${
            isLeftPage ? 'pl-8 pr-4' : 'pl-4 pr-8'
          }`}
        >
          <span>{isLeftPage ? title || 'BookFlow' : ''}</span>
          <span className="truncate max-w-[200px]">
            {!isLeftPage ? chapterTitle || `Page ${pageNumber}` : ''}
          </span>
        </div>

        {/* Page Body Content */}
        <div
          className={`flex-1 my-2 flex flex-col justify-start overflow-hidden relative z-10 ${
            isLeftPage ? 'pl-8 pr-5 sm:pr-8' : 'pl-5 sm:pl-8 pr-8'
          }`}
        >
          {content ? (
            <div
              className="prose prose-xs sm:prose-sm md:prose-base font-serif leading-relaxed text-justify overflow-hidden max-h-full select-text [&_p]:mb-2.5 [&_p]:leading-relaxed [&_p]:text-justify [&_h1]:text-lg [&_h1]:font-bold [&_h1]:text-center [&_h1]:my-2 [&_h2]:text-base [&_h2]:font-bold [&_h2]:text-center [&_h2]:my-2 [&_h3]:text-sm [&_h3]:font-semibold [&_h3]:text-center [&_table]:w-full [&_table]:my-2"
              style={{
                textIndent: '1.25em',
              }}
              dangerouslySetInnerHTML={{ __html: content }}
            />
          ) : (
            <div className="flex flex-col items-center justify-center opacity-40 font-serif space-y-3 m-auto">
              <BookOpen className="w-10 h-10" />
              <span className="text-sm italic">Page {pageNumber}</span>
            </div>
          )}
        </div>

        {/* Footer Page Number */}
        <div
          className={`flex items-center text-[10px] sm:text-xs font-serif opacity-60 pb-3 pt-2 border-t border-current/10 relative z-10 ${
            isLeftPage ? 'pl-8 pr-4' : 'pl-4 pr-8'
          }`}
        >
          {isLeftPage ? (
            <span className="font-mono">{pageNumber}</span>
          ) : (
            <span className="ml-auto font-mono">
              {pageNumber} of {total}
            </span>
          )}
        </div>
      </div>
    );
  },
);
SoftPage.displayName = 'SoftPage';

/* -------------------------------------------------------------------------- */
/* Spread / Animation Helpers                                                 */
/* -------------------------------------------------------------------------- */
interface FlipAnimState {
  fromSpread: number;
  toSpread: number;
  direction: 'next' | 'prev';
  phase: 'prepare' | 'animating' | 'dragging';
}

function pageToSpread(page: number, isMobile: boolean, maxSpread: number): number {
  if (isMobile) {
    return Math.max(1, Math.min(maxSpread, page));
  }
  if (page <= 1) return 0;
  return Math.min(maxSpread, Math.floor(page / 2));
}

function spreadToPage(spread: number, isMobile: boolean, totalPages: number): number {
  if (isMobile) {
    return Math.max(1, Math.min(totalPages, spread));
  }
  return spread <= 0 ? 1 : Math.min(totalPages, spread * 2);
}

/* -------------------------------------------------------------------------- */
/* Main Interactive 60fps GPU-Composited 3D FlipBook Component                */
/* -------------------------------------------------------------------------- */
export const FlipBookView: React.FC<FlipBookViewProps> = ({
  title,
  author,
  totalPages,
  pdfDoc,
  pages = [],
  currentPage = 1,
  onPageChange,
  theme = 'sepia',
}) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const bookFrameRef = useRef<HTMLDivElement>(null);
  const leafRef = useRef<HTMLDivElement>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const onPageChangeRef = useRef(onPageChange);
  onPageChangeRef.current = onPageChange;
  const lastEmittedPageRef = useRef<number | null>(null);

  const pdfCacheRef = useRef<PdfCanvasCache>(new PdfCanvasCache(12));

  useEffect(() => {
    const cache = pdfCacheRef.current;
    cache.clear();
    return () => {
      cache.clear();
    };
  }, [pdfDoc]);

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [showRibbon, setShowRibbon] = useState(true);
  const [deskMode, setDeskMode] = useState<'mahogany' | 'midnight' | 'oak' | 'minimal'>('mahogany');
  const cleanTitle = formatBookTitle(title);

  // Responsive device orientation mode (< 768px = mobile single page, >= 768px = desktop spread)
  const [isMobile, setIsMobile] = useState(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth < 768;
    }
    return false;
  });

  // Dynamic PDF page aspect ratio detection (defaults to standard 0.707)
  const [aspectRatio, setAspectRatio] = useState(0.707);

  useEffect(() => {
    if (!pdfDoc) return;
    let isCancelled = false;
    pdfDoc
      .getPage(1)
      .then((firstPage) => {
        if (isCancelled) return;
        const vp = firstPage.getViewport({ scale: 1.0 });
        if (vp.width && vp.height) {
          const detected = vp.width / vp.height;
          const safe = Math.min(0.85, Math.max(0.6, detected));
          setAspectRatio(safe);
        }
      })
      .catch(() => {});
    return () => {
      isCancelled = true;
    };
  }, [pdfDoc]);

  // Dynamic responsive book dimensions to fill available reading stage (debounced)
  const [bookDimensions, setBookDimensions] = useState({ width: 500, height: 710 });

  useEffect(() => {
    if (!stageRef.current) return;
    let resizeTimer: ReturnType<typeof setTimeout> | null = null;

    const computeSize = () => {
      if (!stageRef.current) return;
      const rect = stageRef.current.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const isMob = rect.width < 768;
      setIsMobile((prev) => (prev === isMob ? prev : isMob));

      let nextW: number;
      let nextH: number;

      if (isMob) {
        const availW = Math.max(260, rect.width - 16);
        const availH = Math.max(340, rect.height - 24);

        let pageW = availW;
        let pageH = Math.round(pageW / aspectRatio);

        if (pageH > availH) {
          pageH = availH;
          pageW = Math.round(pageH * aspectRatio);
        }

        nextW = Math.min(800, Math.max(240, Math.round(pageW)));
        nextH = Math.min(1200, Math.max(320, Math.round(pageH)));
      } else {
        const availW = Math.max(600, rect.width - 48);
        const availH = Math.max(360, rect.height - 24);

        let pageH = availH;
        let pageW = Math.round(pageH * aspectRatio);

        if (pageW * 2 > availW) {
          pageW = Math.floor(availW / 2);
          pageH = Math.round(pageW / aspectRatio);
        }

        if (pageW * 2 < availW) {
          const maxComfortablePageW = Math.round(pageH * 0.95);
          const maxAvailablePageW = Math.floor(availW / 2);
          pageW = Math.min(maxAvailablePageW, Math.max(pageW, maxComfortablePageW));
        }

        if (pageH > availH) {
          pageH = availH;
          pageW = Math.round(pageH * aspectRatio);
        }

        nextW = Math.min(1400, Math.max(260, Math.round(pageW)));
        nextH = Math.min(1800, Math.max(340, Math.round(pageH)));
      }

      setBookDimensions((prev) => {
        if (Math.abs(prev.width - nextW) < 6 && Math.abs(prev.height - nextH) < 6) {
          return prev;
        }
        return { width: nextW, height: nextH };
      });
    };

    computeSize();
    const observer = new ResizeObserver(() => {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(computeSize, 80);
    });
    observer.observe(stageRef.current);
    return () => {
      if (resizeTimer) clearTimeout(resizeTimer);
      observer.disconnect();
    };
  }, [aspectRatio]);

  const effectiveTotalPages = Math.max(1, totalPages || pages.length || 1);
  // Total physical slots: InsideFrontCover (0) + content pages (1..N) + optional BlankEndPage + InsideBackCover
  const needsBlankLeaf = (1 + effectiveTotalPages) % 2 === 0;
  const totalSlots = 1 + effectiveTotalPages + (needsBlankLeaf ? 2 : 1);
  const maxSpread = isMobile ? totalSlots - 1 : Math.floor(totalSlots / 2) - 1;

  const [spread, setSpread] = useState(() =>
    pageToSpread(currentPage, isMobile, Math.max(0, maxSpread)),
  );
  const [animState, setAnimState] = useState<FlipAnimState | null>(null);
  const animTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    direction: 'next' | 'prev';
    targetSpread: number;
    progress: number;
    moved: boolean;
  } | null>(null);

  // Sync spread only when parent currentPage changes externally (TOC, footer slider, input)
  useEffect(() => {
    if (lastEmittedPageRef.current === currentPage) {
      lastEmittedPageRef.current = null;
      return;
    }
    const targetSpread = pageToSpread(currentPage, isMobile, maxSpread);
    setSpread((prev) => {
      if (prev === targetSpread) return prev;
      setAnimState(null);
      return targetSpread;
    });
  }, [currentPage, isMobile, maxSpread]);

  // Sequential background prefetch for ±2 pages around current spread (never blocks active flip)
  useEffect(() => {
    if (!pdfDoc) return;
    let cancelled = false;
    const basePage = isMobile ? spread : Math.max(1, spread * 2);
    const candidates = [basePage + 2, basePage + 3, basePage - 1, basePage - 2].filter(
      (p) => p >= 1 && p <= effectiveTotalPages,
    );

    const timer = setTimeout(async () => {
      for (const p of candidates) {
        if (cancelled) break;
        if (!pdfCacheRef.current.get(p, bookDimensions.width, bookDimensions.height)) {
          await pdfCacheRef.current.render(pdfDoc, p, bookDimensions.width, bookDimensions.height);
        }
      }
    }, 150);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [pdfDoc, spread, isMobile, effectiveTotalPages, bookDimensions.width, bookDimensions.height]);

  // Clean up cached AudioContext & timers on unmount
  useEffect(() => {
    return () => {
      if (animTimerRef.current) clearTimeout(animTimerRef.current);
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, []);

  // Multi-frequency paper whoosh & settling sound synthesis (reusing a single AudioContext)
  const playPageTurnSound = useCallback(() => {
    if (!soundEnabled) return;
    try {
      const AudioCtxClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtxClass) return;

      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        audioCtxRef.current = new AudioCtxClass();
      }
      const audioCtx = audioCtxRef.current;
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }

      const pitchFactor = 0.92 + Math.random() * 0.16;
      const duration = 0.17;
      const bufferSize = Math.floor(audioCtx.sampleRate * duration);
      const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        const t = i / bufferSize;
        const envelope = Math.sin(t * Math.PI) * (1 - 0.25 * Math.sin(t * 22));
        data[i] = (Math.random() * 2 - 1) * envelope;
      }

      const noise = audioCtx.createBufferSource();
      noise.buffer = buffer;

      const filter = audioCtx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1400 * pitchFactor, audioCtx.currentTime);
      filter.frequency.exponentialRampToValueAtTime(
        700 * pitchFactor,
        audioCtx.currentTime + duration,
      );
      filter.Q.value = 1.35;

      const gain = audioCtx.createGain();
      gain.gain.setValueAtTime(0.07, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(audioCtx.destination);
      noise.start();

      const snapOsc = audioCtx.createOscillator();
      const snapGain = audioCtx.createGain();
      snapOsc.type = 'sine';
      snapOsc.frequency.setValueAtTime(160 * pitchFactor, audioCtx.currentTime + 0.08);
      snapOsc.frequency.exponentialRampToValueAtTime(40, audioCtx.currentTime + 0.15);
      snapGain.gain.setValueAtTime(0.02, audioCtx.currentTime + 0.08);
      snapGain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.15);
      snapOsc.connect(snapGain);
      snapGain.connect(audioCtx.destination);
      snapOsc.start(audioCtx.currentTime + 0.08);
      snapOsc.stop(audioCtx.currentTime + 0.15);
    } catch {
      // AudioContext policy safety
    }
  }, [soundEnabled]);

  const commitSpread = useCallback(
    (nextSpread: number) => {
      setSpread(nextSpread);
      setAnimState(null);
      const nextPage = spreadToPage(nextSpread, isMobile, effectiveTotalPages);
      lastEmittedPageRef.current = nextPage;
      onPageChangeRef.current?.(nextPage);
    },
    [effectiveTotalPages, isMobile],
  );

  // Trigger two-frame prepare -> animating GPU transition so rotateY animates smoothly from 0deg
  useEffect(() => {
    if (!animState || animState.phase !== 'prepare') return;
    const rafId = requestAnimationFrame(() => {
      setAnimState((curr) =>
        curr && curr.phase === 'prepare' ? { ...curr, phase: 'animating' } : curr,
      );
    });
    return () => cancelAnimationFrame(rafId);
  }, [animState]);

  useEffect(() => {
    if (!animState || animState.phase !== 'animating') return;
    if (animTimerRef.current) clearTimeout(animTimerRef.current);
    animTimerRef.current = setTimeout(() => {
      commitSpread(animState.toSpread);
    }, 360);
    return () => {
      if (animTimerRef.current) {
        clearTimeout(animTimerRef.current);
        animTimerRef.current = null;
      }
    };
  }, [animState, commitSpread]);

  const triggerFlip = useCallback(
    (direction: 'next' | 'prev') => {
      const baseSpread = animState ? animState.toSpread : spread;
      const target =
        direction === 'next' ? Math.min(maxSpread, baseSpread + 1) : Math.max(0, baseSpread - 1);
      if (target === baseSpread) return;

      if (animTimerRef.current) {
        clearTimeout(animTimerRef.current);
        animTimerRef.current = null;
      }
      // If user clicks rapidly mid-flip, finish the previous flip instantaneously first
      if (animState) {
        setSpread(animState.toSpread);
        const midPage = spreadToPage(animState.toSpread, isMobile, effectiveTotalPages);
        onPageChangeRef.current?.(midPage);
      }

      playPageTurnSound();
      setAnimState({
        fromSpread: baseSpread,
        toSpread: target,
        direction,
        phase: 'prepare',
      });
    },
    [animState, effectiveTotalPages, isMobile, maxSpread, playPageTurnSound, spread],
  );

  const flipPrev = useCallback(() => triggerFlip('prev'), [triggerFlip]);
  const flipNext = useCallback(() => triggerFlip('next'), [triggerFlip]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  useEffect(() => {
    const handleFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', handleFs);
    return () => document.removeEventListener('fullscreenchange', handleFs);
  }, []);

  // Active Keyboard Navigation (Left/Right Arrow keys, PageUp/PageDown)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        flipNext();
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        flipPrev();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [flipNext, flipPrev]);

  // Direct DOM Pointer Drag / Click-to-Turn (0 React renders during pointer move!)
  const handleBookPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 || animState || !bookFrameRef.current) return;
      const rect = bookFrameRef.current.getBoundingClientRect();
      const relX = e.clientX - rect.left;
      const isRightSide = relX >= rect.width / 2;
      const direction: 'next' | 'prev' = isRightSide ? 'next' : 'prev';
      const target =
        direction === 'next' ? Math.min(maxSpread, spread + 1) : Math.max(0, spread - 1);
      if (target === spread) return;

      dragRef.current = {
        active: true,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        direction,
        targetSpread: target,
        progress: 0,
        moved: false,
      };
    },
    [animState, maxSpread, spread],
  );

  const handleBookPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (!drag || !drag.active || drag.pointerId !== e.pointerId) return;

      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      if (!drag.moved && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        drag.moved = true;
        window.getSelection()?.removeAllRanges();
        setAnimState({
          fromSpread: spread,
          toSpread: drag.targetSpread,
          direction: drag.direction,
          phase: 'dragging',
        });
      }

      if (!drag.moved || !leafRef.current) return;
      const span = Math.max(120, bookDimensions.width);
      const raw = drag.direction === 'next' ? -dx / span : dx / span;
      const progress = Math.max(0, Math.min(1, raw));
      drag.progress = progress;

      if (isMobile) {
        const deg = drag.direction === 'next' ? -progress * 110 : -(1 - progress) * 110;
        leafRef.current.style.transition = 'none';
        leafRef.current.style.transform = `rotateY(${deg}deg)`;
      } else {
        const deg = drag.direction === 'next' ? -progress * 180 : progress * 180;
        leafRef.current.style.transition = 'none';
        leafRef.current.style.transform = `rotateY(${deg}deg)`;
      }
    },
    [bookDimensions.width, isMobile, spread],
  );

  const handleBookPointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (!drag || !drag.active || drag.pointerId !== e.pointerId) return;
      dragRef.current = null;

      if (drag.moved) {
        if (drag.progress >= 0.22) {
          playPageTurnSound();
          setAnimState({
            fromSpread: spread,
            toSpread: drag.targetSpread,
            direction: drag.direction,
            phase: 'animating',
          });
        } else {
          // Cancel drag cleanly back to rest
          setAnimState(null);
        }
        return;
      }

      // Plain click (no text selection active): flip if user clicked outer/lower corner or empty page area
      const selection = window.getSelection()?.toString();
      if (selection && selection.length > 0) return;

      const targetEl = e.target as HTMLElement | null;
      if (targetEl?.closest('button, a, input, select')) return;

      triggerFlip(drag.direction);
    },
    [playPageTurnSound, spread, triggerFlip],
  );

  // Luxury reading desk ambiance backgrounds
  const deskThemes = {
    mahogany: {
      name: 'Mahogany Library',
      bg: 'bg-[#1b110a]',
      vignette:
        'radial-gradient(ellipse at 50% 35%, rgba(255,220,165,0.22) 0%, rgba(43,24,13,0.65) 65%, rgba(12,6,2,0.98) 100%)',
    },
    midnight: {
      name: 'Midnight Study',
      bg: 'bg-[#090a0f]',
      vignette:
        'radial-gradient(ellipse at 50% 32%, rgba(140,170,225,0.18) 0%, rgba(14,16,24,0.7) 65%, rgba(4,5,8,0.99) 100%)',
    },
    oak: {
      name: 'Warm Oak Desk',
      bg: 'bg-[#2e1f13]',
      vignette:
        'radial-gradient(ellipse at 50% 32%, rgba(255,235,185,0.28) 0%, rgba(68,45,25,0.65) 65%, rgba(22,12,6,0.98) 100%)',
    },
    minimal: {
      name: 'Parchment Studio',
      bg: 'bg-[#e4dcce]',
      vignette:
        'radial-gradient(ellipse at 50% 35%, rgba(255,255,255,0.55) 0%, rgba(210,195,175,0.45) 65%, rgba(150,130,110,0.5) 100%)',
    },
  };

  const cycleDeskMode = () => {
    const modes: Array<'mahogany' | 'midnight' | 'oak' | 'minimal'> = [
      'mahogany',
      'midnight',
      'oak',
      'minimal',
    ];
    const nextIdx = (modes.indexOf(deskMode) + 1) % modes.length;
    setDeskMode(modes[nextIdx] ?? 'mahogany');
  };

  // Render a single slot (0..totalSlots-1) lazily — ONLY 2 to 4 slots ever exist in DOM!
  const renderSlot = useCallback(
    (slotIndex: number, isLeftOverride?: boolean) => {
      if (slotIndex <= 0) {
        return <InsideCoverPage title={cleanTitle} author={author} theme={theme} />;
      }
      if (slotIndex === totalSlots - 1) {
        return <InsideBackCoverPage title={cleanTitle} theme={theme} />;
      }
      if (needsBlankLeaf && slotIndex === totalSlots - 2) {
        return <BlankEndPage theme={theme} isLeft={isLeftOverride ?? true} />;
      }

      const pageNum = slotIndex;
      const isLeft = isLeftOverride ?? pageNum % 2 === 0;

      if (pdfDoc) {
        return (
          <FlipPdfPage
            key={`pdf-slot-${pageNum}`}
            pageNumber={pageNum}
            pdfDoc={pdfDoc}
            pdfCache={pdfCacheRef.current}
            theme={theme}
            totalPages={effectiveTotalPages}
            isLeftPage={isLeft}
            isMobile={isMobile}
            targetWidth={bookDimensions.width}
            targetHeight={bookDimensions.height}
          />
        );
      }

      const p = pages[pageNum - 1];
      return (
        <SoftPage
          key={`soft-slot-${pageNum}`}
          pageNumber={pageNum}
          total={effectiveTotalPages}
          theme={theme}
          content={p?.content}
          title={cleanTitle}
          chapterTitle={p?.chapterTitle}
          isLeftPage={isLeft}
        />
      );
    },
    [
      author,
      bookDimensions.height,
      bookDimensions.width,
      cleanTitle,
      effectiveTotalPages,
      isMobile,
      needsBlankLeaf,
      pages,
      pdfDoc,
      theme,
      totalSlots,
    ],
  );

  // Dynamic page block thickness (GPU scaleX ratio — never changes outer hardcover geometry)
  const readingRatio = effectiveTotalPages > 1 ? (currentPage - 1) / (effectiveTotalPages - 1) : 0;
  const leftStackScale = Math.max(0.2, Math.min(1, 0.2 + readingRatio * 0.8));
  const rightStackScale = Math.max(0.2, Math.min(1, 1 - readingRatio * 0.8));

  const activeDesk = deskThemes[deskMode];

  // Determine static underlay slots & optional 3D flipping leaf slots
  const displaySpread = animState ? animState.fromSpread : spread;
  const leftSlot = isMobile
    ? displaySpread
    : animState?.direction === 'prev'
      ? animState.toSpread * 2
      : displaySpread * 2;
  const rightSlot = isMobile
    ? displaySpread
    : animState?.direction === 'next'
      ? animState.toSpread * 2 + 1
      : displaySpread * 2 + 1;

  const totalBookWidth = isMobile ? bookDimensions.width : bookDimensions.width * 2;
  const leafTransform = useMemo(() => {
    if (!animState || animState.phase === 'dragging') return undefined;
    if (isMobile) {
      if (animState.direction === 'next') {
        return animState.phase === 'prepare' ? 'rotateY(0deg)' : 'rotateY(-110deg)';
      }
      return animState.phase === 'prepare' ? 'rotateY(-110deg)' : 'rotateY(0deg)';
    }
    if (animState.direction === 'next') {
      return animState.phase === 'prepare' ? 'rotateY(0deg)' : 'rotateY(-180deg)';
    }
    return animState.phase === 'prepare' ? 'rotateY(0deg)' : 'rotateY(180deg)';
  }, [animState, isMobile]);

  const leafOpacity = useMemo(() => {
    if (!isMobile || !animState || animState.phase === 'dragging') return 1;
    if (animState.direction === 'next') {
      return animState.phase === 'prepare' ? 1 : 0.15;
    }
    return animState.phase === 'prepare' ? 0.15 : 1;
  }, [animState, isMobile]);

  return (
    <div
      ref={stageRef}
      className={`relative w-full h-full flex items-center justify-center p-0 overflow-hidden select-none transition-colors duration-300 ${activeDesk.bg}`}
    >
      {/* Ambient Reading Lamp Vignette Lighting over the Desk */}
      <div
        className="absolute inset-0 pointer-events-none z-0"
        style={{
          backgroundImage: activeDesk.vignette,
        }}
      />

      {/* Top Floating Mini-Bar (Ambiance, Ribbon, Sound, Fullscreen) */}
      <div className="absolute top-2.5 right-4 z-40 flex items-center gap-1.5 bg-black/80 px-3.5 py-1 rounded-full border border-white/10 text-amber-100 shadow-xl">
        <button
          type="button"
          onClick={cycleDeskMode}
          className="p-1.5 rounded-full text-neutral-300 hover:text-amber-200 transition-colors flex items-center gap-1.5 cursor-pointer"
          title={`Desk: ${activeDesk.name} (Click to change)`}
          aria-label="Change Ambiance"
        >
          <Palette className="w-3.5 h-3.5" />
          <span className="hidden md:inline text-[10px] font-serif tracking-wide text-amber-200/90">
            {activeDesk.name}
          </span>
        </button>
        <div className="w-px h-3.5 bg-white/20" />
        <button
          type="button"
          onClick={() => setShowRibbon(!showRibbon)}
          className={`p-1.5 rounded-full transition-colors cursor-pointer ${
            showRibbon ? 'text-rose-400' : 'text-neutral-400 hover:text-white'
          }`}
          title={showRibbon ? 'Hide Bookmark Ribbon' : 'Show Bookmark Ribbon'}
          aria-label={showRibbon ? 'Hide Ribbon' : 'Show Ribbon'}
        >
          <Bookmark className="w-3.5 h-3.5 fill-current" />
        </button>
        <div className="w-px h-3.5 bg-white/20" />
        <button
          type="button"
          onClick={() => setSoundEnabled(!soundEnabled)}
          className="p-1.5 rounded-full text-neutral-300 hover:text-white transition-colors cursor-pointer"
          title={soundEnabled ? 'Mute page flip sound' : 'Enable page flip sound'}
          aria-label={soundEnabled ? 'Mute sound' : 'Enable sound'}
        >
          {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
        </button>
        <button
          type="button"
          onClick={toggleFullscreen}
          className="p-1.5 rounded-full text-neutral-300 hover:text-white transition-colors cursor-pointer"
          title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
          aria-label={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
        >
          {isFullscreen ? (
            <Minimize2 className="w-3.5 h-3.5" />
          ) : (
            <Maximize2 className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      {/* Stage-Anchored Left Navigation Button */}
      <button
        type="button"
        onClick={flipPrev}
        disabled={spread <= 0 && !animState}
        className="hidden md:flex absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 z-40 p-2.5 sm:p-3 rounded-full bg-black/75 hover:bg-black/95 disabled:opacity-35 text-amber-200 border border-amber-400/40 shadow-xl transition-transform hover:scale-110 active:scale-95 cursor-pointer"
        title="Previous Page (or click/drag left page)"
        aria-label="Previous Page"
      >
        <ChevronLeft className="w-5 h-5" />
      </button>

      {/* Stage-Anchored Right Navigation Button */}
      <button
        type="button"
        onClick={flipNext}
        disabled={spread >= maxSpread && !animState}
        className="hidden md:flex absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 z-40 p-2.5 sm:p-3 rounded-full bg-black/75 hover:bg-black/95 disabled:opacity-35 text-amber-200 border border-amber-400/40 shadow-xl transition-transform hover:scale-110 active:scale-95 cursor-pointer"
        title="Next Page (or click/drag right page)"
        aria-label="Next Page"
      >
        <ChevronRight className="w-5 h-5" />
      </button>

      {/* 3D Realistic Open Book Structure (Static Hardcover + GPU Stacks + 3D Leaf) */}
      <div className="relative flex items-center justify-center z-10">
        {/* 1. Outer Hardcover Casing Boards (fixed geometry -> zero shadow repaint!) */}
        <div
          className="absolute pointer-events-none z-0 rounded-lg border border-amber-950/70"
          style={{
            top: isMobile ? '-6px' : '-8px',
            bottom: isMobile ? '-6px' : '-8px',
            left: isMobile ? '-6px' : '-22px',
            right: isMobile ? '-6px' : '-22px',
            background:
              'linear-gradient(135deg, #2b180d 0%, #3d2415 35%, #221208 70%, #150a04 100%)',
            boxShadow:
              'inset 0 1px 2px rgba(255,255,255,0.18), inset 0 -3px 6px rgba(0,0,0,0.9), 0 24px 45px rgba(0,0,0,0.72)',
          }}
        >
          <div className="absolute inset-1.5 border border-amber-500/25 rounded-md pointer-events-none" />
          <div className="absolute top-0 left-0 w-5 h-5 border-t-2 border-l-2 border-amber-400/50 rounded-tl-sm pointer-events-none bg-gradient-to-br from-amber-300/25 to-transparent" />
          <div className="absolute top-0 right-0 w-5 h-5 border-t-2 border-r-2 border-amber-400/50 rounded-tr-sm pointer-events-none bg-gradient-to-bl from-amber-300/25 to-transparent" />
          <div className="absolute bottom-0 left-0 w-5 h-5 border-b-2 border-l-2 border-amber-400/50 rounded-bl-sm pointer-events-none bg-gradient-to-tr from-amber-300/25 to-transparent" />
          <div className="absolute bottom-0 right-0 w-5 h-5 border-b-2 border-r-2 border-amber-400/50 rounded-br-sm pointer-events-none bg-gradient-to-tl from-amber-300/25 to-transparent" />
        </div>

        {/* 2. Left Page-Block Depth (GPU transform scaleX) */}
        {!isMobile && (
          <div
            className="absolute top-1.5 bottom-1.5 pointer-events-none z-0 rounded-l-xs transition-transform duration-300"
            style={{
              left: '-16px',
              width: '16px',
              transformOrigin: 'right center',
              transform: `scaleX(${leftStackScale})`,
              background:
                'repeating-linear-gradient(to right, #ece3cf 0px, #e2d6be 1px, #f5ecd8 2px, #ddd0b5 3px)',
              boxShadow: 'inset 2px 0 3px rgba(0,0,0,0.35), -2px 0 4px rgba(0,0,0,0.25)',
            }}
          />
        )}

        {/* 3. Right Page-Block Depth (GPU transform scaleX) */}
        {!isMobile && (
          <div
            className="absolute top-1.5 bottom-1.5 pointer-events-none z-0 rounded-r-xs transition-transform duration-300"
            style={{
              right: '-16px',
              width: '16px',
              transformOrigin: 'left center',
              transform: `scaleX(${rightStackScale})`,
              background:
                'repeating-linear-gradient(to left, #ece3cf 0px, #e2d6be 1px, #f5ecd8 2px, #ddd0b5 3px)',
              boxShadow: 'inset -2px 0 3px rgba(0,0,0,0.35), 2px 0 4px rgba(0,0,0,0.25)',
            }}
          />
        )}

        {/* 4. Bottom Page-Block Ledge */}
        <div
          className="absolute left-1 right-1 -bottom-2 sm:-bottom-2.5 h-2.5 pointer-events-none z-0 rounded-b-xs"
          style={{
            background:
              'repeating-linear-gradient(to bottom, #ded2b9 0px, #ede2cb 1px, #d5c8ad 2px)',
            boxShadow: '0 3px 6px rgba(0,0,0,0.4)',
          }}
        />

        {/* 5. Top Woven Silk Endband / Headband */}
        {!isMobile && (
          <div
            className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-10 h-2.5 rounded-t-xs pointer-events-none z-30"
            style={{
              background:
                'repeating-linear-gradient(90deg, #8b1e28 0px, #8b1e28 3px, #e2a84b 3px, #e2a84b 6px)',
              boxShadow: '0 -1px 3px rgba(0,0,0,0.5)',
            }}
          />
        )}

        {/* 6. Bottom Woven Silk Endband / Tailband */}
        {!isMobile && (
          <div
            className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-10 h-2.5 rounded-b-xs pointer-events-none z-30"
            style={{
              background:
                'repeating-linear-gradient(90deg, #8b1e28 0px, #8b1e28 3px, #e2a84b 3px, #e2a84b 6px)',
              boxShadow: '0 1px 3px rgba(0,0,0,0.5)',
            }}
          />
        )}

        {/* 7. Center Book Spine Seam & Stitched Binding */}
        {!isMobile && (
          <div
            className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-5 pointer-events-none z-30"
            style={{
              background:
                'linear-gradient(to right, rgba(0,0,0,0.3) 0%, rgba(0,0,0,0.85) 50%, rgba(0,0,0,0.3) 100%)',
            }}
          >
            <div className="absolute top-8 left-1/2 -translate-x-1/2 w-1 h-1.5 rounded-full bg-amber-100/40 shadow-xs" />
            <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-1 h-1.5 rounded-full bg-amber-100/35 shadow-xs" />
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 w-1 h-1.5 rounded-full bg-amber-100/40 shadow-xs" />
            <div className="absolute top-3/4 left-1/2 -translate-x-1/2 w-1 h-1.5 rounded-full bg-amber-100/35 shadow-xs" />
            <div className="absolute bottom-8 left-1/2 -translate-x-1/2 w-1 h-1.5 rounded-full bg-amber-100/40 shadow-xs" />
          </div>
        )}

        {/* 8. Satin Bookmark Ribbon */}
        {!isMobile && showRibbon && (
          <div
            className="absolute top-0 left-[53%] w-3.5 pointer-events-none z-30"
            style={{ height: '75%' }}
          >
            <div
              className="w-full h-full relative"
              style={{
                background:
                  'linear-gradient(to right, #6b0f16 0%, #a81c25 35%, #e63946 60%, #85131b 100%)',
                clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% calc(100% - 12px), 0 100%)',
              }}
            >
              <div className="absolute inset-y-0 left-1 w-0.5 bg-white/25 pointer-events-none" />
            </div>
          </div>
        )}

        {/* 9. GPU-Composited 3D Open Spread Viewport (ONLY active pages mounted) */}
        <div
          ref={bookFrameRef}
          onPointerDown={handleBookPointerDown}
          onPointerMove={handleBookPointerMove}
          onPointerUp={handleBookPointerUp}
          onPointerCancel={() => {
            dragRef.current = null;
            setAnimState(null);
          }}
          className="relative z-10 overflow-visible rounded-xs cursor-pointer"
          style={{
            width: `${totalBookWidth}px`,
            height: `${bookDimensions.height}px`,
            perspective: '2400px',
            touchAction: 'pan-y',
          }}
        >
          {isMobile ? (
            <>
              {/* Static Underlay Page */}
              <div className="absolute inset-0 overflow-hidden rounded-xs">
                {renderSlot(
                  animState
                    ? animState.direction === 'next'
                      ? animState.toSpread
                      : animState.fromSpread
                    : displaySpread,
                  false,
                )}
              </div>

              {/* Mobile Flipping 3D Leaf */}
              {animState && (
                <div
                  ref={leafRef}
                  className="absolute inset-0 pointer-events-none z-20"
                  style={{
                    transformOrigin: 'left center',
                    transformStyle: 'preserve-3d',
                    willChange: 'transform, opacity',
                    transform: leafTransform,
                    opacity: leafOpacity,
                    transition:
                      animState.phase === 'animating'
                        ? 'transform 340ms cubic-bezier(0.22, 0.61, 0.36, 1), opacity 340ms ease'
                        : 'none',
                  }}
                >
                  <div
                    className="absolute inset-0 overflow-hidden rounded-xs shadow-2xl"
                    style={{ backfaceVisibility: 'hidden' }}
                  >
                    {renderSlot(
                      animState.direction === 'next' ? animState.fromSpread : animState.toSpread,
                      false,
                    )}
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              {/* Desktop Static Left Half */}
              <div
                className="absolute top-0 bottom-0 left-0 overflow-hidden rounded-l-xs"
                style={{ width: `${bookDimensions.width}px` }}
              >
                {renderSlot(leftSlot, true)}
              </div>

              {/* Desktop Static Right Half */}
              <div
                className="absolute top-0 bottom-0 right-0 overflow-hidden rounded-r-xs"
                style={{ width: `${bookDimensions.width}px` }}
              >
                {renderSlot(rightSlot, false)}
              </div>

              {/* Desktop True 3D Two-Sided Turning Leaf (GPU transform only) */}
              {animState && (
                <div
                  ref={leafRef}
                  className="absolute top-0 bottom-0 pointer-events-none z-20"
                  style={{
                    width: `${bookDimensions.width}px`,
                    left: animState.direction === 'next' ? `${bookDimensions.width}px` : '0px',
                    transformOrigin:
                      animState.direction === 'next' ? 'left center' : 'right center',
                    transformStyle: 'preserve-3d',
                    willChange: 'transform',
                    transform: leafTransform,
                    transition:
                      animState.phase === 'animating'
                        ? 'transform 360ms cubic-bezier(0.22, 0.61, 0.36, 1)'
                        : 'none',
                  }}
                >
                  {/* Front Side of Turning Leaf */}
                  <div
                    className="absolute inset-0 overflow-hidden rounded-xs"
                    style={{
                      backfaceVisibility: 'hidden',
                      WebkitBackfaceVisibility: 'hidden',
                      boxShadow: '0 8px 28px rgba(0,0,0,0.35)',
                    }}
                  >
                    {animState.direction === 'next'
                      ? renderSlot(animState.fromSpread * 2 + 1, false)
                      : renderSlot(animState.fromSpread * 2, true)}
                  </div>

                  {/* Back Side of Turning Leaf (Shown after 90deg rotation) */}
                  <div
                    className="absolute inset-0 overflow-hidden rounded-xs"
                    style={{
                      backfaceVisibility: 'hidden',
                      WebkitBackfaceVisibility: 'hidden',
                      transform: 'rotateY(180deg)',
                      boxShadow: '0 8px 28px rgba(0,0,0,0.35)',
                    }}
                  >
                    {animState.direction === 'next'
                      ? renderSlot(animState.toSpread * 2, true)
                      : renderSlot(animState.toSpread * 2 + 1, false)}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Subtle Gesture Hint Overlay at Bottom */}
      <p className="absolute bottom-1.5 left-1/2 -translate-x-1/2 z-30 pointer-events-none text-[10px] font-serif tracking-widest text-amber-200/60 uppercase text-center bg-black/65 py-0.5 px-3 rounded-full border border-white/5 truncate max-w-[90vw]">
        ❖ Turn pages with Arrow Keys (← / →) or by clicking/dragging pages ❖
      </p>
    </div>
  );
};
