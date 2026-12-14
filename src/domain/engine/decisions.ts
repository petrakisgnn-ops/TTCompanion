import type { CharacterBuild, ChoiceId } from './types';

/**
 * The only two build mutations a choice UI needs. Pure: return a new build.
 *
 * Changing a decision never needs "undo" logic: whatever the old pick granted simply stops
 * being collected on the next derive(). Decisions nested under the old pick become orphans
 * and are reported as warnings (kept, so switching back restores them).
 */
export function setDecision(build: CharacterBuild, choiceId: ChoiceId, optionIds: string[]): CharacterBuild {
  return { ...build, decisions: { ...build.decisions, [choiceId]: [...optionIds] } };
}

export function clearDecision(build: CharacterBuild, choiceId: ChoiceId): CharacterBuild {
  const decisions = { ...build.decisions };
  delete decisions[choiceId];
  return { ...build, decisions };
}
