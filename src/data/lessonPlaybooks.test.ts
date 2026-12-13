/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import { ALL_MISSIONS } from './missions';
import {
  ALL_LESSON_PLAYBOOKS,
  getLessonPlaybook,
  getLessonPlaybookPdfUrl,
} from './lessonPlaybooks';

const RAW_PDFS = import.meta.glob<string>('../../public/guides/*.pdf', {
  query: '?raw',
  import: 'default',
  eager: true,
});

function countPdfPages(raw: string): number {
  const matches = raw.match(/\/Type\s*\/Page\b/g);
  return matches ? matches.length : 0;
}

describe('Lesson 3-page operational study playbook PDFs', () => {
  it('provides a complete operational playbook with ASCII anatomy, reality check, rules of thumb, and 3-page PDF for every mission', () => {
    expect(ALL_LESSON_PLAYBOOKS).toHaveLength(ALL_MISSIONS.length);

    for (const mission of ALL_MISSIONS) {
      const pb = getLessonPlaybook(mission.id);
      expect(pb.missionId).toBe(mission.id);
      expect(pb.topologyDiagram.trim().split('\n').length).toBeGreaterThanOrEqual(3);
      expect(pb.realWorldSnippet.title.length).toBeGreaterThan(4);
      expect(pb.realWorldSnippet.code.trim().split('\n').length).toBeGreaterThanOrEqual(4);
      expect(pb.simulatorVsProd.boardShows.length).toBeGreaterThan(20);
      expect(pb.simulatorVsProd.prodReality.length).toBeGreaterThan(20);
      expect(pb.simulatorVsProd.biggestCaveat.length).toBeGreaterThan(20);
      expect(pb.straightAnswer.length).toBeGreaterThanOrEqual(3);
      expect(pb.operationalSteps.length).toBeGreaterThanOrEqual(5);
      expect(pb.tradeoffTable.length).toBeGreaterThanOrEqual(4);
      expect(pb.capacityMath.length).toBeGreaterThanOrEqual(3);
      expect(pb.rulesOfThumb.length).toBeGreaterThanOrEqual(4);
      expect(pb.scaleBoundaries.length).toBeGreaterThanOrEqual(3);
      expect(pb.failureModes.length).toBeGreaterThanOrEqual(3);
      expect(pb.interviewQA.length).toBeGreaterThanOrEqual(4);
      expect(pb.interviewSoundbite.length).toBeGreaterThan(40);

      const url = getLessonPlaybookPdfUrl(mission.id);
      expect(url).toBe(`/guides/${pb.pdfFilename}`);

      const pdfKey = `../../public/guides/${pb.pdfFilename}`;
      const rawPdf = RAW_PDFS[pdfKey];
      expect(rawPdf, `Missing PDF: ${pb.pdfFilename}`).toBeDefined();
      expect(rawPdf.startsWith('%PDF')).toBe(true);
      expect(countPdfPages(rawPdf), `${pb.pdfFilename} should be exactly 3 pages`).toBe(3);

      // Keep plain-English non-city tone consistent across all playbooks
      const fullText = JSON.stringify(pb);
      expect(fullText).not.toMatch(/\b(city|cities|buildings)\b/i);
    }
  });

  it('directly covers shard router, per-shard replicas, zero-downtime migration, scatter-gather, and 5-trillion-row OLTP vs warehouse in Lesson 8', () => {
    const l8 = getLessonPlaybook('L8');
    const text = JSON.stringify(l8).toLowerCase();
    expect(text).toContain('shard router');
    expect(text).toContain('vitess');
    expect(text).toContain('citus');
    expect(text).toContain('dual-write');
    expect(text).toContain('scatter-gather');
    expect(text).toContain('replica');
    expect(text).toContain('trillion');
    expect(text).toContain('warehouse');
    expect(text).toContain('lakehouse');
  });
});
