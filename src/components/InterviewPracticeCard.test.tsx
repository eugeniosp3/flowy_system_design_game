import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ALL_MISSIONS } from '../data/missions';
import {
  CHALLENGE_INTERVIEW_PRACTICE_BY_ID,
  SANDBOX_INTERVIEW_PRACTICE,
  getInterviewPracticeForMission,
} from '../data/interviewPractice';
import { createInitialSimulationState } from '../engine/simulation';
import { InterviewPracticeCard } from './InterviewPracticeCard';
import { InterviewDebriefModal } from './InterviewDebriefModal';

function decodeHtmlEntities(html: string): string {
  return html
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'");
}

describe('InterviewPracticeCard & InterviewDebriefModal integration', () => {
  it('hides worked answer, concrete spec, and trade-off by default until revealed', () => {
    const drill = CHALLENGE_INTERVIEW_PRACTICE_BY_ID.L2;
    const html = renderToStaticMarkup(<InterviewPracticeCard drill={drill} />);
    const text = decodeHtmlEntities(html);

    expect(text).toContain('Think-Before-Reveal Drill');
    expect(text).toContain(drill.focusLabel);
    expect(text).toContain('02/14');
    expect(text).toContain(drill.productAction);
    expect(text).toContain(drill.prompt);
    expect(text).toContain('Reveal Worked Answer');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('<textarea');

    // Nothing from the worked answer should leak before the learner clicks Reveal
    expect(text).not.toContain(drill.workedAnswer);
    expect(text).not.toContain(drill.concreteSpec);
    expect(text).not.toContain(drill.tradeoff);
    expect(html).not.toContain('>Worked Answer<');
    expect(text).not.toContain('Key Trade-Off');
  });

  it('reveals concrete spec, worked answer, and explicit trade-off when expanded', () => {
    const drill = CHALLENGE_INTERVIEW_PRACTICE_BY_ID['boss-stripe'];
    const html = renderToStaticMarkup(
      <InterviewPracticeCard drill={drill} defaultRevealed={true} />,
    );
    const text = decodeHtmlEntities(html);

    expect(text).toContain('13/14');
    expect(text).toContain('Hide Worked Answer');
    expect(html).toContain('aria-expanded="true"');
    expect(text).toContain(drill.concreteSpec);
    expect(text).toContain(drill.workedAnswer);
    expect(text).toContain(drill.tradeoff);
    expect(text).toContain('Key Trade-Off');

    // Verify ARIA & label-for wiring matches element IDs
    const labelledBy = html.match(/aria-labelledby="([^"]+)"/)?.[1];
    expect(labelledBy).toBeTruthy();
    expect(html).toContain(`<h3 id="${labelledBy}"`);

    const labelFor = html.match(/<label for="([^"]+)"/)?.[1];
    expect(labelFor).toBeTruthy();
    expect(html).toContain(`<textarea id="${labelFor}"`);

    const controlsId = html.match(/aria-controls="([^"]+)"/)?.[1];
    expect(controlsId).toBeTruthy();
    expect(html).toContain(`id="${controlsId}"`);
  });

  it('uses LAB badge for sandbox and preserves theme-safe and mobile-safe classes', () => {
    const html = renderToStaticMarkup(
      <InterviewPracticeCard drill={SANDBOX_INTERVIEW_PRACTICE} defaultRevealed={true} />,
    );
    const text = decodeHtmlEntities(html);

    expect(text).toContain('LAB');
    // Theme-safe semantic classes only (never dark-only text-volt or raw hex colors)
    expect(html).toContain('bg-card');
    expect(html).toContain('bg-panel');
    expect(html).toContain('text-volt-ink');
    expect(html).not.toMatch(/text-volt(?![-\w])/);
    expect(html).not.toMatch(/#[0-9a-fA-F]{3,6}/);

    // Mobile-friendly tap targets & wrapping
    expect(html).toContain('min-h-[40px]');
    expect(html).toContain('flex-wrap');
    expect(html).toContain('overflow-x-auto');
    expect(html).toContain('break-words');
  });

  it('renders mission-specific think-before-reveal drill in InterviewDebriefModal across all 14 challenges and sandbox without spoiling answers', () => {
    for (const mission of ALL_MISSIONS) {
      const drill = getInterviewPracticeForMission(mission.id);
      expect(drill, `Expected drill for ${mission.id}`).not.toBeNull();

      const simState = createInitialSimulationState(mission, 'aws', false);
      const html = renderToStaticMarkup(
        <InterviewDebriefModal
          mission={mission}
          state={simState}
          onClose={() => {}}
          onChangeCloud={() => {}}
        />,
      );
      const text = decodeHtmlEntities(html);

      expect(text).toContain('Think-Before-Reveal Drill');
      expect(text).toContain(drill!.focusLabel);
      expect(text).toContain(drill!.productAction);
      expect(text).toContain(drill!.prompt);
      expect(text).not.toContain(drill!.workedAnswer);
      expect(text).not.toContain(drill!.concreteSpec);

      // Existing follow-up probe answers also stay collapsed until learner taps
      for (const probe of mission.staffProbes) {
        expect(text).toContain(probe.question);
        expect(text).not.toContain(probe.staffAnswer);
      }
    }
  });
});
