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

describe('Lesson 2-page operational study PDFs & playbooks', () => {
  it('provides a complete operational playbook and 2-page PDF for every mission', () => {
    expect(ALL_LESSON_PLAYBOOKS).toHaveLength(ALL_MISSIONS.length);

    for (const mission of ALL_MISSIONS) {
      const pb = getLessonPlaybook(mission.id);
      expect(pb.missionId).toBe(mission.id);
      expect(pb.straightAnswer.length).toBeGreaterThanOrEqual(3);
      expect(pb.operationalSteps.length).toBeGreaterThanOrEqual(4);
      expect(pb.tradeoffTable.length).toBeGreaterThanOrEqual(3);
      expect(pb.scaleBoundaries.length).toBeGreaterThanOrEqual(3);
      expect(pb.failureModes.length).toBeGreaterThanOrEqual(3);
      expect(pb.interviewQA.length).toBeGreaterThanOrEqual(3);

      const url = getLessonPlaybookPdfUrl(mission.id);
      expect(url).toBe(`/guides/${pb.pdfFilename}`);

      const pdfKey = `../../public/guides/${pb.pdfFilename}`;
      const rawPdf = RAW_PDFS[pdfKey];
      expect(rawPdf, `Missing PDF: ${pb.pdfFilename}`).toBeDefined();
      expect(rawPdf.startsWith('%PDF')).toBe(true);
      expect(countPdfPages(rawPdf), `${pb.pdfFilename} should be exactly 2 pages`).toBe(2);

      // Keep plain-English non-city tone consistent across all playbooks
      const fullText = JSON.stringify(pb);
      expect(fullText).not.toMatch(/\b(city|cities|buildings)\b/i);
    }
  });

  it('directly covers sharding migration, shard replicas, and 5-trillion-row OLTP vs warehouse in Lesson 8', () => {
    const l8 = getLessonPlaybook('L8');
    const text = JSON.stringify(l8).toLowerCase();
    expect(text).toContain('dual-write');
    expect(text).toContain('vitess');
    expect(text).toContain('read replica');
    expect(text).toContain('trillion');
    expect(text).toContain('warehouse');
    expect(text).toContain('lakehouse');
  });
});
