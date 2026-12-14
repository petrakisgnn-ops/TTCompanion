/**
 * Character rules engine — public surface. See plan-rules-engine.md.
 *
 *   const { sheet, pending, warnings } = derive(build, content);
 *
 * - `build` holds decisions only (CharacterBuild).
 * - `content` is any ContentIndex (in-memory for tests; compiler output in the app).
 * - Resolving a choice = `build.decisions[pending.choiceId] = [...optionIds]`, then derive again.
 */
export { derive } from './derive';
export { setDecision, clearDecision } from './decisions';
export { createInMemoryContent, skillOptions, SKILLS, SKILL_ABILITY } from './content';
export type { ContentIndex, ArmorStats, InMemoryContentInput } from './content';
export { registerCustomEffect } from './effectHandlers';
export type { CustomEffectHandler } from './effectHandlers';
export { choiceIdOf } from './collect';
export * from './types';
