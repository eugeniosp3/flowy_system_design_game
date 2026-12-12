import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ALL_MISSIONS } from '../data/missions';
import {
  MISSION_PREDICTIONS,
  SCORED_COURSE_MISSION_IDS,
  getMissionPrediction,
  isCorrectPredictionOption,
} from '../data/predictions';
import {
  INITIAL_PREDICTION_CHECK_STATE,
  PredictionCheck,
  predictionCheckReducer,
} from './PredictionCheck';

describe('Mission prediction curriculum data', () => {
  const scoredMissions = ALL_MISSIONS.filter((mission) => mission.act !== 'sandbox');
  const sandboxMission = ALL_MISSIONS.find((mission) => mission.act === 'sandbox');

  it('covers all 14 scored course missions and excludes sandbox', () => {
    expect(scoredMissions).toHaveLength(14);
    expect(SCORED_COURSE_MISSION_IDS).toHaveLength(14);
    expect(Object.keys(MISSION_PREDICTIONS)).toHaveLength(14);

    for (const mission of scoredMissions) {
      const prediction = getMissionPrediction(mission.id);
      expect(prediction, `missing prediction for ${mission.id}`).not.toBeNull();
      expect(prediction?.missionId).toBe(mission.id);
    }

    expect(sandboxMission?.id).toBe('sandbox');
    expect(getMissionPrediction('sandbox')).toBeNull();
    expect(getMissionPrediction('unknown-mission')).toBeNull();
    expect(getMissionPrediction('')).toBeNull();
    expect(getMissionPrediction('toString')).toBeNull();
    expect(getMissionPrediction('constructor')).toBeNull();
  });

  it('provides concise prompts, 3 unique options, valid answer key, and specific per-option feedback', () => {
    const seenOptionIds = new Set<string>();

    for (const missionId of SCORED_COURSE_MISSION_IDS) {
      const prediction = getMissionPrediction(missionId)!;
      expect(prediction.prompt.trim().length).toBeGreaterThan(25);
      expect(prediction.prompt.length).toBeLessThanOrEqual(160);
      expect(prediction.options).toHaveLength(3);

      const labels = new Set<string>();
      const feedbacks = new Set<string>();
      let correctMatches = 0;

      for (const option of prediction.options) {
        expect(option.id.trim().length).toBeGreaterThan(0);
        expect(seenOptionIds.has(option.id)).toBe(false);
        seenOptionIds.add(option.id);

        expect(option.label.trim().length).toBeGreaterThan(15);
        expect(option.label.length).toBeLessThanOrEqual(110);
        labels.add(option.label);

        expect(option.feedback.trim().length).toBeGreaterThan(35);
        expect(option.feedback.length).toBeLessThanOrEqual(210);
        feedbacks.add(option.feedback);

        if (isCorrectPredictionOption(prediction, option.id)) {
          correctMatches += 1;
        }
      }

      expect(labels.size).toBe(3);
      expect(feedbacks.size).toBe(3);
      expect(correctMatches).toBe(1);
    }
  });

  it('varies the correct option position across all three slots without consecutive repeats', () => {
    const positionCounts = [0, 0, 0];
    let previousPosition = -1;

    for (const missionId of SCORED_COURSE_MISSION_IDS) {
      const prediction = getMissionPrediction(missionId)!;
      const correctIndex = prediction.options.findIndex(
        (option) => option.id === prediction.correctOptionId,
      );

      expect(correctIndex).toBeGreaterThanOrEqual(0);
      expect(correctIndex).toBeLessThanOrEqual(2);
      expect(correctIndex).not.toBe(previousPosition);

      positionCounts[correctIndex] += 1;
      previousPosition = correctIndex;
    }

    expect(positionCounts[0]).toBeGreaterThanOrEqual(3);
    expect(positionCounts[1]).toBeGreaterThanOrEqual(3);
    expect(positionCounts[2]).toBeGreaterThanOrEqual(3);
    expect(positionCounts[0] + positionCounts[1] + positionCounts[2]).toBe(14);
  });
});

describe('PredictionCheck component rendering and accessibility', () => {
  it('returns null for sandbox and unknown mission IDs', () => {
    expect(renderToStaticMarkup(<PredictionCheck missionId="sandbox" />)).toBe('');
    expect(renderToStaticMarkup(<PredictionCheck missionId="nonexistent" />)).toBe('');
  });

  it('renders a compact, accessible, optional prediction card for every scored course mission', () => {
    for (const missionId of SCORED_COURSE_MISSION_IDS) {
      const prediction = getMissionPrediction(missionId)!;
      const html = renderToStaticMarkup(<PredictionCheck missionId={missionId} />);

      expect(html).toContain('<section');
      expect(html).toContain('aria-labelledby="');
      expect(html).toContain('PREDICT FIRST');
      expect(html).toContain('Optional');
      expect(html).toContain('aria-expanded="true"');
      expect(html).toContain('aria-controls="');
      expect(html).toContain('role="group"');
      expect(html).toContain('role="status"');
      expect(html).toContain('aria-live="polite"');
      expect(html).toContain('aria-atomic="true"');

      // Initial state shows all 3 choices unselected without spoiling feedback or Retry
      const pressedFalseMatches = html.match(/aria-pressed="false"/g) ?? [];
      expect(pressedFalseMatches).toHaveLength(3);
      expect(html).not.toContain('Retry');
      expect(html).not.toContain('Good call');
      expect(html).not.toContain('Not quite');

      // Theme token compliance: no hardcoded hex color classes in markup
      expect(html).not.toMatch(/#[0-9a-fA-F]{3,6}/);

      // Prompt snippet rendered (using plain substring without HTML-escaped quotes)
      const safePromptSlice = prediction.prompt.slice(0, 24);
      expect(html).toContain(safePromptSlice);
    }
  });
});

describe('predictionCheckReducer state transitions', () => {
  it('supports selecting options, switching choices, retrying, collapsing, and isolating missions', () => {
    let state = INITIAL_PREDICTION_CHECK_STATE;

    // Pick wrong answer on L1
    state = predictionCheckReducer(state, {
      type: 'select',
      missionId: 'L1',
      optionId: 'l1-a',
    });
    expect(state.selectedByMission.L1).toBe('l1-a');
    expect(state.collapsedByMission.L1).toBe(false);

    // Retry resets L1 back to unanswered
    state = predictionCheckReducer(state, {
      type: 'retry',
      missionId: 'L1',
    });
    expect(state.selectedByMission.L1).toBeNull();

    // Pick correct answer on L1
    state = predictionCheckReducer(state, {
      type: 'select',
      missionId: 'L1',
      optionId: 'l1-b',
    });
    expect(state.selectedByMission.L1).toBe('l1-b');

    // L2 stays completely independent and unanswered
    expect(state.selectedByMission.L2).toBeUndefined();
    expect(state.collapsedByMission.L2).toBeUndefined();

    // Collapsing L1 does not collapse L2
    state = predictionCheckReducer(state, {
      type: 'toggle_collapse',
      missionId: 'L1',
    });
    expect(state.collapsedByMission.L1).toBe(true);
    expect(state.collapsedByMission.L2).toBeUndefined();

    // Selecting on L2 leaves L1 intact
    state = predictionCheckReducer(state, {
      type: 'select',
      missionId: 'L2',
      optionId: 'l2-c',
    });
    expect(state.selectedByMission.L1).toBe('l1-b');
    expect(state.selectedByMission.L2).toBe('l2-c');

    // Retrying L2 does not clear L1
    state = predictionCheckReducer(state, {
      type: 'retry',
      missionId: 'L2',
    });
    expect(state.selectedByMission.L2).toBeNull();
    expect(state.selectedByMission.L1).toBe('l1-b');

    // Toggling collapse on L1 re-expands it
    state = predictionCheckReducer(state, {
      type: 'toggle_collapse',
      missionId: 'L1',
    });
    expect(state.collapsedByMission.L1).toBe(false);
  });
});
