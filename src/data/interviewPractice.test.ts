import { describe, expect, it } from 'vitest';
import { ALL_MISSIONS } from './missions';
import {
  CHALLENGE_INTERVIEW_PRACTICE_BY_ID,
  CHALLENGE_INTERVIEW_PRACTICE_LIST,
  REQUIRED_PRACTICE_SKILLS,
  SANDBOX_INTERVIEW_PRACTICE,
  TOTAL_PRACTICE_CHALLENGES,
  getInterviewPracticeForMission,
  type InterviewPracticeDrill,
  type InterviewPracticeSkill,
} from './interviewPractice';

const STOP_WORDS = new Set([
  'a',
  'an',
  'and',
  'are',
  'as',
  'at',
  'be',
  'by',
  'do',
  'for',
  'from',
  'how',
  'in',
  'into',
  'is',
  'it',
  'of',
  'on',
  'or',
  'that',
  'the',
  'their',
  'this',
  'to',
  'vs',
  'what',
  'when',
  'which',
  'while',
  'why',
  'with',
  'you',
  'your',
]);

function significantTokens(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .split(' ')
      .filter((token) => token.length >= 3 && !STOP_WORDS.has(token)),
  );
}

function jaccardSimilarity(a: string, b: string): number {
  const setA = significantTokens(a);
  const setB = significantTokens(b);
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) {
      intersection += 1;
    }
  }
  const union = setA.size + setB.size - intersection;
  return union > 0 ? intersection / union : 0;
}

function getDrillSkills(drill: InterviewPracticeDrill): InterviewPracticeSkill[] {
  return [drill.skill, ...(drill.secondarySkills ?? [])];
}

describe('Interview Practice Curriculum Data', () => {
  const campaignMissions = ALL_MISSIONS.filter((m) => m.act !== 'sandbox');

  it('covers all 14 campaign challenges in exact order with no missing or orphaned IDs', () => {
    expect(campaignMissions).toHaveLength(14);
    expect(TOTAL_PRACTICE_CHALLENGES).toBe(14);
    expect(CHALLENGE_INTERVIEW_PRACTICE_LIST).toHaveLength(14);
    expect(Object.keys(CHALLENGE_INTERVIEW_PRACTICE_BY_ID)).toHaveLength(14);

    campaignMissions.forEach((mission, index) => {
      const drill = getInterviewPracticeForMission(mission.id);
      expect(drill, `Missing practice drill for ${mission.id}`).not.toBeNull();
      expect(drill?.missionId).toBe(mission.id);
      expect(drill?.stepNumber).toBe(index + 1);
      expect(CHALLENGE_INTERVIEW_PRACTICE_LIST[index]?.missionId).toBe(mission.id);
    });
  });

  it('resolves the sandbox graduation drill and returns null for unknown IDs', () => {
    expect(getInterviewPracticeForMission('sandbox')).toEqual(SANDBOX_INTERVIEW_PRACTICE);
    expect(getInterviewPracticeForMission('unknown-mission')).toBeNull();
  });

  it('covers every required skill and progresses from requirements through staff decisions', () => {
    const coveredSkills = new Set<InterviewPracticeSkill>();
    for (const drill of CHALLENGE_INTERVIEW_PRACTICE_LIST) {
      for (const skill of getDrillSkills(drill)) {
        coveredSkills.add(skill);
      }
    }

    for (const requiredSkill of REQUIRED_PRACTICE_SKILLS) {
      expect(
        coveredSkills.has(requiredSkill),
        `Missing required interview skill: ${requiredSkill}`,
      ).toBe(true);
    }

    // Verify curriculum progression across acts:
    // Early foundations progress from requirements -> API -> schema/index -> storage math
    expect(CHALLENGE_INTERVIEW_PRACTICE_BY_ID.L1.skill).toBe('requirements');
    expect(CHALLENGE_INTERVIEW_PRACTICE_BY_ID.L2.skill).toBe('api');
    expect(CHALLENGE_INTERVIEW_PRACTICE_BY_ID.L3.skill).toBe('schema-index');
    expect(CHALLENGE_INTERVIEW_PRACTICE_BY_ID.L4.skill).toBe('storage-math');

    // Scale act introduces retries/idempotency, access/privacy, sharded storage math, and observability/recovery
    expect(getDrillSkills(CHALLENGE_INTERVIEW_PRACTICE_BY_ID.L6)).toContain('retry-idempotency');
    expect(getDrillSkills(CHALLENGE_INTERVIEW_PRACTICE_BY_ID.L7)).toContain('access-privacy');
    expect(getDrillSkills(CHALLENGE_INTERVIEW_PRACTICE_BY_ID.L8)).toContain('storage-math');
    expect(getDrillSkills(CHALLENGE_INTERVIEW_PRACTICE_BY_ID.L9)).toContain('observability');
    expect(getDrillSkills(CHALLENGE_INTERVIEW_PRACTICE_BY_ID.L9)).toContain('failure-recovery');

    // Staff boss missions all exercise staff-level decisions
    const bossMissions = campaignMissions.filter((m) => m.act === 'staff-boss');
    expect(bossMissions).toHaveLength(5);
    for (const boss of bossMissions) {
      const drill = CHALLENGE_INTERVIEW_PRACTICE_BY_ID[boss.id];
      expect(getDrillSkills(drill)).toContain('staff-decision');
    }
  });

  it('keeps every drill realistic, grounded in a product action, explicit on trade-offs, and compact', () => {
    const allDrills = [...CHALLENGE_INTERVIEW_PRACTICE_LIST, SANDBOX_INTERVIEW_PRACTICE];

    for (const drill of allDrills) {
      expect(drill.focusLabel.trim().length).toBeGreaterThanOrEqual(6);
      expect(drill.focusLabel.length).toBeLessThanOrEqual(40);

      expect(drill.productAction.trim().length).toBeGreaterThanOrEqual(30);
      expect(drill.productAction.length).toBeLessThanOrEqual(180);

      expect(drill.prompt.trim().endsWith('?')).toBe(true);
      expect(drill.prompt.length).toBeGreaterThanOrEqual(60);
      expect(drill.prompt.length).toBeLessThanOrEqual(290);

      expect(drill.thinkingPrompt.trim().length).toBeGreaterThanOrEqual(20);
      expect(drill.concreteSpec.trim().length).toBeGreaterThanOrEqual(20);
      expect(drill.concreteSpec.length).toBeLessThanOrEqual(125);

      expect(drill.workedAnswer.trim().length).toBeGreaterThanOrEqual(90);
      expect(drill.workedAnswer.length).toBeLessThanOrEqual(390);

      expect(drill.tradeoff.trim().length).toBeGreaterThanOrEqual(50);
      expect(drill.tradeoff.length).toBeLessThanOrEqual(240);
    }
  });

  it('avoids duplicates with existing mission staffProbes and across challenges', () => {
    const allDrills = [...CHALLENGE_INTERVIEW_PRACTICE_LIST, SANDBOX_INTERVIEW_PRACTICE];
    const allExistingQuestions = ALL_MISSIONS.flatMap((mission) =>
      mission.staffProbes.map((probe) => ({
        missionId: mission.id,
        question: probe.question,
      })),
    );

    for (const drill of allDrills) {
      const normalizedPrompt = drill.prompt.trim().toLowerCase();
      for (const existing of allExistingQuestions) {
        expect(normalizedPrompt).not.toBe(existing.question.trim().toLowerCase());
        const similarity = jaccardSimilarity(drill.prompt, existing.question);
        expect(
          similarity,
          `Drill ${drill.missionId} is too similar (${similarity.toFixed(2)}) to existing probe on ${existing.missionId}`,
        ).toBeLessThan(0.4);
      }
    }

    for (let i = 0; i < allDrills.length; i += 1) {
      for (let j = i + 1; j < allDrills.length; j += 1) {
        const promptOverlap = jaccardSimilarity(allDrills[i].prompt, allDrills[j].prompt);
        expect(
          promptOverlap,
          `Drills ${allDrills[i].missionId} and ${allDrills[j].missionId} overlap too closely`,
        ).toBeLessThan(0.4);
      }
    }
  });

  it('keeps storage and traffic capacity math internally consistent', () => {
    // L4: 260 req/s * 300 KB = 78 MB/s = 6.7392 TB/day; 10,000 * 1.5 MB * 365 = 5.475 TB/yr
    const l4DailyTb = (260 * 300 * 86_400) / 1_000_000_000;
    const l4YearlyTb = (10_000 * 1.5 * 365) / 1_000_000;
    expect(l4DailyTb).toBeCloseTo(6.74, 1);
    expect(l4YearlyTb).toBeCloseTo(5.48, 1);
    expect(CHALLENGE_INTERVIEW_PRACTICE_BY_ID.L4.concreteSpec).toContain('6.7 TB/day');
    expect(CHALLENGE_INTERVIEW_PRACTICE_BY_ID.L4.concreteSpec).toContain('5.5 TB/yr');

    // L8: 260 writes/s * 86,400 * 1.5 KB = 33.696 GB/day -> 12.299 TB/yr raw -> 36.9 TB/yr @ 3x
    const l8DailyGb = (260 * 86_400 * 1.5) / 1_000_000;
    const l8YearlyTb = (l8DailyGb * 365) / 1_000;
    expect(l8DailyGb).toBeCloseTo(33.7, 1);
    expect(l8YearlyTb).toBeCloseTo(12.3, 1);
    expect(l8YearlyTb * 3).toBeCloseTo(36.9, 0);
    expect(CHALLENGE_INTERVIEW_PRACTICE_BY_ID.L8.concreteSpec).toContain('12.3 TB/yr');
    expect(CHALLENGE_INTERVIEW_PRACTICE_BY_ID.L8.concreteSpec).toContain('37 TB');

    // B1: 1,000 hr/day * 4 GB/hr = 4 TB/day -> 1.46 PB/yr
    const b1YearlyPb = (1_000 * 4 * 365) / 1_000_000;
    expect(b1YearlyPb).toBeCloseTo(1.46, 2);
    expect(CHALLENGE_INTERVIEW_PRACTICE_BY_ID['boss-youtube'].concreteSpec).toContain('1.46 PB/yr');

    // Sandbox graduation exercise: 1M DAU * 20 req/day = 20M/day -> 231.48 avg -> 1,158 peak
    const sbAvg = (1_000_000 * 20) / 86_400;
    const sbPeak = Math.ceil(sbAvg * 5);
    expect(Math.round(sbAvg)).toBe(231);
    expect(sbPeak).toBe(1_158);
    expect(SANDBOX_INTERVIEW_PRACTICE.concreteSpec).toContain('1,158 peak req/s');
  });
});
