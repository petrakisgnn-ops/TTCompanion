/** Features whose expertise / skill / language grants exist only in their text. */
import { describe, expect, it } from 'vitest';
import { compileContent } from './index';
import { loadAllRaw } from './__fixtures__/rawData';

const raw = loadAllRaw();
const c2024 = compileContent(raw, '5.5e').content;
const c2014 = compileContent(raw, '5e').content;
const choicesOf = (content: typeof c2024, id: string) => {
  const f = content.getFeature(id);
  expect(f, id).toBeDefined();
  return f!.choices.map(c => ({ id: c.id, count: c.count, options: c.options }));
};

describe('prose-only expertise grants', () => {
  it('Wizard Scholar asks for Expertise in one knowledge skill', () => {
    expect(choicesOf(c2024, 'classfeature:scholar|wizard|xphb|2|xphb')).toEqual([{
      id: 'expertise', count: 1,
      options: { query: 'skill', from: ['Arcana', 'History', 'Investigation', 'Medicine', 'Nature', 'Religion'], level: 'expertise' },
    }]);
  });

  it('Scholar options grant Expertise', () => {
    const scholar = c2024.getFeature('classfeature:scholar|wizard|xphb|2|xphb')!;
    const opts = c2024.resolveOptions(scholar.choices[0]);
    expect(opts.map(o => o.label)).toEqual(['Arcana', 'History', 'Investigation', 'Medicine', 'Nature', 'Religion']);
    expect(opts[0].effects).toEqual([{ kind: 'proficiency', category: 'skill', value: 'Arcana', level: 'expertise' }]);
  });

  it('Ranger Deft Explorer (2024) gives 1 Expertise and 2 languages', () => {
    const cs = choicesOf(c2024, 'classfeature:deft explorer|ranger|xphb|2|xphb');
    expect(cs.map(c => [c.id, c.count])).toEqual([['expertise', 1], ['language', 2]]);
  });

  it('Ranger Deft Explorer (TCE) gives 1 Expertise and 2 languages', () => {
    expect(choicesOf(c2014, 'classfeature:deft explorer|ranger|phb|1|tce').map(c => [c.id, c.count])).toEqual([['expertise', 1], ['language', 2]]);
  });

  it('Knowledge Domain picks two skills with Expertise (+ languages / tool)', () => {
    expect(choicesOf(c2014, 'subclassfeature:blessings of knowledge|cleric|phb|knowledge|phb|1|phb').map(c => [c.id, c.count]))
      .toEqual([['skills', 2], ['language', 2]]);
    expect(choicesOf(c2024, 'subclassfeature:blessings of knowledge|cleric|xphb|knowledge|frhof|3|frhof').map(c => [c.id, c.count]))
      .toEqual([['skills', 2], ['tool', 1]]);
  });

  it('Scout Survivalist and Purple Dragon Knight Royal Envoy grant fixed Expertise', () => {
    expect(c2014.getFeature('subclassfeature:survivalist|rogue|phb|scout|xge|3|xge')!.effects.map(e => e.kind === 'proficiency' && `${e.value}:${e.level}`))
      .toEqual(['Nature:expertise', 'Survival:expertise']);
    expect(c2014.getFeature('subclassfeature:royal envoy|fighter|phb|purple dragon knight (banneret)|scag|7|scag')!.effects.map(e => e.kind === 'proficiency' && `${e.value}:${e.level}`))
      .toEqual(['Persuasion:expertise']);
  });
});
