import { derive } from '../derive';
import { setDecision } from '../decisions';
import type { ContentIndex } from '../content';
import type { CharacterBuild, DeriveResult, PendingChoice } from '../types';

/** One scripted answer: when a pending choice's id ENDS with `match` (and `when`, if given, agrees), pick `picks`. */
export interface Answer { match: string; picks: string[]; when?: (p: PendingChoice) => boolean }

/**
 * Resolves pending choices the way the UI will: derive → answer what's open → derive again,
 * until nothing scripted is left. Lets tests talk about choices by meaning instead of by
 * the full path-based ChoiceId.
 */
export function answerAll(build: CharacterBuild, content: ContentIndex, answers: Answer[]): { build: CharacterBuild; result: DeriveResult } {
  let b = build;
  const answered = new Set<string>(); // each choice is answered once; if it stays open, the test sees it in `pending`
  for (let round = 0; round < 40; round++) {
    const result = derive(b, content);
    const p = result.pending.find(pc => !answered.has(pc.choiceId) && answers.some(a => pc.choiceId.endsWith(a.match) && (!a.when || a.when(pc))));
    if (!p) return { build: b, result };
    answered.add(p.choiceId);
    const a = answers.find(x => p.choiceId.endsWith(x.match) && (!x.when || x.when(p)))!;
    b = setDecision(b, p.choiceId, a.picks);
  }
  throw new Error('answerAll: did not settle in 40 rounds');
}
