import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ALL_MISSIONS } from '../data/missions';
import { getLessonGuide } from '../data/lessonGuides';
import { glossary } from '../data/glossary';
import { rich } from './LessonTerms';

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
    for (const points of [guide.guidePoints, guide.solutionPoints]) {
      const text = points.flatMap(point => [point.lead, ...(point.details ?? [])]).join(' ');
      expect(render(text)).toContain('data-term');
      expect(text).not.toMatch(/\b(city|cities|buildings)\b/i);
    }
  });
});
