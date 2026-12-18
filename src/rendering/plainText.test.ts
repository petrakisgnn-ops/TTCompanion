import { describe, expect, it } from 'vitest';
import { entriesToBlocks, entryToText, inlineToText } from './plainText';

describe('inlineToText', () => {
  it('shows a link tag by its display text, else its name', () => {
    expect(inlineToText('Cast {@spell fireball|xphb} or {@spell cure wounds|xphb|healing}.')).toBe('Cast fireball or healing.');
  });
  it('formats dice, DCs and modifiers like the app does', () => {
    expect(inlineToText('{@atk mw} {@hit 5} to hit, {@h}{@damage 1d6 + 3} damage, {@dc 15}, {@recharge 5}, {@chance 25}'))
      .toBe('Melee Weapon Attack: +5 to hit, Hit: 1d6 + 3 damage, DC 15, (Recharge 5–6), 25%');
  });
  it('shows book, filter and subclass tags by their readable argument', () => {
    expect(inlineToText('See {@book chapter 7|XPHB|7} and the {@filter Cleric spell list|spells|class=Cleric}.'))
      .toBe('See chapter 7 and the Cleric spell list.');
    expect(inlineToText('{@subclass Life|Cleric|XPHB|XPHB|Life Domain} or {@subclass Light|Cleric|XPHB|XPHB}')).toBe('Life Domain or Light');
  });
  it('unwraps nested formatting', () => {
    expect(inlineToText('{@b Bold {@i and italic {@condition prone}}}')).toBe('Bold and italic prone');
  });
});

describe('entriesToBlocks', () => {
  it('runs a container name into its first paragraph', () => {
    expect(entriesToBlocks([{ type: 'entries', name: 'Channel Divinity', entries: ['You can {@b channel}.', 'Second.'] }])).toEqual([
      { kind: 'para', title: 'Channel Divinity', text: 'You can channel.' },
      { kind: 'para', text: 'Second.' },
    ]);
  });
  it('does not double the stop after a label that has one', () => {
    expect(entryToText({ type: 'list', items: [{ type: 'item', name: 'Feat:', entry: 'Lucky' }] })).toBe('Feat: Lucky');
  });
  it('turns lists and tables into plain rows', () => {
    const [list, table] = entriesToBlocks([
      { type: 'list', items: ['One', { type: 'item', name: 'Two', entry: 'With {@dice 1d4}.' }] },
      { type: 'table', caption: 'Uses', colLabels: ['Level', 'Uses'], rows: [[{ type: 'cell', roll: { min: 1, max: 4 } }, '2']] },
    ]);
    expect(list).toEqual({ kind: 'list', items: ['One', 'Two. With 1d4.'] });
    expect(table).toEqual({ kind: 'table', caption: 'Uses', head: ['Level', 'Uses'], rows: [['1–4', '2']] });
  });
  it('skips references to other features and spells out save DC formulas', () => {
    expect(entriesToBlocks([{ type: 'refClassFeature', classFeature: 'x' }])).toEqual([]);
    expect(entryToText({ type: 'abilityDc', name: 'Spell', attributes: ['wis'] }))
      .toBe('Spell. 8 + your proficiency bonus + your Wisdom modifier');
  });
});
