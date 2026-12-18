/**
 * What the exported character sheet shows: a plain, fully resolved description of the character
 * (numbers and strings only), built from the derived sheet, the record and the looked-up items and
 * spells. How it is laid out on paper is sheetPdfDocument's job; this module knows nothing of PDFs.
 */
import { ABILITIES, type Ability, type DerivedSheet, type ProficiencyLevel } from '../../../domain/engine';
import type { CharacterRecord } from '../../../domain/character/record';
import type { AbilityScores, Currency } from '../../../domain/character/types';
import type { viewPlay } from '../../../domain/character/play';
import { classLine, speciesLine } from '../../../domain/character/projections';
import { ATTUNEMENT_LIMIT } from '../../../domain/character/inventory';
import { weaponAttack } from '../../../domain/rules/attacks';
import { refKey, type Item, type RefId, type Spell } from '../../../domain/reference/types';
import {
  formatComponents, formatDuration, formatRange, formatTime, isConcentration, isRitual, schoolName,
} from '../../../domain/reference/spellFormat';
import { entriesToBlocks, type TextBlock } from '../../../rendering/plainText';

export type PlayView = ReturnType<typeof viewPlay>;

export interface SheetModelInput {
  record: CharacterRecord;
  sheet: DerivedSheet;
  view: PlayView;
  /** Inventory items (custom items included), keyed by refKey. */
  items: ReadonlyMap<string, Item>;
  /** Spells the character has, keyed by refKey. Missing ones are still listed, by name. */
  spells: ReadonlyMap<string, Spell>;
  /** Spells written in a spellbook (Wizard). */
  spellbook?: readonly RefId[];
}

export interface AbilityRow { ability: Ability; score: number; mod: number; save: number; saveLevel: ProficiencyLevel }
export interface SkillRow { name: string; ability: Ability; bonus: number; level: ProficiencyLevel }
export interface AttackRow { name: string; bonus: number; damage: string; extra?: string }
export interface LabelledValue { label: string; value: string }
export interface FeatureItem { name: string; from?: string; blocks: TextBlock[] }
export interface FeatureGroup { title: string; items: FeatureItem[] }
export interface SpellRow {
  name: string; level: number | null; school: string; time: string; range: string; components: string; duration: string;
  concentration: boolean; ritual: boolean;
  /** How the character has it: "prepared", "known", "spellbook", "always prepared · Life Domain", … */
  status: string[];
}
export interface InventoryRow { name: string; quantity: number; equipped: boolean; attuned: boolean; rarity?: string; weight?: number }

export interface SheetModel {
  name: string;
  /** "Human · Mage (Wizard 5) · Level 5". */
  subtitle: string;
  background: string;
  combat: {
    ac: number; acFormula?: string; initiative: number; speed: number; proficiencyBonus: number; passivePerception: number;
    hp: { current: number; max: number; temp: number }; hitDice: { remaining: number; total: number };
  };
  abilities: AbilityRow[];
  skills: SkillRow[];
  attacks: AttackRow[];
  resources: { label: string; remaining: number; max: number; recharge: string }[];
  proficiencies: LabelledValue[];
  features: FeatureGroup[];
  spellcasting: {
    lines: { className: string; ability: string; saveDc: number; attackBonus: number; prepared?: number; known?: number; cantrips?: number }[];
    slots: { level: number; max: number; remaining: number }[];
    pact?: { slotLevel: number; slots: number; remaining: number };
    spells: SpellRow[];
  } | null;
  inventory: { items: InventoryRow[]; attuned: number; attunementLimit: number; currency: Currency };
  details: LabelledValue[];
  notes: string;
}

const FEATURE_GROUPS: [string, string][] = [
  ['species', 'Species'], ['lineage', 'Lineage'], ['background', 'Background'], ['class', 'Class'],
  ['subclass', 'Subclass'], ['feat', 'Feats'], ['optional', 'Class options'],
];

const RECHARGE_LABEL: Readonly<Record<string, string>> = { shortRest: 'Short rest', longRest: 'Long rest' };

const SPELL_MODE_LABEL: Readonly<Record<string, string>> = {
  alwaysPrepared: 'always prepared', known: 'known', innate: 'innate', prepared: 'prepared',
};

export function buildSheetModel(input: SheetModelInput): SheetModel {
  const { record, sheet: s, view } = input;
  return {
    name: record.name,
    subtitle: `${speciesLine(record)} · ${classLine(s, record)} · Level ${s.level}`,
    background: record.build.background?.name ?? '',
    combat: {
      ac: s.ac.value, ...(s.ac.formula ? { acFormula: s.ac.formula } : {}),
      initiative: s.initiative.value, speed: s.speed.walk?.value ?? 30,
      proficiencyBonus: s.proficiencyBonus, passivePerception: s.passivePerception,
      hp: { current: view.hpCurrent, max: view.maxHp, temp: view.hpTemp },
      hitDice: { remaining: view.hitDiceRemaining, total: view.hitDiceTotal },
    },
    abilities: ABILITIES.map(a => ({
      ability: a, score: s.abilities[a].value, mod: s.abilities[a].mod, save: s.saves[a].bonus, saveLevel: s.saves[a].level,
    })),
    skills: Object.entries(s.skills).map(([name, sk]) => ({ name, ability: sk.ability, bonus: sk.bonus, level: sk.level })),
    attacks: attacksOf(input),
    resources: view.resources.map(r => ({ label: r.label, remaining: r.remaining, max: r.max, recharge: RECHARGE_LABEL[r.recharge] ?? String(r.recharge) })),
    proficiencies: proficienciesOf(s),
    features: featuresOf(s),
    spellcasting: spellcastingOf(input),
    inventory: inventoryOf(input),
    details: detailsOf(record),
    notes: record.notes.trim(),
  };
}

function attacksOf({ record, sheet, items }: SheetModelInput): AttackRow[] {
  const scores = Object.fromEntries(ABILITIES.map(a => [a, sheet.abilities[a].value])) as unknown as AbilityScores;
  return record.inventory.filter(i => i.equipped).flatMap(i => {
    const item = items.get(refKey(i.itemRef));
    const atk = item ? weaponAttack(item, scores, sheet.proficiencyBonus) : null;
    return atk ? [{ name: atk.name, bonus: atk.attackBonus, damage: `${atk.damage} ${atk.damageType}`, ...(atk.extraDamage ? { extra: atk.extraDamage } : {}) }] : [];
  });
}

function proficienciesOf(s: DerivedSheet): LabelledValue[] {
  const out: LabelledValue[] = [];
  const add = (label: string, values: string[]) => { if (values.length) out.push({ label, value: values.join(', ') }); };
  add('Armor', s.proficiencies.armor.map(p => p.value));
  add('Weapons', s.proficiencies.weapon.map(p => p.value));
  add('Tools', s.proficiencies.tool.map(p => p.value));
  add('Languages', s.proficiencies.language.map(p => p.value));
  add('Senses', Object.entries(s.senses).map(([k, v]) => `${k} ${v} ft.`));
  add('Other speeds', Object.entries(s.speed).filter(([m]) => m !== 'walk').map(([m, v]) => `${m} ${v.value} ft.`));
  add('Resistances', s.defenses.resistance.map(d => d.value));
  add('Immunities', s.defenses.immunity.map(d => d.value));
  add('Condition immunities', s.defenses.conditionImmunity.map(d => d.value));
  if (s.weaponMasteryCount > 0) out.push({ label: 'Weapon Mastery', value: `${s.weaponMasteryCount} weapons` });
  return out;
}

function featuresOf(s: DerivedSheet): FeatureGroup[] {
  const withText = s.features.filter(f => f.entries?.length);
  return FEATURE_GROUPS.flatMap(([kind, title]) => {
    const items = withText.filter(f => f.origin.kind === kind).map((f): FeatureItem => ({
      name: f.name,
      ...(f.origin.ref.name !== f.name ? { from: f.origin.ref.name } : {}),
      blocks: entriesToBlocks(f.entries),
    }));
    return items.length ? [{ title, items }] : [];
  });
}

function spellcastingOf({ record, sheet: s, view, spells, spellbook = [] }: SheetModelInput): SheetModel['spellcasting'] {
  // Every spell the character has, with every way they have it.
  const status = new Map<string, { ref: RefId; tags: string[] }>();
  const tag = (ref: RefId, label: string) => {
    const key = refKey(ref);
    const entry = status.get(key) ?? { ref, tags: [] };
    if (!entry.tags.includes(label)) entry.tags.push(label);
    status.set(key, entry);
  };
  for (const l of record.learnedSpells) tag(l, l.grantedBy ? `from ${l.grantedBy}` : 'known');
  for (const p of record.play.preparedSpells) tag(p, 'prepared');
  for (const b of spellbook) tag(b, 'spellbook');
  for (const g of s.spells.filter(g => g.mode !== 'spellbook')) {
    const uses = g.uses ? ` ${g.uses}/${g.recharge === 'shortRest' ? 'short' : 'long'} rest` : '';
    tag(g.spell, `${SPELL_MODE_LABEL[g.mode] ?? g.mode}${uses} · ${g.source.label}`);
  }

  if (!s.spellcasting.length && !status.size) return null;

  const rows = [...status.entries()].map(([key, { ref, tags }]): SpellRow => {
    const sp = spells.get(key);
    // A cantrip is simply "known"; listing that adds nothing.
    const shown = sp?.level === 0 ? tags.filter(t => t !== 'known') : tags;
    return {
      name: sp?.name ?? ref.name,
      level: sp ? sp.level : null,
      school: sp ? schoolName(sp.school) : '',
      time: sp ? formatTime(sp.time) : '',
      range: sp ? formatRange(sp.range) : '',
      components: sp ? formatComponents(sp.components) : '',
      duration: sp ? formatDuration(sp.duration) : '',
      concentration: sp ? isConcentration(sp.duration) : false,
      ritual: sp ? isRitual(sp as Spell & { meta?: unknown }) : false,
      status: shown,
    };
  }).sort((a, b) => (a.level ?? 99) - (b.level ?? 99) || a.name.localeCompare(b.name));

  return {
    lines: s.spellcasting.map(sc => ({
      className: sc.classRef.name, ability: sc.ability.toUpperCase(), saveDc: sc.saveDc, attackBonus: sc.attackBonus,
      ...(sc.prepared !== undefined ? { prepared: sc.prepared } : {}),
      ...(sc.known !== undefined ? { known: sc.known } : {}),
      ...(sc.cantrips ? { cantrips: sc.cantrips } : {}),
    })),
    slots: view.slots,
    ...(view.pact ? { pact: { slotLevel: view.pact.slotLevel, slots: view.pact.slots, remaining: view.pact.remaining } } : {}),
    spells: rows,
  };
}

function inventoryOf({ record, items }: SheetModelInput): SheetModel['inventory'] {
  return {
    items: record.inventory.map((i): InventoryRow => {
      const item = items.get(refKey(i.itemRef));
      const weight = typeof item?.weight === 'number' ? item.weight : undefined;
      const rarity = item?.rarity && item.rarity !== 'none' ? item.rarity : undefined;
      return {
        name: item?.name ?? i.itemRef.name, quantity: i.quantity, equipped: i.equipped, attuned: !!i.attuned,
        ...(rarity ? { rarity } : {}), ...(weight !== undefined ? { weight } : {}),
      };
    }),
    attuned: record.inventory.filter(i => i.attuned).length,
    attunementLimit: ATTUNEMENT_LIMIT,
    currency: record.play.currency,
  };
}

function detailsOf(record: CharacterRecord): LabelledValue[] {
  const out: LabelledValue[] = [];
  const add = (label: string, value: string | null | undefined) => { if (value?.trim()) out.push({ label, value: value.trim() }); };
  add('Alignment', record.alignment);
  add('Personality traits', record.personality?.trait);
  add('Ideals', record.personality?.ideal);
  add('Bonds', record.personality?.bond);
  add('Flaws', record.personality?.flaw);
  const a = record.appearance;
  if (a) {
    const look = ([['Age', a.age], ['Height', a.height], ['Weight', a.weight], ['Eyes', a.eyes], ['Skin', a.skin], ['Hair', a.hair]] as const)
      .filter(([, v]) => v?.trim()).map(([k, v]) => `${k} ${v.trim()}`);
    if (look.length) out.push({ label: 'Appearance', value: look.join(' · ') });
  }
  return out;
}
