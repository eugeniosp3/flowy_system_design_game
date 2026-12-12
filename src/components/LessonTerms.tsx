import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen } from 'lucide-react';
import { glossary, termPattern } from '../data/glossary';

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

export function LessonTerms({ children }: { children: ReactNode }) {
  const [active, setActive] = useState<HTMLButtonElement | null>(null);
  const definition = glossary.get(active?.dataset.term ?? '');

  useEffect(() => {
    if (!active) return;
    const close = () => setActive(null);
    const dismiss = (event: PointerEvent) => {
      if (termAt(event.target) !== active) close();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        close();
      }
    };
    window.addEventListener('keydown', escape, true);
    window.addEventListener('blur', close);
    document.addEventListener('pointerdown', dismiss, true);
    document.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('keydown', escape, true);
      window.removeEventListener('blur', close);
      document.removeEventListener('pointerdown', dismiss, true);
      document.removeEventListener('scroll', close, true);
    };
  }, [active]);

  return <div className="contents"
    onPointerOver={event => {
      if (event.pointerType !== 'touch') setActive(termAt(event.target));
    }}
    onPointerOut={event => {
      if (event.pointerType !== 'touch') setActive(null);
    }}
    onFocus={event => {
      if (event.target.matches(':focus-visible')) setActive(termAt(event.target));
    }}
    onBlur={() => setActive(null)}
    onClick={event => {
      const button = termAt(event.target);
      if (!button) return;
      const touch = 'pointerType' in event.nativeEvent && event.nativeEvent.pointerType === 'touch';
      setActive(current => touch && current === button ? null : button);
    }}>
    {children}
    {definition && createPortal(
      <div role="tooltip" data-lesson-tip="" className="pointer-events-none fixed right-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))] z-[100] w-[min(21rem,calc(100vw-1.5rem))] rounded-xl border border-line-strong bg-panel p-4 text-sm leading-relaxed text-ink-body shadow-[var(--t-shadow-panel)] sm:right-5 sm:bottom-5">
        <div className="mb-1 flex items-center gap-2 font-display text-base font-bold text-cyan">
          <BookOpen size={17} aria-hidden />{definition.name}
        </div>
        <p>{definition.meaning}</p>
        <p className="mt-2 border-t border-line pt-2"><span className="font-semibold text-ink">Example: </span>{definition.example}</p>
      </div>, document.body,
    )}
  </div>;
}
