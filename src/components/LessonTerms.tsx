import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { BookOpen } from 'lucide-react';
import { glossary, termPattern } from '../data/glossary';

export interface RectLike {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface SizeLike {
  width: number;
  height: number;
}

export interface LessonTipPosition {
  left: number;
  top: number;
  placement: 'top' | 'bottom';
  arrowLeft: number;
}

const DEFAULT_MARGIN = 12;
const DEFAULT_GAP = 10;
const DEFAULT_ESTIMATED_MAX_WIDTH = 336;
const DEFAULT_ESTIMATED_HEIGHT = 148;
const ARROW_EDGE_INSET = 18;

export function computeLessonTipPosition(
  anchor: RectLike,
  tipSize: SizeLike,
  viewport: SizeLike,
  options?: { margin?: number; gap?: number },
): LessonTipPosition {
  const margin = options?.margin ?? DEFAULT_MARGIN;
  const gap = options?.gap ?? DEFAULT_GAP;
  const tipWidth = Math.max(0, tipSize.width);
  const tipHeight = Math.max(0, tipSize.height);

  const anchorCenterX = anchor.left + anchor.width / 2;
  const maxLeft = Math.max(margin, viewport.width - margin - tipWidth);
  const left = Math.min(Math.max(anchorCenterX - tipWidth / 2, margin), maxLeft);

  const belowTop = anchor.bottom + gap;
  const aboveTop = anchor.top - gap - tipHeight;
  const maxTop = Math.max(margin, viewport.height - margin - tipHeight);

  const fitsBelow = belowTop + tipHeight <= viewport.height - margin;
  const fitsAbove = aboveTop >= margin;

  let placement: 'top' | 'bottom';
  let top: number;

  if (fitsBelow) {
    placement = 'bottom';
    top = Math.max(margin, belowTop);
  } else if (fitsAbove) {
    placement = 'top';
    top = Math.min(aboveTop, maxTop);
  } else {
    const spaceBelow = viewport.height - margin - (anchor.bottom + gap);
    const spaceAbove = anchor.top - gap - margin;
    if (spaceBelow >= spaceAbove) {
      placement = 'bottom';
      top = Math.min(Math.max(belowTop, margin), maxTop);
    } else {
      placement = 'top';
      top = Math.min(Math.max(aboveTop, margin), maxTop);
    }
  }

  const maxArrow = Math.max(ARROW_EDGE_INSET, tipWidth - ARROW_EDGE_INSET);
  const arrowLeft = Math.min(Math.max(anchorCenterX - left, ARROW_EDGE_INSET), maxArrow);

  return {
    left: Math.round(left),
    top: Math.round(top),
    placement,
    arrowLeft: Math.round(arrowLeft),
  };
}

function pickAnchorRect(
  element: HTMLElement,
  pointer: { x: number; y: number } | null,
): RectLike {
  if (pointer && typeof element.getClientRects === 'function') {
    const rects = Array.from(element.getClientRects()).filter(
      rect => rect.width > 0 && rect.height > 0,
    );
    if (rects.length === 1) {
      return rects[0];
    }
    if (rects.length > 1) {
      let best = rects[0];
      let bestDistance = Number.POSITIVE_INFINITY;
      for (const rect of rects) {
        const dx =
          pointer.x < rect.left
            ? rect.left - pointer.x
            : pointer.x > rect.right
              ? pointer.x - rect.right
              : 0;
        const dy =
          pointer.y < rect.top
            ? rect.top - pointer.y
            : pointer.y > rect.bottom
              ? pointer.y - rect.bottom
              : 0;
        const distSq = dx * dx + dy * dy;
        if (distSq < bestDistance) {
          bestDistance = distSq;
          best = rect;
        }
      }
      return best;
    }
  }
  return element.getBoundingClientRect();
}

export function rich(text: string) {
  const seen = new Set<string>();
  return text.split('**').map((part, index) => {
    const content = part.split(termPattern).map((word, position) => {
      if (position % 2 === 0) return word;
      const key = word.toLowerCase();
      const entry = glossary.get(key);
      if (!entry || seen.has(entry.name)) return word;
      seen.add(entry.name);
      return <button type="button" key={position} data-term={key}
        aria-description={`${entry.meaning} Example: ${entry.example}`}
        className="lesson-term text-left underline decoration-dotted decoration-cyan underline-offset-4 hover:text-cyan focus-visible:text-cyan">
        {word}
      </button>;
    });
    return index % 2 ? <strong key={index} className="font-semibold text-ink">{content}</strong>
      : <Fragment key={index}>{content}</Fragment>;
  });
}

function termAt(target: EventTarget | null) {
  return target instanceof Element ? target.closest<HTMLButtonElement>('[data-term]') : null;
}

interface ActiveTermState {
  button: HTMLButtonElement;
  pointer: { x: number; y: number } | null;
}

interface MeasuredPositionState {
  button: HTMLButtonElement;
  pos: LessonTipPosition;
}

export function LessonTerms({ children }: { children: ReactNode }) {
  const [active, setActive] = useState<ActiveTermState | null>(null);
  const [measured, setMeasured] = useState<MeasuredPositionState | null>(null);
  const tipRef = useRef<HTMLDivElement | null>(null);
  const definition = glossary.get(active?.button.dataset.term ?? '');

  const computeForActive = useCallback(
    (current: ActiveTermState, tipEl: HTMLDivElement | null): LessonTipPosition => {
      const viewport = {
        width: typeof window !== 'undefined' ? window.innerWidth : 1280,
        height: typeof window !== 'undefined' ? window.innerHeight : 800,
      };
      const anchor = pickAnchorRect(current.button, current.pointer);
      const measuredRect = tipEl?.getBoundingClientRect();
      const tipSize: SizeLike =
        measuredRect && measuredRect.width > 0 && measuredRect.height > 0
          ? { width: measuredRect.width, height: measuredRect.height }
          : {
              width: Math.min(DEFAULT_ESTIMATED_MAX_WIDTH, Math.max(180, viewport.width - DEFAULT_MARGIN * 2)),
              height: DEFAULT_ESTIMATED_HEIGHT,
            };
      return computeLessonTipPosition(anchor, tipSize, viewport);
    },
    [],
  );

  useLayoutEffect(() => {
    if (!active || !definition) return;
    const nextPos = computeForActive(active, tipRef.current);
    setMeasured(prev => {
      if (
        prev &&
        prev.button === active.button &&
        prev.pos.left === nextPos.left &&
        prev.pos.top === nextPos.top &&
        prev.pos.placement === nextPos.placement &&
        prev.pos.arrowLeft === nextPos.arrowLeft
      ) {
        return prev;
      }
      return { button: active.button, pos: nextPos };
    });
  }, [active, definition, computeForActive]);

  useEffect(() => {
    if (!active) return;
    const close = () => setActive(null);
    const dismiss = (event: PointerEvent) => {
      if (termAt(event.target) !== active.button) close();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        close();
      }
    };
    const reposition = () => {
      if (!active.button.isConnected) {
        close();
        return;
      }
      setMeasured({
        button: active.button,
        pos: computeForActive(active, tipRef.current),
      });
    };
    window.addEventListener('keydown', escape, true);
    window.addEventListener('blur', close);
    window.addEventListener('resize', reposition);
    document.addEventListener('pointerdown', dismiss, true);
    document.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('keydown', escape, true);
      window.removeEventListener('blur', close);
      window.removeEventListener('resize', reposition);
      document.removeEventListener('pointerdown', dismiss, true);
      document.removeEventListener('scroll', close, true);
    };
  }, [active, computeForActive]);

  const activePosition =
    active && definition
      ? measured && measured.button === active.button
        ? measured.pos
        : computeForActive(active, null)
      : null;

  return <div className="contents"
    onPointerOver={event => {
      if (event.pointerType === 'touch') return;
      const button = termAt(event.target);
      setActive(
        button
          ? { button, pointer: { x: event.clientX, y: event.clientY } }
          : null,
      );
    }}
    onPointerOut={event => {
      if (event.pointerType === 'touch') return;
      if (!termAt(event.relatedTarget)) setActive(null);
    }}
    onFocus={event => {
      if (!event.target.matches(':focus-visible')) return;
      const button = termAt(event.target);
      setActive(button ? { button, pointer: null } : null);
    }}
    onBlur={() => setActive(null)}
    onClick={event => {
      const button = termAt(event.target);
      if (!button) return;
      const touch = 'pointerType' in event.nativeEvent && event.nativeEvent.pointerType === 'touch';
      const pointer =
        event.clientX > 0 || event.clientY > 0
          ? { x: event.clientX, y: event.clientY }
          : null;
      setActive(current => (touch && current?.button === button ? null : { button, pointer }));
    }}>
    {children}
    {definition && activePosition && createPortal(
      <div
        ref={tipRef}
        role="tooltip"
        data-lesson-tip=""
        data-placement={activePosition.placement}
        style={{
          left: `${activePosition.left}px`,
          top: `${activePosition.top}px`,
        }}
        className="pointer-events-none fixed z-[100] w-[min(21rem,calc(100vw-1.5rem))] rounded-xl border border-line-strong bg-panel p-4 text-sm leading-relaxed text-ink-body shadow-[var(--t-shadow-panel)]"
      >
        <span
          aria-hidden="true"
          style={{ left: `${activePosition.arrowLeft}px` }}
          className={`pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 rotate-45 bg-panel ${
            activePosition.placement === 'bottom'
              ? '-top-[6px] border-t border-l border-line-strong'
              : '-bottom-[6px] border-b border-r border-line-strong'
          }`}
        />
        <div className="mb-1 flex items-center gap-2 font-display text-base font-bold text-cyan">
          <BookOpen size={17} aria-hidden />{definition.name}
        </div>
        <p>{definition.meaning}</p>
        <p className="mt-2 border-t border-line pt-2"><span className="font-semibold text-ink">Example: </span>{definition.example}</p>
      </div>, document.body,
    )}
  </div>;
}
