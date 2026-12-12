import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ALL_MISSIONS } from '../data/missions';
import { getLessonGuide } from '../data/lessonGuides';
import { glossary } from '../data/glossary';
import { computeLessonTipPosition, rich } from './LessonTerms';

const render = (text: string) => renderToStaticMarkup(<p>{rich(text)}</p>);

describe('Lesson definitions', () => {
  it('keeps emphasis and selects the longest phrase once per passage', () => {
    const html = render('**DNS Lookup** uses DNS. Read replicas handle reads.');
    expect(html).toContain('<strong');
    expect(html).toContain('data-term="dns lookup"');
    expect(html).not.toContain('data-term="dns"');
    expect(html).toContain('data-term="read replicas"');
    expect(html).toContain('aria-description=');
    expect(html).toContain('Example:');
    expect(html.replace(/<[^>]+>/g, '')).toBe('DNS Lookup uses DNS. Read replicas handle reads.');
    expect(render('thread writer requested')).not.toContain('data-term');
  });

  it('provides a short meaning and example for each recognized term', () => {
    for (const [alias, definition] of glossary) {
      expect(render(alias)).toContain(`data-term="${alias.replaceAll('&', '&amp;')}"`);
      for (const value of [definition.meaning, definition.example]) {
        expect(value.length).toBeGreaterThan(10);
        expect(value.length).toBeLessThan(140);
      }
    }
  });

  it.each(ALL_MISSIONS)('includes help in the lesson and solution for $id', mission => {
    const guide = getLessonGuide(mission.id);
    expect(guide.labProcedure.length).toBeGreaterThanOrEqual(3);
    expect(guide.configConsiderations.length).toBeGreaterThanOrEqual(2);
    const procedureText = [
      ...guide.labProcedure,
      ...guide.configConsiderations.map(item => `${item.setting} ${item.consideration}`),
    ].join(' ');
    expect(render(procedureText)).toContain('data-term');
    expect(procedureText).not.toMatch(/\b(city|cities|buildings)\b/i);
    for (const points of [guide.guidePoints, guide.solutionPoints]) {
      const text = points.flatMap(point => [point.lead, ...(point.details ?? [])]).join(' ');
      expect(render(text)).toContain('data-term');
      expect(text).not.toMatch(/\b(city|cities|buildings)\b/i);
    }
  });

  it('positions the glossary tooltip directly below the hovered word when space allows', () => {
    const pos = computeLessonTipPosition(
      { left: 160, top: 200, right: 240, bottom: 222, width: 80, height: 22 },
      { width: 320, height: 140 },
      { width: 1280, height: 800 },
    );

    expect(pos.placement).toBe('bottom');
    expect(pos.top).toBe(232);
    expect(pos.left).toBe(40);
    expect(pos.arrowLeft).toBe(160);
  });

  it('flips the tooltip above the hovered word when near the bottom of the viewport', () => {
    const pos = computeLessonTipPosition(
      { left: 140, top: 700, right: 220, bottom: 722, width: 80, height: 22 },
      { width: 300, height: 150 },
      { width: 1280, height: 800 },
    );

    expect(pos.placement).toBe('top');
    expect(pos.top).toBe(540);
    expect(pos.left).toBe(30);
    expect(pos.arrowLeft).toBe(150);
  });

  it('clamps horizontally inside left and right margins including 344px foldable cover screens', () => {
    const nearLeft = computeLessonTipPosition(
      { left: 20, top: 180, right: 70, bottom: 200, width: 50, height: 20 },
      { width: 320, height: 140 },
      { width: 1280, height: 800 },
    );
    expect(nearLeft.left).toBe(12);
    expect(nearLeft.arrowLeft).toBe(33);

    const foldCover = computeLessonTipPosition(
      { left: 270, top: 240, right: 330, bottom: 260, width: 60, height: 20 },
      { width: 320, height: 140 },
      { width: 344, height: 820 },
    );
    expect(foldCover.left).toBe(12);
    expect(foldCover.left + 320).toBeLessThanOrEqual(344 - 12);
    expect(foldCover.arrowLeft).toBe(288);
  });

  it('keeps the tooltip vertically clamped on very short viewports', () => {
    const pos = computeLessonTipPosition(
      { left: 100, top: 120, right: 180, bottom: 140, width: 80, height: 20 },
      { width: 300, height: 160 },
      { width: 640, height: 260 },
    );

    expect(pos.top).toBeGreaterThanOrEqual(12);
    expect(pos.top + 160).toBeLessThanOrEqual(260 - 12);
  });
});
