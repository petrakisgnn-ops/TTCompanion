/**
 * Builds a truth character (tools/truth-oracle) in the companion the way a player would — create at
 * level 1, level up one level at a time answering the choices, add/equip/attune the gear — and
 * compares the derived sheet with the oracle's expected values.
 */
import type { ContentIndex, DerivedSheet, PendingChoice } from '../../domain/engine';
import type { RefId } from '../../domain/reference/types';
import { newCharacterRecord } from '../../domain/character/newRecord';
import type { CharacterRecord } from '../../domain/character/record';
import { deriveRecord } from '../../domain/character/deriveRecord';
import { addItem, itemKey, toggleAttuned, toggleEquipped } from '../../domain/character/inventory';
import type { CharacterRecordRepository } from '../../data/repositories/CharacterRecordRepository';
import { createCharacterRecordStore } from '../../stores/characterRecordStore';

type Ability = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';

export interface LevelUp {
  level: number;
  kind: 'asi' | 'expertise' | 'subclass' | 'fightingStyle' | 'divineOrder' | 'primalOrder' | 'land' | 'skills';
  name?: string;
  feature?: string;
  skills?: string[];
  abilities?: Partial<Record<Ability, number>>;
}

export interface TruthCharacter {
  id: string;
  class_: string;
  subclass: string;
  level: number;
  species: { name: string; lineage?: string; skill?: string; originFeat?: string };
  background: { name: string; plus2?: Ability; plus1?: Ability | Ability[] };
  skilled: { background?: string[]; species?: string[] };
  baseScores: Record<Ability, number>;
  classSkills: string[];
  levelUps: LevelUp[];
  equipment: { name: string; ref: RefId; equipped: boolean; attune?: boolean; overLimit?: boolean }[];
  expected: {
    level: number; proficiencyBonus: number; abilities: Record<Ability, number>; saves: Record<Ability, number>;
    skills: Record<string, number>; initiative: number; passivePerception: number; ac: number; hpMax: number;
    speed: number; darkvision: number; weaponMastery: number;
    spellcasting: null | { ability: Ability; dc: number; attack: number; prepared: number; cantrips: number; slots: number[]; pact?: { slots: number; level: number } };
    alwaysPrepared: string[]; resources: Record<string, number>; attuned: string[];
  };
  sources: string[];
}

export interface DriverResult {
  record: CharacterRecord;
  sheet: DerivedSheet;
  /** Choices the driver had no truth decision for (left open: spells, tools, languages…). */
  unanswered: PendingChoice[];
  /** Truth decisions the companion never asked for. */
  unused: string[];
  /** Attunement attempts beyond the limit that the companion refused (expected for overLimit items). */
  refusedAttunements: string[];
  mismatches: string[];
}

const ABILITY_NAMES: Record<Ability, string> = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
const lc = (s: string) => s.toLowerCase();

function memoryRepo(): CharacterRecordRepository {
  const saved = new Map<string, CharacterRecord>();
  return {
    list: () => Promise.resolve([...saved.values()]),
    get: id => Promise.resolve(saved.get(id)),
    save: r => { saved.set(r.id, structuredClone(r)); return Promise.resolve(); },
    remove: id => { saved.delete(id); return Promise.resolve(); },
  };
}

/** Level of the class feature a choice belongs to ("classfeature:expertise|rogue|xphb|6|xphb#…" → 6). */
function featureLevel(choiceId: string): number | undefined {
  const m = /(?:sub)?classfeature:[^|]*\|[^|]*\|[^|]*\|(?:[^|]*\|[^|]*\|)?(\d+)\|/.exec(choiceId);
  return m ? Number(m[1]) : undefined;
}

/** Picks option ids by label (case-insensitive); among duplicates prefers the 2024 (XPHB) one. */
function byLabel(p: PendingChoice, labels: string[]): string[] | null {
  const ids: string[] = [];
  for (const label of labels) {
    const hits = p.options.filter(o => lc(o.label) === lc(label) && !ids.includes(o.id));
    const hit = hits.find(o => /xphb/i.test(o.id)) ?? hits[0];
    if (!hit) return null;
    ids.push(hit.id);
  }
  return ids;
}

export class TruthDriver {
  private used = new Set<string>();

  constructor(private t: TruthCharacter, private content: ContentIndex) {}

  private take(key: string) { this.used.add(key); }

  /** Truth picks for one pending choice, or null when the truth has no opinion. */
  resolve(p: PendingChoice): string[] | null {
    const t = this.t;
    const id = lc(p.choiceId);
    const prompt = lc(p.prompt);
    const lvl = featureLevel(p.choiceId);
    const ups = (kind: LevelUp['kind']) => t.levelUps.filter(u => u.kind === kind);

    if (id.endsWith('#subclass')) { this.take('subclass'); return byLabel(p, [t.subclass]); }

    // Background ability scores: the +2/+1 vs +1/+1/+1 variant, then the picks inside it.
    if (p.origin.kind === 'background' && prompt.startsWith('ability scores')) {
      return byLabel(p, [t.background.plus2 ? '+2 / +1' : '+1 / +1 / +1']);
    }
    if (id.includes('background:') && id.includes('#ability') && p.options.some(o => ABILITY_NAMES[o.id as Ability] || o.id in ABILITY_NAMES)) {
      this.take('background ability');
      // "#asi" / "#asi2" / "#asi3": first, second, third pick of the chosen variant.
      const slot = Number(/#asi(\d?)$/.exec(id)?.[1] || 1) - 1;
      const b = t.background;
      const order = Array.isArray(b.plus1) ? b.plus1 : [b.plus2!, b.plus1!];
      return [order[slot]];
    }

    // Species.
    if (p.origin.kind === 'species' && prompt.startsWith('spells: choose one option') && t.species.lineage) {
      this.take('lineage'); return byLabel(p, [t.species.lineage]);
    }
    if (p.origin.kind === 'species' && id.includes('skill') && t.species.skill) { this.take('species skill'); return byLabel(p, [t.species.skill]); }
    if (p.origin.kind === 'species' && id.includes('feat') && t.species.originFeat) { this.take('origin feat'); return byLabel(p, [t.species.originFeat]); }

    // Skilled (origin feat).
    if (id.includes('feat:skilled') && prompt.includes('skill or tool')) {
      const picks = id.startsWith('species:') ? t.skilled.species : t.skilled.background;
      if (picks) { this.take('skilled'); return byLabel(p, picks); }
    }

    // Class skills.
    if (id.includes('#proficiencies#skill') && p.origin.kind === 'class') { this.take('class skills'); return byLabel(p, t.classSkills); }

    // Expertise (Rogue/Bard Expertise, Ranger Deft Explorer, Wizard Scholar).
    if (id.endsWith('#expertise')) {
      const feature = id.includes('deft explorer') ? 'Deft Explorer' : id.includes('scholar') ? 'Scholar' : 'Expertise';
      const up = ups('expertise').find(u => u.feature === feature && u.level === lvl);
      if (up) { this.take(`expertise ${lvl}`); return byLabel(p, up.skills!); }
    }

    // Ability Score Improvement (and the Epic Boon slot, where the truth also takes an ASI).
    if ((prompt.includes('ability score improvement') || prompt.startsWith('epic boon')) && lvl !== undefined) {
      const up = ups('asi').find(u => u.level === lvl);
      if (up) {
        this.take(`asi ${lvl}`);
        return byLabel(p, ['Ability Score Improvement']);
      }
    }
    // Inside the Ability Score Improvement feat: "+2 to one ability" / "+1 to 2 abilities", then the abilities.
    if (id.includes('feat:ability score improvement')) {
      const up = ups('asi').find(u => u.level === lvl);
      if (up) {
        const entries = Object.entries(up.abilities!);
        const plusTwo = entries.find(([, n]) => n === 2)?.[0];
        if (prompt.startsWith('ability scores')) return byLabel(p, [plusTwo ? '+2 to one ability' : '+1 to 2 abilities']);
        if (p.options.every(o => o.id in ABILITY_NAMES)) return plusTwo ? [plusTwo] : entries.map(([a]) => a).slice(0, p.count);
      }
    }

    // Fighting style (Fighter 1, Paladin/Ranger 2, Champion 7).
    if (prompt.includes('fighting style')) {
      const up = ups('fightingStyle').find(u => lvl === undefined || u.level === lvl) ?? ups('fightingStyle').find(u => !this.used.has(`style ${u.level}`));
      if (up) { this.take(`style ${up.level}`); return byLabel(p, [up.name!]); }
    }

    if (id.includes('divine order') || id.includes('primal order')) {
      const up = [...ups('divineOrder'), ...ups('primalOrder')][0];
      if (up) { this.take('order'); return byLabel(p, [up.name!]); }
    }
    if (ups('land').length && /\b(arid|polar|temperate|tropical)\b/i.test(p.options.map(o => o.label).join(' '))) {
      this.take('land'); return byLabel(p, [ups('land')[0].name!]);
    }

    // Subclass / class skill picks named by feature.
    for (const up of ups('skills')) {
      if (id.includes(lc(up.feature!)) && p.options.some(o => up.skills!.some(s => lc(s) === lc(o.label)))) {
        this.take(`skills ${up.feature}`); return byLabel(p, up.skills!);
      }
    }
    return null;
  }

  /** Answers every open choice it has a truth decision for, repeatedly (picks can open nested choices). */
  private async answerAll(store: ReturnType<typeof createCharacterRecordStore>, recordId: string, tried: Set<string>) {
    for (let pass = 0; pass < 10; pass++) {
      const record = store.getState().records.find(r => r.id === recordId)!;
      const { pending } = deriveRecord(record, this.content);
      const fresh = pending.filter(p => !tried.has(p.choiceId));
      if (!fresh.length) return;
      for (const p of fresh) {
        tried.add(p.choiceId);
        const picks = this.resolve(p);
        if (picks && picks.length) await store.getState().decide(recordId, p.choiceId, picks);
      }
    }
  }

  async run(): Promise<DriverResult> {
    const t = this.t;
    const store = createCharacterRecordStore(memoryRepo());
    const classRef = { name: t.class_, source: 'XPHB' };
    const record = newCharacterRecord({
      id: t.id, name: t.id, edition: '5.5e', abilityBase: t.baseScores,
      species: { name: t.species.name, source: 'XPHB' }, background: { name: t.background.name, source: 'XPHB' },
      firstClass: classRef, dashboard: { widgets: [] },
    });
    await store.getState().add(record);
    const tried = new Set<string>();
    await this.answerAll(store, t.id, tried);
    for (let level = 2; level <= t.level; level++) {
      await store.getState().addLevel(t.id, { classRef, hpRoll: 'average' });
      await this.answerAll(store, t.id, tried);
    }

    // Gear: add, equip, attune in order. Attuning beyond the limit must be refused.
    const refused: string[] = [];
    for (const g of t.equipment) {
      await store.getState().update(t.id, r => addItem(r, g.ref));
      const key = itemKey(g.ref);
      await store.getState().update(t.id, r => {
        const inv = r.inventory.find(i => itemKey(i.itemRef) === key);
        return inv && !inv.equipped && g.equipped ? toggleEquipped(r, key) : r;
      });
      if (g.attune) {
        await store.getState().update(t.id, r => toggleAttuned(r, key));
        const now = store.getState().records.find(r => r.id === t.id)!.inventory.find(i => itemKey(i.itemRef) === key);
        if (!now?.attuned) refused.push(g.name);
      }
    }

    const final = store.getState().records.find(r => r.id === t.id)!;
    const derived = deriveRecord(final, this.content);
    const unused = this.expectedDecisions().filter(k => !this.used.has(k));
    return {
      record: final, sheet: derived.sheet, unanswered: derived.pending, unused, refusedAttunements: refused,
      mismatches: compare(t, final, derived.sheet, refused, derived.warnings.map(w => w.code)),
    };
  }

  private expectedDecisions(): string[] {
    const t = this.t;
    const keys = ['subclass', 'class skills', 'background ability'];
    if (t.species.lineage) keys.push('lineage');
    if (t.species.skill) keys.push('species skill');
    if (t.species.originFeat) keys.push('origin feat');
    if (t.skilled.background || t.skilled.species) keys.push('skilled');
    for (const u of t.levelUps) {
      if (u.kind === 'expertise') keys.push(`expertise ${u.level}`);
      if (u.kind === 'asi') keys.push(`asi ${u.level}`);
      if (u.kind === 'fightingStyle') keys.push(`style ${u.level}`);
      if (u.kind === 'divineOrder' || u.kind === 'primalOrder') keys.push('order');
      if (u.kind === 'land') keys.push('land');
      if (u.kind === 'skills') keys.push(`skills ${u.feature}`);
    }
    return [...new Set(keys)];
  }
}

/** Companion resource ids/labels for the oracle's resource keys. */
const RESOURCE_MATCH: Record<string, RegExp> = {
  rage: /^rage$/i, bardicInspiration: /bardic inspiration/i, channelDivinity: /channel divinity/i, wildShape: /wild shape/i,
  secondWind: /second wind/i, actionSurge: /action surge/i, indomitable: /indomitable/i, focusPoints: /focus|ki point/i,
  layOnHands: /lay on hands/i, favoredEnemy: /favou?red enemy/i, sorceryPoints: /sorcery point/i, innateSorcery: /innate sorcery/i,
  superiorityDice: /superiority/i, psionicEnergy: /psionic energy/i, warriorOfTheGods: /warrior of the gods/i,
  wardingFlare: /warding flare/i, warPriest: /war priest/i, wholenessOfBody: /wholeness of body/i, stepsOfTheFey: /steps of the fey/i,
  healingLight: /healing light/i, darkOnesOwnLuck: /dark one'?s own luck/i, restoreBalance: /restore balance/i, portent: /portent/i,
  dreadfulStrike: /dreadful strike/i, gloriousDefense: /glorious defense/i, moonlightStep: /moonlight step/i,
  starMap: /star map|guiding bolt/i, cosmicOmen: /cosmic omen/i, flurryOfHealingAndHarm: /flurry of healing/i,
  luck: /luck point/i, adrenalineRush: /adrenaline rush/i, relentlessEndurance: /relentless endurance/i,
  stonecunning: /stonecunning/i, giantAncestry: /giant ancestry|cloud's jaunt|fire's burn|frost's chill|hill's tumble|stone's endurance|storm's thunder/i,
};

export function compare(t: TruthCharacter, record: CharacterRecord, s: DerivedSheet, refused: string[], warnings: string[]): string[] {
  const e = t.expected;
  const out: string[] = [];
  const eq = (field: string, app: unknown, truth: unknown) => {
    if (JSON.stringify(app) !== JSON.stringify(truth)) out.push(`${field}: app ${JSON.stringify(app)}, truth ${JSON.stringify(truth)}`);
  };
  eq('level', s.level, e.level);
  eq('proficiencyBonus', s.proficiencyBonus, e.proficiencyBonus);
  for (const a of Object.keys(e.abilities) as Ability[]) eq(`abilities.${a}`, s.abilities[a].value, e.abilities[a]);
  for (const a of Object.keys(e.saves) as Ability[]) eq(`saves.${a}`, s.saves[a].bonus, e.saves[a]);
  for (const [sk, v] of Object.entries(e.skills)) eq(`skills.${sk}`, s.skills[sk]?.bonus, v);
  eq('initiative', s.initiative.value, e.initiative);
  eq('passivePerception', s.passivePerception, e.passivePerception);
  eq('ac', s.ac.value, e.ac);
  eq('hpMax', s.hpMax.value, e.hpMax);
  eq('speed', s.speed.walk?.value, e.speed);
  eq('darkvision', s.senses.darkvision ?? 0, e.darkvision);
  eq('weaponMastery', s.weaponMasteryCount, e.weaponMastery);

  const sc = e.spellcasting;
  const line = s.spellcasting[0];
  if (!sc) eq('spellcasting', line ? line.classRef.name : null, null);
  else if (!line) out.push('spellcasting: app none, truth caster');
  else {
    eq('spellcasting.ability', line.ability, sc.ability);
    eq('spellcasting.dc', line.saveDc, sc.dc);
    eq('spellcasting.attack', line.attackBonus, sc.attack);
    eq('spellcasting.prepared', line.prepared ?? line.known, sc.prepared);
    if (sc.cantrips) eq('spellcasting.cantrips', line.cantrips ?? 0, sc.cantrips);
    if (sc.pact) eq('spellcasting.pact', s.pactMagic && { slots: s.pactMagic.slots, level: s.pactMagic.slotLevel }, sc.pact);
    else eq('spellcasting.slots', s.spellSlots, sc.slots);
  }

  // Spells granted by the subclass itself or one of its features (not species, feats or class).
  // Always prepared, or known (a subclass cantrip) — not ritual-only or once-a-day innate casting.
  const appSubclassSpells = [...new Set(s.spells.filter(x => (x.mode === 'alwaysPrepared' || x.mode === 'known') && /(^|\/)subclass(feature)?:/i.test(x.source.featureInstanceId)).map(x => lc(x.spell.name)))].sort();
  eq('alwaysPrepared', appSubclassSpells, e.alwaysPrepared.map(lc).sort());

  for (const [key, max] of Object.entries(e.resources)) {
    const re = RESOURCE_MATCH[key];
    const hit = s.resources.find(r => re.test(r.label) || re.test(r.id));
    eq(`resources.${key}`, hit?.max ?? null, max);
  }

  const attunedNames = record.inventory.filter(i => i.attuned).map(i => t.equipment.find(g => itemKey(g.ref) === itemKey(i.itemRef))?.name);
  eq('attuned', attunedNames, e.attuned);
  eq('refusedAttunements', refused, t.equipment.filter(g => g.overLimit).map(g => g.name));
  if (warnings.includes('attunementLimit')) out.push('warnings: attunementLimit raised although only three items are attuned');
  return out;
}
