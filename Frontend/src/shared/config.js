/**
 * Front-end settings in ONE place (Stage 17).
 *
 * Goal matches: the backend decides `strength` on each suggestion with MATCH_STRONG_SCORE
 * (Backend/.env, default 0.65) and never sends a label based on the frontend. These values
 * are only used when a screen has a raw score but no `strength` (e.g. the goal bank's
 * "goals that look alike"). Scores are never shown to users, only these words.
 */
export const MATCH_THRESHOLDS = {
  strong: 0.65, // keep equal to the backend MATCH_STRONG_SCORE
  verySimilarGoal: 0.85, // goal bank: warn that a new goal is almost the same as an existing one
}

/** 'strong' | 'possible' for a suggestion: the backend's strength wins, the score is a fallback. */
export function matchStrength(suggestion) {
  if (suggestion.strength) return suggestion.strength
  if (suggestion.score == null) return null
  return suggestion.score >= MATCH_THRESHOLDS.strong ? 'strong' : 'possible'
}
