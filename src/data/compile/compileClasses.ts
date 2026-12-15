/**
 * 5etools class files (+ optionalfeatures.json) → engine Features and ClassDefs.
 *
 * Per class version (Fighter|PHB, Fighter|XPHB, …):
 *   class:<ref>                  root, grants everything below (gated by class level)
 *   class:<ref>#proficiencies    starting-class proficiencies (when: startingClass)
 *   class:<ref>#multiclass       multiclass proficiencies      (when: multiclass)
 *   class:<ref>#spellcasting     Spellcasting / Pact Magic
 *   class:<ref>#table            resources & numbers read from the class table
 *   class:<ref>#progression      feat / optional-feature picks not tied to a named feature
 *   classfeature:<uid>           one per class feature, with its choices (ASI, Expertise, options, subclass)
 *   subclass:<ref>@<classRef>    one per subclass offered by that class version; grants its features
 *   subclassfeature:<uid>        one per subclass feature
 *   optional:<ref>               invocations, maneuvers, metamagic, 2014 fighting styles, …
 */
import { refKey, type Entry, type RefId } from '../../domain/reference/types';
import type { Ability, CasterProgression, ChoiceDef, ChoiceOption, ClassDef, Effect, Feature, ScalingValue } from '../../domain/engine';
import {
  parseClassFeatureUid, parseSubclassFeatureUid, resolveClassJsonCopies, subclassOptions,
  type ClassJson, type RawClassFeature, type RawSubclassEntry, type RawSubclassFeature,
} from '../../domain/reference/classFeatures';
import { entryEdition, matchesEdition, type Edition } from '../../domain/rules/edition';
import { TABLE_RESOURCES } from './classPatches';
import { CompileSink, compileEntity } from './entity';
import { compileArmor, compileSkills, compileTools } from './grants';
import { featCategoryLabel, rootId } from './ids';
import { isAbility, titleCase, weaponName } from './names';
import { ChoiceIds, asStrings, isRaw, mergePieces, str, type Piece, type Raw } from './piece';
import { WOW_BOOK, WOW_CLASS_BASES, WOW_SOURCE, isWowPointerClass } from '../../domain/rules/wowClasses';

export interface CompiledClasses {
  features: Feature[];
  classes: ClassDef[];
  /** Class versions compiled, for pickers. */
  classList: { ref: RefId; edition: Edition; reprintedAs?: unknown; hitDie: number }[];
  /** D&D: World of Warcraft classes that are a D&D class + specialization (Mage = Wizard), for pickers. */
  wowClasses: { name: string; base: RefId; specializations: string[] }[];
}

interface OptionalFeatureRaw extends Raw {
  name: string;
  source: string;
  featureType?: string[];
  reprintedAs?: unknown;
}

const lc = (s: string | undefined) => (s ?? '').toLowerCase();
const eq = (a: string | undefined, b: string | undefined) => lc(a) === lc(b);

/** "{@filter Cantrips|spells|…}" → "Cantrips". */
const stripTags = (s: string): string => s.replace(/\{@\w+ ([^|}]*)[^}]*\}/g, '$1').trim();

/** A class-table cell → number ("2", "+10 ft.", "Unlimited" → 0, {value: 2}). */
function cellNumber(cell: unknown): number {
  if (typeof cell === 'number') return cell;
  if (typeof cell === 'string') { const m = /-?\d+/.exec(stripTags(cell)); return m ? Number(m[0]) : 0; }
  if (isRaw(cell)) {
    if (typeof cell.value === 'number') return cell.value;
    if (isRaw(cell.toRoll) || Array.isArray(cell.toRoll)) return 0;
  }
  return 0;
}

/** Progression { "3": 2, "10": 3 } (totals from that level) or [n per level] → 20-row table. */
function progressionTable(p: unknown): number[] {
  if (Array.isArray(p)) return Array.from({ length: 20 }, (_, i) => (typeof p[i] === 'number' ? (p[i]) : 0));
  if (!isRaw(p)) return Array(20).fill(0) as number[];
  const steps = Object.entries(p).map(([k, v]) => [Number(k), typeof v === 'number' ? v : 0] as const).sort((a, b) => a[0] - b[0]);
  return Array.from({ length: 20 }, (_, i) => steps.reduce((acc, [at, n]) => (i + 1 >= at ? n : acc), 0));
}
const firstLevel = (table: number[]) => table.findIndex(n => n > 0) + 1;
const byLevel = (table: number[]): ScalingValue => ({ kind: 'byLevel', table });

/** 2014 prepared formula "<$level$> / 2 + <$cha_mod$>" → ScalingValue (minimum 1). */
function preparedFormula(formula: string): ScalingValue | undefined {
  const m = /<\$level\$>\s*(?:\/\s*(\d+))?\s*\+\s*<\$(\w{3})_mod\$>/.exec(formula);
  if (!m || !isAbility(m[2])) return undefined;
  return { kind: 'sum', min: 1, parts: [{ kind: 'perLevel', amount: 1, divisor: m[1] ? Number(m[1]) : 1 }, { kind: 'abilityMod', ability: m[2] }] };
}

/** Weapon proficiency strings: "simple", "martial", "{@item shortsword|phb|shortswords}", { proficiency, full }. */
function weaponLabel(w: unknown): string | undefined {
  const raw = typeof w === 'string' ? w : isRaw(w) && typeof w.proficiency === 'string' ? w.proficiency : undefined;
  if (!raw) return undefined;
  if (raw === 'simple') return 'Simple weapons';
  if (raw === 'martial') return 'Martial weapons';
  const item = /\{@item ([^|}]+)/.exec(raw);
  return item ? weaponName(item[1]) : titleCase(stripTags(raw));
}

/** startingProficiencies / multiclassing.proficienciesGained → one Piece. */
function proficiencyPiece(block: Raw, saves: string[] = []): Piece {
  const ids = new ChoiceIds();
  const blocks = (v: unknown): Raw[] => (Array.isArray(v) ? v.filter(isRaw) : []);
  const pieces: Piece[] = [];
  pieces.push({ effects: saves.filter(isAbility).map(a => ({ kind: 'proficiency', category: 'save', value: a })), choices: [], grants: [], unsupported: [] });
  for (const b of blocks(block.skills)) pieces.push(compileSkills(b, ids));
  const armorBlocks = blocks(block.armorProficiencies);
  if (armorBlocks.length) for (const b of armorBlocks) pieces.push(compileArmor(b, ids));
  const weapons = (Array.isArray(block.weapons) ? block.weapons : []).map(weaponLabel).filter((x): x is string => !!x);
  pieces.push({ effects: weapons.map(w => ({ kind: 'proficiency', category: 'weapon', value: w })), choices: [], grants: [], unsupported: [] });
  for (const b of blocks(block.toolProficiencies)) pieces.push(compileTools(b, ids));
  return mergePieces(...pieces);
}

/** Options embedded in a feature's entries: { type: 'options', count, entries: [{ type: 'refClassFeature' | … }] }. */
function findOptionBlocks(entries: unknown): Raw[] {
  const out: Raw[] = [];
  const walk = (e: unknown) => {
    if (Array.isArray(e)) { e.forEach(walk); return; }
    if (!isRaw(e)) return;
    if (e.type === 'options') out.push(e);
    else if (e.entries) walk(e.entries);
  };
  walk(entries);
  return out;
}

export interface ClassSources {
  /** Parsed class-*.json files. */
  classFiles: ClassJson[];
  optionalFeatures: OptionalFeatureRaw[];
}

/**
 * WoW specializations with features of their own that the data files under a WoW pointer class
 * (the Evoker's Draconic Sorcery) belong to the D&D class it points at: copy them into that class's
 * file, as subclasses of it, so its subclass choice offers them.
 */
function rehomeWowSubclasses(files: ClassJson[], copies: ReadonlySet<string>): ClassJson[] {
  const moved = files.flatMap(f => (f.subclass ?? []).filter(s =>
    s.source === WOW_SOURCE && (s.subclassFeatures?.length ?? 0) > 0 && !copies.has(wowSubclassKey(s))
    && isWowPointerClass({ name: s.className ?? '', source: s.classSource ?? '' })));
  if (!moved.length) return files;
  return files.map(f => {
    const extra = moved.flatMap(s => {
      const base = WOW_CLASS_BASES[s.className!];
      return (f.class ?? []).some(c => eq(c.name, base.name) && eq(c.source, base.source)) ? [{ ...s, className: base.name, classSource: base.source }] : [];
    });
    return extra.length ? { ...f, subclass: [...(f.subclass ?? []), ...extra] } : f;
  });
}

/** A `_copy` record that changes nothing: no fields of its own and no `_mod`. */
function isPureCopy(s: RawSubclassEntry): boolean {
  const { _copy: copy, name: _n, source: _s, shortName: _sh, className: _c, classSource: _cs, ...own } = s as RawSubclassEntry & { _copy?: { _mod?: object } };
  void _n; void _s; void _sh; void _c; void _cs;
  return !!copy && !copy._mod && Object.keys(own).length === 0;
}

const wowSubclassKey = (s: RawSubclassEntry) => `${refKey({ name: s.name, source: s.source })}|${s.className ?? ''}|${s.classSource ?? ''}`;

export function compileClasses(raw: ClassSources, sink = new CompileSink()): CompiledClasses {
  const start = sink.features.length;
  const done = new Set<string>();
  const classes: ClassDef[] = [];
  const classList: CompiledClasses['classList'] = [];

  // ── Optional features (shared across classes) ──
  for (const o of raw.optionalFeatures) {
    compileEntity(sink, 'optional', { name: o.name, source: o.source }, o.name, o);
  }
  const optionalId = (ref: RefId) => rootId('optional', ref);

  // The 2014 "take an ASI instead of a feat" option.
  sink.add({
    id: 'asi:2014', parent: 'asi', name: 'Ability Score Improvement',
    origin: { kind: 'feat', ref: { name: 'Ability Score Improvement', source: 'PHB' } }, effects: [],
    choices: [{
      id: 'asi', prompt: 'Increase one score by 2, or two scores by 1', count: 2, allowDuplicates: true, maxPerOption: 2,
      options: (['str', 'dex', 'con', 'int', 'wis', 'cha'] as Ability[]).map(a => ({ id: a, label: a.toUpperCase(), effects: [{ kind: 'abilityScore', ability: a, op: 'add', value: 1 }] })),
    }],
  });

  // Features are looked up across ALL files: some classes reuse another file's features (the World of Warcraft Death Knight is built on the 2024 Paladin).
  const classPool = raw.classFiles.flatMap(f => f.class ?? []);
  // WoW subclasses that only copy another subclass, unchanged ("Oath of Devotion" under the WoW
  // Paladin), are pointers, not content: the original is offered instead. Read before copies are
  // resolved. Copies that add or change features (WoW Draconic Sorcery) are real subclasses.
  const wowSubclassCopies = new Set(raw.classFiles.flatMap(f => (f.subclass ?? [])
    .filter(s => s.source === WOW_SOURCE && isPureCopy(s))
    .map(wowSubclassKey)));
  const subclassPool = raw.classFiles.flatMap(f => f.subclass ?? []);
  const files = rehomeWowSubclasses(raw.classFiles.map(f => resolveClassJsonCopies(f, classPool, subclassPool)), wowSubclassCopies);
  /** The file that defines a class (for classes that include another class's subclasses). */
  const fileOfClass = (ref: RefId) => files.find(f => (f.class ?? []).some(c => eq(c.name, ref.name) && eq(c.source, ref.source)));
  const wowClasses = files.flatMap(f => (f.class ?? []).filter(isWowPointerClass).map(c => ({
    name: c.name,
    base: WOW_CLASS_BASES[c.name],
    specializations: (f.subclass ?? []).filter(s => eq(s.className ?? '', c.name) && s.classSource === WOW_SOURCE).map(s => s.name),
  })));
  const allClassFeatures = files.flatMap(f => f.classFeature ?? []);
  const allSubclassFeatures = files.flatMap(f => f.subclassFeature ?? []);
  /** Features granted through another feature's text — a root must not grant them again (they'd apply twice). */
  const referencedByText = new Set<string>();

  for (const json of files) {
    const classFeatureRecord = (uid: string): RawClassFeature | undefined => {
      const u = parseClassFeatureUid(uid);
      const pool = allClassFeatures.filter(f => eq(f.name, u.name) && eq(f.className, u.className) && eq(f.classSource ?? 'PHB', u.classSource));
      return pool.find(f => f.level === u.level && eq(f.source ?? u.classSource, u.source)) ?? pool.find(f => f.level === u.level) ?? pool[0];
    };
    const subclassFeatureRecord = (uid: string): RawSubclassFeature | undefined => {
      const u = parseSubclassFeatureUid(uid);
      const pool = allSubclassFeatures.filter(f => eq(f.name, u.name) && eq(f.subclassShortName, u.subclassShortName) && eq(f.subclassSource, u.subclassSource) && eq(f.classSource ?? 'PHB', u.classSource));
      return pool.find(f => f.level === u.level && eq(f.source ?? u.subclassSource, u.source)) ?? pool.find(f => f.level === u.level) ?? pool[0];
    };
    const cfIdBase = (f: RawClassFeature) => `classfeature:${f.name}|${f.className}|${f.classSource ?? 'PHB'}|${f.level}|${f.source ?? f.classSource ?? 'PHB'}`.toLowerCase();
    const scfIdBase = (f: RawSubclassFeature) =>
      `subclassfeature:${f.name}|${f.className ?? ''}|${f.classSource ?? 'PHB'}|${f.subclassShortName ?? ''}|${f.subclassSource}|${f.level}|${f.source ?? f.subclassSource}`.toLowerCase();

    for (const cls of json.class ?? []) {
      const classRef: RefId = { name: cls.name, source: cls.source };
      const edition: Edition = entryEdition(cls);
      const root = rootId('class', classRef);
      if (isWowPointerClass(classRef)) continue; // a WoW Mage is built as a Wizard (see wowClasses)
      if (done.has(root)) continue;
      done.add(root);
      const origin = { kind: 'class' as const, ref: classRef };
      // A feature belongs to the class that defines it. Another class reusing it (the WoW Death
      // Knight, built on the 2024 Paladin) gets its own copy, so neither class's choices, edition rules or
      // table columns leak into the other: the owner keeps the plain id, the borrower "…@class:<ref>".
      const owns = (f: { className?: string; classSource?: string }) => eq(f.className ?? '', cls.name) && eq(f.classSource ?? 'PHB', cls.source);
      const scoped = (base: string, f: { className?: string; classSource?: string }) => (owns(f) ? base : `${base}@${rootId('class', classRef)}`);
      const cfIdOf = (f: RawClassFeature) => scoped(cfIdBase(f), f);
      const scfIdOf = (f: RawSubclassFeature) => scoped(scfIdBase(f), f);
      const grants: string[] = [];
      const optionalProgressionNames = new Set(((cls.optionalfeatureProgression as Raw[] | undefined) ?? []).map(p => str(p.name)));

      const hitDie = isRaw(cls.hd) && typeof cls.hd.faces === 'number' ? cls.hd.faces : 8;
      classes.push({ ref: classRef, hitDie });
      classList.push({ ref: classRef, edition, reprintedAs: cls.reprintedAs, hitDie });

      const sub = (suffix: string, name: string, f: Partial<Feature>) => {
        const feature = sink.add({ id: `${root}#${suffix}`, parent: root, name, origin, effects: [], choices: [], ...f });
        grants.push(feature.id);
        return feature;
      };

      // Proficiencies.
      const start = proficiencyPiece(isRaw(cls.startingProficiencies) ? cls.startingProficiencies : {}, Array.isArray(cls.proficiency) ? cls.proficiency as string[] : []);
      sub('proficiencies', `${cls.name} Proficiencies`, { level: 1, when: 'startingClass', effects: start.effects, choices: start.choices });
      const mcBlock = isRaw(cls.multiclassing) && isRaw(cls.multiclassing.proficienciesGained) ? cls.multiclassing.proficienciesGained : {};
      const mc = proficiencyPiece(mcBlock);
      sub('multiclass', `${cls.name} Multiclass Proficiencies`, { level: 1, when: 'multiclass', effects: mc.effects, choices: mc.choices });

      // Spellcasting.
      const casting = spellcastingEffect(cls, classRef, cls.classTableGroups);
      if (casting) sub('spellcasting', cls.casterProgression === 'pact' ? 'Pact Magic' : 'Spellcasting', { level: casting.level, effects: [casting.effect] });
      if (casting && usesSpellbook(cls)) sub('spellbook', 'Spellbook', { level: 1, choices: spellbookChoices(str(cls.name)) });

      // Class-table resources.
      const tableEffects = tableColumnEffects(cls.classTableGroups, edition);
      if (tableEffects.length) sub('table', `${cls.name} Table`, { level: 1, effects: tableEffects });

      // ASI / feat choices.
      const featProgression = (cls.featProgression as Raw[] | undefined) ?? [];
      const hasFightingStyleFeats = featProgression.some(fp => (fp.category as string[] | undefined)?.some(c => c.startsWith('FS')));
      const asiChoice = (): ChoiceDef => edition === '5.5e'
        ? { id: 'feat', prompt: 'Choose a feat (Ability Score Improvement or another feat)', count: 1, options: { query: 'feat', categories: ['General', 'Origin', ...(hasFightingStyleFeats ? ['Fighting Style'] : [])] } }
        : { id: 'feat', prompt: 'Ability Score Improvement (or a feat)', count: 1, options: { query: 'feat', categories: ['Any'], extra: [{ id: 'asi', label: 'Ability Score Improvement', features: ['asi:2014'] }] } };

      // Picks attached to a same-named class feature, or to #progression.
      const attached = new Map<string, ChoiceDef[]>(); // lowercase feature name → choices
      const loose: ChoiceDef[] = [];
      const attach = (name: string, choice: ChoiceDef) => {
        const listed = (cls.classFeatures ?? []).some(r => eq(parseClassFeatureUid(typeof r === 'string' ? r : r.classFeature).name, name));
        if (listed) attached.set(lc(name), [...(attached.get(lc(name)) ?? []), choice]);
        else loose.push(choice);
      };
      featProgression.forEach((fp, i) => {
        const table = progressionTable(fp.progression);
        const categories = [...new Set(((fp.category as string[] | undefined) ?? []).map(featCategoryLabel))];
        // 2024 Epic Boon: "an Epic Boon feat or another feat of your choice for which you qualify".
        if (edition === '5.5e' && categories.includes('Epic Boon')) {
          categories.push('General', 'Origin', ...(hasFightingStyleFeats ? ['Fighting Style'] : []));
        }
        attach(str(fp.name), {
          id: `featProgression${i}`, prompt: `${str(fp.name)}: choose a feat`, count: byLevel(table), minLevel: firstLevel(table),
          options: { query: 'feat', categories },
        });
      });
      ((cls.optionalfeatureProgression as Raw[] | undefined) ?? []).forEach((op, i) => {
        const choice = optionalFeatureChoice(op, `optionalProgression${i}`, raw.optionalFeatures, edition, optionalId);
        if (choice) attach(str(op.name), choice);
      });
      if (loose.length) sub('progression', `${cls.name} Choices`, { choices: loose });

      // Subclasses offered by this class version.
      const subclassRoot = (s: RefId) => `subclass:${refKey(s)}@${refKey(classRef)}`;
      // Its own subclasses, plus those of any class it includes ("includeSubclassesFrom": a WoW
      // Hunter offers the Ranger's). Featureless WoW entries only point at those, so they're skipped.
      const sources: { ref: RefId; file: ClassJson; classSource: string; own: boolean }[] = [
        ...subclassOptions(json, cls.source, edition).map(ref => ({ ref, file: json, classSource: cls.source, own: true })),
        ...asStrings(cls.includeSubclassesFrom).flatMap(uid => {
          const [name = '', source = 'PHB'] = uid.split('|');
          const file = fileOfClass({ name, source });
          return file ? subclassOptions(file, source, edition).map(ref => ({ ref, file, classSource: source, own: false })) : [];
        }),
      ].filter(s => {
        const entry = (s.file.subclass ?? []).find(x => eq(x.name, s.ref.name) && eq(x.source, s.ref.source) && eq(x.classSource ?? 'PHB', s.classSource));
        const pointer = s.ref.source === WOW_SOURCE
          && (!(entry?.subclassFeatures?.length) || (!!entry && wowSubclassCopies.has(wowSubclassKey(entry))));
        return !pointer;
      // A class's own subclass wins over an included one of the same name (the WoW Hunter's own
      // "Beast Master" over the Ranger's).
      }).filter((s, _i, all) => s.own || !all.some(o => o.own && eq(o.ref.name, s.ref.name)));
      const offered = sources.map(s => s.ref);
      // Same-named versions (Draconic Sorcery from the PHB and from D&D: World of Warcraft) are told apart by book.
      const label = (s: RefId) => (offered.filter(o => eq(o.name, s.name)).length > 1 && s.source === WOW_SOURCE ? `${s.name} (${WOW_BOOK})` : s.name);
      const subclassChoiceOptions: ChoiceOption[] = offered.map(s => ({ id: refKey(s), label: label(s), features: [subclassRoot(s)] }));

      // Class features.
      const ensureClassFeature = (uid: string, listedName?: string, isSubclassGate = false): string | undefined => {
        const rec = classFeatureRecord(uid);
        if (!rec) { sink.unsupported.push({ featureId: root, key: 'classFeatures', detail: `missing class feature ${uid}` }); return undefined; }
        const id = cfIdOf(rec);
        if (done.has(id)) return id;
        done.add(id);
        const choices: ChoiceDef[] = [];
        const name = rec.name;
        if (name === 'Ability Score Improvement') choices.push(asiChoice());
        if (name === 'Expertise') choices.push({ id: 'expertise', prompt: 'Expertise in 2 of your skill proficiencies', count: 2, options: { query: 'skill', level: 'expertise' } });
        if (isSubclassGate && subclassChoiceOptions.length) choices.push({ id: 'subclass', prompt: `Choose your ${str(cls.subclassTitle) || 'subclass'}`, count: 1, options: subclassChoiceOptions });
        if (listedName) choices.push(...(attached.get(lc(listedName)) ?? []));
        const effects: Effect[] = [];
        if (name === 'Weapon Mastery' && edition === '5.5e') effects.push({ kind: 'weaponMastery', count: 2 });
        choices.push(...optionBlockChoices(rec.entries, optionalProgressionNames.has(name), ensureClassFeature, ensureSubclassFeatureGlobal));
        const fixed = fixedRefGrants(rec.entries, ensureClassFeature, ensureSubclassFeatureGlobal);
        fixed.forEach(f => referencedByText.add(f));
        sink.add({
          id, parent: root, name, origin, level: rec.level, effects, choices, ...(fixed.length ? { grants: fixed } : {}),
          ...(Array.isArray(rec.entries) ? { entries: rec.entries } : {}),
        });
        return id;
      };

      const ensureSubclassFeature = (uid: string, subRef: RefId): string | undefined => {
        const rec = subclassFeatureRecord(uid);
        if (!rec) { sink.unsupported.push({ featureId: subclassRoot(subRef), key: 'subclassFeatures', detail: `missing subclass feature ${uid}` }); return undefined; }
        const id = scfIdOf(rec);
        if (done.has(id)) return id;
        done.add(id);
        const choices = optionBlockChoices(rec.entries, false, ensureClassFeature, u => ensureSubclassFeature(u, subRef));
        if (rec.name === 'Expertise') choices.push({ id: 'expertise', prompt: 'Expertise in 2 of your skill proficiencies', count: 2, options: { query: 'skill', level: 'expertise' } });
        // The subclass's header feature ("Champion", level 3) references its real features in its text — those are always granted.
        const fixed = fixedRefGrants(rec.entries, ensureClassFeature, u => ensureSubclassFeature(u, subRef));
        fixed.forEach(f => referencedByText.add(f));
        sink.add({
          id, parent: subclassRoot(subRef), name: rec.name, origin: { kind: 'subclass', ref: subRef, classRef }, level: rec.level,
          effects: [], choices, ...(fixed.length ? { grants: fixed } : {}), ...(Array.isArray(rec.entries) ? { entries: rec.entries } : {}),
        });
        return id;
      };
      // Option blocks inside class features can reference subclass features (rare) — resolve against this class's records.
      function ensureSubclassFeatureGlobal(uid: string) {
        const u = parseSubclassFeatureUid(uid);
        return ensureSubclassFeature(uid, { name: u.subclassShortName, source: u.subclassSource });
      }

      let subclassGateSeen = false;
      for (const ref of cls.classFeatures ?? []) {
        const uid = typeof ref === 'string' ? ref : ref.classFeature;
        const gate = typeof ref !== 'string' && !!ref.gainSubclassFeature && !subclassGateSeen;
        if (gate) subclassGateSeen = true;
        const id = ensureClassFeature(uid, parseClassFeatureUid(uid).name, gate);
        if (id && !referencedByText.has(id)) grants.push(id);
      }

      // Subclass roots + their features.
      for (const { ref: s, file, classSource } of sources) {
        const rec: RawSubclassEntry | undefined =
          (file.subclass ?? []).find(x => eq(x.name, s.name) && eq(x.source, s.source) && eq(x.classSource ?? 'PHB', classSource))
          ?? (file.subclass ?? []).find(x => eq(x.name, s.name) && eq(x.source, s.source));
        if (!rec) continue;
        const featureIds = (rec.subclassFeatures ?? []).map(uid => ensureSubclassFeature(uid, s))
          .filter((x): x is string => !!x && !referencedByText.has(x));
        const choices = ((rec.optionalfeatureProgression as Raw[] | undefined) ?? [])
          .map((op, i) => optionalFeatureChoice(op, `optionalProgression${i}`, raw.optionalFeatures, edition, optionalId))
          .filter((c): c is ChoiceDef => !!c);
        const subCasting = rec.casterProgression ? spellcastingEffect(rec, classRef, rec.subclassTableGroups) : undefined;
        compileEntity(sink, 'subclass', s, s.name, rec, {
          id: subclassRoot(s), classRef,
          extra: { parent: root, grants: featureIds, choices, effects: subCasting ? [subCasting.effect] : [] },
        });
      }

      sink.add({
        id: root, name: cls.name, origin, effects: [], choices: [], grants,
        ...(Array.isArray(cls.entries) ? { entries: cls.entries as Entry[] } : {}),
      });
    }
  }

  return { features: sink.features.slice(start), classes, classList, wowClasses };
}

// ── helpers ────────────────────────────────────────────────────────────────

function optionalFeatureChoice(
  op: Raw, id: string, all: OptionalFeatureRaw[], edition: Edition, optionalId: (r: RefId) => string,
): ChoiceDef | undefined {
  const types = (op.featureType as string[] | undefined) ?? [];
  const table = progressionTable(op.progression);
  if (!types.length || !table.some(n => n > 0)) return undefined;
  const options = all
    .filter(o => (o.featureType ?? []).some(t => types.includes(t)))
    .filter(o => matchesEdition(o.source, o.reprintedAs, edition))
    .map(o => ({ id: refKey(o), label: o.name, features: [optionalId(o)] }));
  return { id, prompt: `${str(op.name)}: choose`, count: byLevel(table), minLevel: firstLevel(table), options };
}

/** refClassFeature / refSubclassFeature entries NOT inside an `options` block → features granted outright. */
function fixedRefGrants(
  entries: unknown,
  ensureClassFeature: (uid: string) => string | undefined,
  ensureSubclassFeature: (uid: string) => string | undefined,
): string[] {
  const out: string[] = [];
  const walk = (e: unknown) => {
    if (Array.isArray(e)) { e.forEach(walk); return; }
    if (!isRaw(e) || e.type === 'options') return;
    if (e.type === 'refSubclassFeature' && typeof e.subclassFeature === 'string') {
      const id = ensureSubclassFeature(e.subclassFeature);
      if (id) out.push(id);
    } else if (e.type === 'refClassFeature' && typeof e.classFeature === 'string') {
      const id = ensureClassFeature(e.classFeature);
      if (id) out.push(id);
    }
    if (e.entries) walk(e.entries);
  };
  walk(entries);
  return out;
}

/** `options` blocks in a feature's entries → choices granting the referenced features. */
function optionBlockChoices(
  entries: unknown, skipOptionalRefs: boolean,
  ensureClassFeature: (uid: string) => string | undefined,
  ensureSubclassFeature: (uid: string) => string | undefined,
): ChoiceDef[] {
  const out: ChoiceDef[] = [];
  findOptionBlocks(entries).forEach((block, i) => {
    const options: ChoiceOption[] = [];
    for (const e of Array.isArray(block.entries) ? block.entries : []) {
      if (!isRaw(e)) continue;
      let fid: string | undefined;
      let label = '';
      if (e.type === 'refClassFeature' && typeof e.classFeature === 'string') { fid = ensureClassFeature(e.classFeature); label = e.classFeature.split('|')[0]; }
      else if (e.type === 'refSubclassFeature' && typeof e.subclassFeature === 'string') { fid = ensureSubclassFeature(e.subclassFeature); label = e.subclassFeature.split('|')[0]; }
      else if (e.type === 'refOptionalfeature' && typeof e.optionalfeature === 'string' && !skipOptionalRefs) {
        const [name, source = 'PHB'] = e.optionalfeature.split('|');
        fid = rootId('optional', { name, source }); label = name;
      }
      if (fid) options.push({ id: fid, label, features: [fid] });
    }
    if (options.length) out.push({ id: i ? `option${i + 1}` : 'option', prompt: 'Choose an option', count: typeof block.count === 'number' ? block.count : 1, options });
  });
  return out;
}

/** Class (or caster subclass) record → Spellcasting effect, plus the level it starts at. */
/** Classes that prepare from a spellbook: the Wizard (both editions). */
const usesSpellbook = (cls: Raw): boolean => str(cls.name) === 'Wizard' && cls.casterProgression === 'full';

/**
 * The Wizard's spellbook as choices on one class feature, gated by wizard level: six 1st-level
 * spells at level 1, then two spells of a level you can cast at each wizard level after that.
 * Each choice excludes spells already written by an earlier one. Spells copied from scrolls and
 * other books are not levelling choices — they live on the character record (`copiedSpells`).
 */
export function spellbookChoices(className: string): ChoiceDef[] {
  const grant = { mode: 'spellbook' as const };
  const choices: ChoiceDef[] = [{
    id: 'spellbook1', prompt: `Spellbook: six 1st-level ${className.toLowerCase()} spells`, count: 6,
    options: { query: 'spell', filter: `level=1|class=${className}`, grant },
  }];
  for (let level = 2; level <= 20; level++) {
    const top = Math.min(9, Math.ceil(level / 2));
    const levels = Array.from({ length: top }, (_, i) => i + 1).join(';');
    choices.push({
      id: `spellbook${level}`, minLevel: level, count: 2,
      prompt: `${className} level ${level}: add two ${className.toLowerCase()} spells (level ${top === 1 ? '1' : `1–${top}`}) to your spellbook`,
      options: { query: 'spell', filter: `level=${levels}|class=${className}`, grant },
      distinctFrom: choices.map(c => c.id),
    });
  }
  return choices;
}

function spellcastingEffect(rec: Raw, classRef: RefId, tableGroups: unknown): { effect: Effect; level: number } | undefined {
  const progression = rec.casterProgression as CasterProgression | undefined;
  const ability = rec.spellcastingAbility;
  if (!progression || typeof ability !== 'string' || !isAbility(ability)) return undefined;
  const groups = Array.isArray(tableGroups) ? tableGroups.filter(isRaw) : [];

  const slotGroup = groups.find(g => Array.isArray(g.rowsSpellProgression));
  const slotTable = slotGroup ? (slotGroup.rowsSpellProgression as unknown[][]).map(r => r.map(cellNumber)) : undefined;

  let pactTable: [number, number][] | undefined;
  if (progression === 'pact') {
    for (const g of groups) {
      const labels = ((g.colLabels as string[] | undefined) ?? []).map(stripTags);
      const ci = labels.indexOf('Spell Slots'), li = labels.indexOf('Slot Level');
      if (ci >= 0 && li >= 0) pactTable = (g.rows as unknown[][]).map(r => [cellNumber(r[ci]), cellNumber(r[li])]);
    }
  }

  const cantripTable = Array.isArray(rec.cantripProgression) ? progressionTable(rec.cantripProgression) : undefined;
  const preparedTable = Array.isArray(rec.preparedSpellsProgression) ? progressionTable(rec.preparedSpellsProgression) : undefined;
  const knownTable = Array.isArray(rec.spellsKnownProgression) ? progressionTable(rec.spellsKnownProgression) : undefined;
  const prepared = preparedTable ? byLevel(preparedTable) : typeof rec.preparedSpells === 'string' ? preparedFormula(rec.preparedSpells) : undefined;

  const effect: Effect = {
    kind: 'spellcasting', classRef, ability, progression,
    ...(slotTable ? { slotTable } : {}),
    ...(pactTable ? { pactTable } : {}),
    ...(cantripTable ? { cantrips: byLevel(cantripTable) } : {}),
    ...(prepared ? { prepared } : {}),
    ...(knownTable ? { known: byLevel(knownTable) } : {}),
    ...(usesSpellbook(rec) ? { spellbook: true } : {}),
  };
  const starts = [
    slotTable ? slotTable.findIndex(r => r.some(n => n > 0)) + 1 : 0,
    pactTable ? pactTable.findIndex(r => r[0] > 0) + 1 : 0,
    cantripTable ? firstLevel(cantripTable) : 0,
  ].filter(n => n > 0);
  return { effect, level: starts.length ? Math.min(...starts) : 1 };
}

/** Class-table columns that mean something mechanical (TABLE_RESOURCES) → effects. */
function tableColumnEffects(tableGroups: unknown, edition: Edition): Effect[] {
  const effects: Effect[] = [];
  for (const g of Array.isArray(tableGroups) ? tableGroups.filter(isRaw) : []) {
    if (Array.isArray(g.rowsSpellProgression)) continue;
    const labels = ((g.colLabels as string[] | undefined) ?? []).map(stripTags);
    const rows = (g.rows as unknown[][] | undefined) ?? [];
    labels.forEach((label, ci) => {
      const meaning = TABLE_RESOURCES[`${label}@${edition === '5.5e' ? 'one' : 'classic'}`] ?? TABLE_RESOURCES[label];
      if (!meaning) return;
      const table = rows.map(r => cellNumber(r[ci]));
      if (meaning.kind === 'weaponMastery') effects.push({ kind: 'weaponMastery', count: byLevel(table) });
      else if (meaning.kind === 'unarmoredMovement') effects.push({ kind: 'modifier', target: 'speed.walk', value: byLevel(table), conditions: ['notWearingArmor', 'noShield'] });
      else effects.push({
        kind: 'resource', id: meaning.id!, label: meaning.label!, max: byLevel(table), recharge: meaning.recharge!,
        ...(meaning.shortRestRegain && edition === '5.5e' ? { shortRestRegain: meaning.shortRestRegain } : {}),
      });
    });
  }
  return effects;
}

