import type { LessonPlaybook } from '../types/game';
import { PLAYBOOKS_PART_1 } from './playbooksPart1';
import { PLAYBOOKS_PART_2 } from './playbooksPart2';
import { PLAYBOOKS_PART_3 } from './playbooksPart3';

export const LESSON_PLAYBOOKS: Record<string, LessonPlaybook> = {
  ...PLAYBOOKS_PART_1,
  ...PLAYBOOKS_PART_2,
  ...PLAYBOOKS_PART_3,
};

export const ALL_LESSON_PLAYBOOKS: readonly LessonPlaybook[] = [
  LESSON_PLAYBOOKS.L1,
  LESSON_PLAYBOOKS.L2,
  LESSON_PLAYBOOKS.L3,
  LESSON_PLAYBOOKS.L4,
  LESSON_PLAYBOOKS.L5,
  LESSON_PLAYBOOKS.L6,
  LESSON_PLAYBOOKS.L7,
  LESSON_PLAYBOOKS.L8,
  LESSON_PLAYBOOKS.L9,
  LESSON_PLAYBOOKS['boss-youtube'],
  LESSON_PLAYBOOKS['boss-meta'],
  LESSON_PLAYBOOKS['boss-whatsapp'],
  LESSON_PLAYBOOKS['boss-stripe'],
  LESSON_PLAYBOOKS['boss-netflix'],
  LESSON_PLAYBOOKS.sandbox,
].filter((item): item is LessonPlaybook => Boolean(item));

export function getLessonPlaybook(missionId: string): LessonPlaybook {
  return LESSON_PLAYBOOKS[missionId] ?? LESSON_PLAYBOOKS.L1;
}

export function getLessonPlaybookPdfUrl(missionId: string): string {
  const playbook = getLessonPlaybook(missionId);
  return `/guides/${playbook.pdfFilename}`;
}
