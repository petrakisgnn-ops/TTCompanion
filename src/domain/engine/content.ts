import { refKey, type RefId } from '../reference/types';
import type { ChoiceDef, ChoiceOption, ClassDef, Feature, FeatureId, ItemEffects, OriginKind, ProficiencyLevel } from './types';

/** Armor data the engine needs for AC. Same shape as `rules/ac.ts` ItemArmor. */
export interface ArmorStats {
  kind: 'light' | 'medium' | 'heavy' | 'shield';
  ac: number;
  dexCap?: number;
  bonus?: number;
  /** Heavy armor's Strength requirement: below it, the wearer's Speed drops by 10 feet. */
  strength?: number;
}

/**
 * Read-only access to normalized content. The engine depends on this interface only (DIP):
 * tests use the in-memory implementation below; the app will use one backed by the compiler's
 * output in IndexedDB.
 */
export interface ContentIndex {
  getClass(ref: RefId): ClassDef | undefined;
  getFeature(id: FeatureId): Feature | undefined;
  /** Root features of an origin (a species' traits, a class's features at every level, …). */
  featuresOf(kind: OriginKind, ref: RefId): Feature[];
  armor(itemRef: RefId): ArmorStats | undefined;
  /** Bonuses and other effects of a (magic) item while equipped. */
  itemEffects(itemRef: RefId): ItemEffects | undefined;
  resolveOptions(choice: ChoiceDef): ChoiceOption[];
}

export const SKILL_ABILITY: Readonly<Record<string, 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha'>> = {
  'Acrobatics': 'dex',
  'Animal Handling': 'wis',
  'Arcana': 'int',
  'Athletics': 'str',
  'Deception': 'cha',
  'History': 'int',
  'Insight': 'wis',
  'Intimidation': 'cha',
  'Investigation': 'int',
  'Medicine': 'wis',
  'Nature': 'int',
  'Perception': 'wis',
  'Performance': 'cha',
  'Persuasion': 'cha',
  'Religion': 'int',
  'Sleight of Hand': 'dex',
  'Stealth': 'dex',
  'Survival': 'wis',
};
export const SKILLS = Object.keys(SKILL_ABILITY);

/** Option list for "pick N skills" — shared by every ContentIndex implementation. */
export function skillOptions(from: string[] | undefined, level: ProficiencyLevel = 'proficient'): ChoiceOption[] {
  return (from && from.length ? from : SKILLS).map(skill => ({
    id: skill,
    label: skill,
    effects: [{ kind: 'proficiency', category: 'skill', value: skill, level }],
  }));
}

export interface InMemoryContentInput {
  classes: ClassDef[];
  features: Feature[];
  armor?: { ref: RefId; stats: ArmorStats }[];
  items?: { ref: RefId; effects: ItemEffects }[];
  /** Feat feature id → its categories ("Origin", "General", "Fighting Style", …). */
  featCategories?: Record<FeatureId, string[]>;
  /** Resolves a spell filter ("level=0|class=Wizard") to spells; required for `{ query: 'spell' }` choices. */
  spellsMatching?: (filter: string) => { ref: RefId; label: string }[];
}

/** Simple ContentIndex over arrays — for tests and for small hand-authored content packs. */
export function createInMemoryContent(input: InMemoryContentInput): ContentIndex {
  const classes = new Map(input.classes.map(c => [refKey(c.ref), c]));
  const features = new Map(input.features.map(f => [f.id, f]));
  const armor = new Map((input.armor ?? []).map(a => [refKey(a.ref), a.stats]));
  const items = new Map((input.items ?? []).map(i => [refKey(i.ref), i.effects]));
  const roots = new Map<string, Feature[]>();
  for (const f of input.features) {
    if (f.parent) continue; // sub-features are reached through their parent only
    const key = `${f.origin.kind}:${refKey(f.origin.ref)}`;
    roots.set(key, [...(roots.get(key) ?? []), f]);
  }

  return {
    getClass: ref => classes.get(refKey(ref)),
    getFeature: id => features.get(id),
    featuresOf: (kind, ref) => roots.get(`${kind}:${refKey(ref)}`) ?? [],
    armor: ref => armor.get(refKey(ref)),
    itemEffects: ref => items.get(refKey(ref)),
    resolveOptions(choice) {
      const o = choice.options;
      if (Array.isArray(o)) return o;
      switch (o.query) {
        case 'skill':
          return skillOptions(o.from, o.level);
        case 'feat':
          return [...(o.extra ?? []), ...Object.entries(input.featCategories ?? {})
            .filter(([, cats]) => !o.categories || cats.some(c => o.categories!.includes(c)))
            .map(([id]) => ({ id, label: features.get(id)?.name ?? id, features: [id] }))];
        case 'subclass': {
          // A subclass "option" grants all of that subclass's features (gated by class level later).
          const subs = new Map<string, Feature[]>();
          for (const f of input.features) {
            if (f.origin.kind !== 'subclass') continue;
            const owner = f.origin.classRef;
            if (owner && refKey(owner) !== refKey(o.classRef)) continue;
            const k = refKey(f.origin.ref);
            subs.set(k, [...(subs.get(k) ?? []), f]);
          }
          return [...subs.values()].map(fs => ({
            id: refKey(fs[0].origin.ref),
            label: fs[0].origin.ref.name,
            features: fs.map(f => f.id),
          }));
        }
        case 'spell':
          return (input.spellsMatching?.(o.filter) ?? []).map(s => ({
            id: refKey(s.ref),
            label: s.label,
            effects: [{ kind: 'spell' as const, spell: s.ref, ...o.grant }],
          }));
      }
    },
  };
}
