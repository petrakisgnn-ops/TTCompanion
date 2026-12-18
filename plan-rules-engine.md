# Plan — Character Rules Engine (replace "push & reconcile" with "derive")

> Status: **All phases (A–F) done** (see §8) · Scope: character creation, level-up, sheet math · Leaves untouched: compendium,
> @tag renderer, dashboard engine, widgets UI, DM mode, lobby/session, repositories.

## 1. Diagnosis — why every subclass/feat combo produces new bugs

The app's architecture is mostly sound (pure `domain/`, repositories behind interfaces, registries,
golden tests). The bugs come from **one design decision in the character model**:

**Derived values are stored on the character and mutated by actions.**

| Stored on `Character` today | Really derived from |
|---|---|
| `proficiencies.skills/tools/armor/weapons/languages/expertise` | species + background + class + multiclass + feats + feature choices |
| `abilityScores` (ASI / half-feat boosts are *added in place*) | base scores + background/species boosts + ASIs + feats + items |
| `hp.max` | hit dice rolls + CON mod × level + Tough/Dwarven Toughness/etc. |
| `resources[]` (max values) | class/subclass/feat/species features at current level |
| `knownSpells` entries with `grantedBy` | species/feat/subclass spell grants |

Consequences, all visible in the code:

1. **No provenance.** A flat `skills: ['Athletics']` can't say *who* granted Athletics, so removing a
   feat or changing a choice needs ad-hoc undo logic (`reconcileGrantedProficiencies`, the `keep` list,
   the `innate-` id prefix convention, `CLASS_RESOURCE_IDS` "so it gets cleanly removed").
2. **Every action must know every side-effect.** `addClass` merges exactly one skill + one tool;
   `addFeat` takes pre-merged boosts and prof grants from the caller; `levelUp` recomputes resources but
   not proficiencies. Each new feature type = edit N actions (violates Open/Closed).
3. **Rules running inside React effects that write back to the store.** `useGrantedSpellSync` derives
   grants in a `useEffect`, then calls `addKnownSpell`/`mutate`, and depends on `character.resources`
   and `character.knownSpells`, which it itself changes. That is a feedback loop + race condition source.
4. **Raw 5etools shapes are interpreted in many places.** `parseSkillGrant`, `featRewards`,
   `grantedSpells`, `races.ts`, `classData`, `classFeatures` each re-parse the dump's irregular JSON.
   One edge case (e.g. `{uid, tag}` reprints, `_copy` records) must be fixed in several places.
5. **Per-class `switch` statements** (`computeClassResources`, `classData`, feature-choice `GRANTS`)
   — content knowledge lives in code branches instead of data.

Fixing bugs one at a time can't converge, because every fix adds another reconcile path.

## 2. Target architecture

```
 5etools JSON ──► [Content Compiler] ──► normalized Content (Feature/Effect/Choice)
                       ▲                                   │
              hand-written Patches                         ▼
          (effects the dump only has as text)   [Engine] derive(build, content)
                                                           │
 CharacterBuild (decisions only) ─────────────────────────►│
                                                           ▼
                                   DerivedSheet (+ provenance) + PendingChoices[]
                                                           │
                       UI: sheet/widgets read it · wizard/level-up resolve PendingChoices
 PlayState (hp current, used slots/resources, conditions) ─► combined at render
```

Three rules that eliminate the bug class:

- **Store decisions, never results.** The character stores *what the player chose*; everything else is
  a pure function of that.
- **One interpreter of raw data.** Only the compiler reads 5etools shapes. Everything downstream speaks
  the app's own types.
- **The UI never knows about a class.** It renders `PendingChoice`s and `DerivedSheet` generically.

### 2.1 Persisted model (replaces most of `Character`)

```ts
interface CharacterBuild {
  id: string; name: string; edition: Edition;
  abilityBase: AbilityScores;              // point-buy/array/rolled result, BEFORE any bonus
  species: RefId; lineage?: RefId;         // race/subrace
  background: RefId;
  levels: LevelEntry[];                    // one entry per character level, in order taken
  decisions: Record<ChoiceId, string[]>;   // EVERY choice, keyed by stable choice id
  inventory: InventoryItem[]; customItems?: CustomItem[];
  overrides?: ManualEffect[];              // player/DM fixes: "+1 AC from Ioun stone", homebrew
  // fluff: personality, appearance, alignment, notes, dashboard — unchanged
}

interface LevelEntry {                     // multiclass order matters (proficiencies, HP at lvl 1)
  classRef: RefId;
  hpRoll: number | 'average';
}
// subclass, ASI-or-feat, fighting style, maneuvers, expertise… are all just `decisions`.

interface PlayState {                      // the only things that change at the table
  hpCurrent: number; hpTemp: number; maxHpModifier?: number;
  hitDiceSpent: Record<string, number>;
  resourcesUsed: Record<ResourceId, number>;   // used, not remaining → max can change safely
  slotsUsed: Record<number, number>;
  conditions: string[]; concentration: RefId | null;
  deathSaves: { successes: number; failures: number };
  preparedSpells: RefId[];                 // daily choice, not build
  currency: Currency;
}
```

Storing **used** instead of **current** for resources and slots means a level-up or feat change never
needs reconciling: `remaining = derivedMax - used`, clamped.

### 2.2 Content model (compiler output)

```ts
interface Feature {
  id: FeatureId;                 // "Rage|Barbarian|XPHB|1", "Alert|XPHB", "Dwarf|XPHB:Dwarven Toughness"
  name: string; source: string; edition: Edition;
  origin: { kind: 'class'|'subclass'|'species'|'background'|'feat'|'item'|'optional'; ref: RefId };
  level?: number;                // gate (class level for class/subclass features, char level otherwise)
  effects: Effect[];
  choices: ChoiceDef[];          // each produces more Features/Effects once decided
  entries: Entry[];              // description, rendered by the existing @tag renderer
}

interface ChoiceDef {
  id: ChoiceId;                  // stable! derived from feature id + index, never from UI state
  prompt: string;
  count: number | ScalingValue;
  options: OptionQuery;          // static list OR query ("any skill", "fighting-style featureType",
                                 // "wizard spells ≤ level 1", "feats with category 'Origin'")
  grants: (picked: string) => Feature | Effect[];
}
```

### 2.3 Effect primitives (small closed set, registry-dispatched)

| Effect | Covers |
|---|---|
| `proficiency { kind, value, level?: 'prof'|'expertise'|'half' }` | skills, saves, tools, armor, weapons, languages, Jack of All Trades |
| `abilityScore { ability, op: 'add'|'set'|'max', value, cap? }` | ASIs, half-feats, backgrounds 2024, Belt of Giant Strength, Primal Champion |
| `acFormula { base, abilities[], allowsShield, requiresNoArmor }` | Unarmored Defense ×2, Draconic Resilience, Mage Armor, natural armor |
| `modifier { target, value, condition? }` | +1 AC Defense style, Tough (+2/level), Alert initiative, speed bonuses |
| `resource { id, label, max: ScalingValue, recharge }` | Rage, Ki/Focus, Sorcery Points, Superiority Dice, innate 1/LR spells |
| `spell { ref|query, mode: 'known'|'alwaysPrepared'|'innate'|'expandedList', ability?, uses? }` | domain/oath spells, Magic Initiate, Fey Touched, racial spells |
| `spellcasting { classRef, progression, ability, prepared|known table }` | class casting + multiclass slot table |
| `sense / speed / resistance / condImmunity` | Darkvision, fly speed, dwarven resilience |
| `action { name, activation, resource? }` | for the Actions/attacks widgets |
| `weaponMastery { count: ScalingValue }` | 2024 martials |
| `custom { handlerId, params }` | the escape hatch — one small handler file per truly weird feature |

`ScalingValue` = `number | { table: number[] by level } | { ability: 'cha', min: 1 } | { perLevel: n }`.
That alone deletes most of `computeClassResources`.

### 2.4 Engine (pure, in `domain/engine/`)

```ts
function derive(build: CharacterBuild, content: ContentIndex): {
  sheet: DerivedSheet;            // every value carries `sources: {featureId, amount}[]`
  pending: PendingChoice[];       // unresolved choices (drives wizard, level-up, "!" badges)
  warnings: Warning[];            // invalid decisions after content/rule changes — never silently dropped
}
```

Steps:
1. **Collect** active features: species → lineage → background → for each class, class features with
   `level <= classLevel` (+ multiclass-entry proficiency rules if not the first class) → subclass
   features → feats/optional features pulled in **by decisions** → equipped/attuned items → overrides.
2. **Expand choices**: for each `ChoiceDef`, look up `build.decisions[choice.id]`; picked options add
   their features/effects (recursively, so a feat chosen from an ASI that offers a choice of skill works
   with no special code); missing picks become `PendingChoice`s.
3. **Apply effects in fixed stages**: ability scores (base → add → set/max → cap) → modifiers that read
   ability mods → proficiencies (highest level wins) → AC (best formula, then modifiers) → HP → resources
   → spellcasting/slots → spells.
4. **Return** the sheet with provenance. Memoize per `(build, contentVersion)` with a selector/hook.

Each effect kind is a handler registered in a map — the same pattern as your `TagRegistry` and widget
registry. A new effect kind is a registration, not an engine edit.

## 3. What happens to the existing code

| Area | Verdict |
|---|---|
| `app/`, `rendering/`, `widgets/` (UI), `features/compendium`, `features/dashboard`, `features/dm`, `features/session`, `data/repositories`, lobby/Firebase | **Keep as is** |
| Pure helpers in `rules/index.ts`, `edition.ts`, `dice`, `spellSlots` tables, `parseItemArmor`, `magicVariants`, `itemSearch` | **Keep** — used by the engine |
| `parseSkillGrant`, `featRewards`, `grantedSpells`, `raceGrants`, `featAbility`, `backgroundRewards`, `classFeatures`, `optionalFeatures`, `classSpellList` | **Move into compiler adapters** — the parsing knowledge is valuable, only its location changes. Their tests come along. |
| `classResources`, `classData` switch statements, feature-choice `GRANTS` table | **Become data** (patches / ScalingValue tables) |
| `characterStore` push-actions (`addFeat`, `addClass`, `setFeatureChoice`, `levelUp` merge logic), `reconcileGrantedProficiencies`, `useGrantedSpellSync`, `upgradeReprintedSubclasses` (as runtime fix-up), `innate-` prefix logic | **Delete** after cut-over — replaced by `setDecision` + `derive` |
| `CharacterWizard`, `StepSkills` (32 KB), `AsiChoicesSection`, `LevelUpSheet`, `ClassOptionsPicker`, `FeatureChoicesPicker`, `GrantedSpellChoicePicker` | **Rewrite** around one generic `<PendingChoiceList>`; steps become "filters" of pending choices (species step = pending choices whose origin is species) |
| Golden / progression tests | **Keep and extend** — they become the acceptance suite for the engine |

Roughly: ~75% of the app stays, the character core (~25%) is rebuilt behind it.

## 4. Content compiler + patches

- `data/compile/` runs at ingest (where `data/ingest/` already runs) and writes the normalized
  `ContentIndex` into Dexie. Bump a `contentVersion` to recompile.
- One adapter per source shape: `speciesAdapter`, `backgroundAdapter`, `featAdapter`, `classAdapter`,
  `subclassAdapter`, `optionalFeatureAdapter`, `itemAdapter`. Each turns what the dump encodes
  structurally (`skillProficiencies`, `additionalSpells`, `ability`, `resist`, `darkvision`, `speed`,
  class `startingProficiencies`, `classTableGroups`, `optionalfeatureProgression`, …) into Effects/Choices.
- **Patches** (`data/patches/*.ts`): the dump stores many mechanics only as prose (Unarmored Defense,
  Jack of All Trades, Tough, Rage uses for 2014 vs 2024, Divine Order options…). Patches are a
  `Record<FeatureId, Partial<Feature>>` merged after compilation. This is where class knowledge lives —
  as data, testable, one file per class/book. Start with the books you actually play.
- **Coverage report** (dev page or test): lists features with prose but no effects, so you can see what
  is still "description only". A feature with no effects is not a bug — it's shown as text, like D&D
  Beyond does for many features.

## 5. Phases (each ends green and shippable)

**Phase A — Safety net (small)**
- Add 8–10 golden builds as fixtures: single-class 2024 (Fighter 5 Battle Master, Cleric 3 Life, Wizard 5,
  Rogue 4 with Expertise), 2014 (Barbarian 3 Totem, Warlock 5 Hexblade), multiclass (Paladin 2/Warlock 3,
  Fighter 1/Rogue 3), and feats (Magic Initiate, Fey Touched, Tough). Each with hand-checked expected
  sheet: ability scores, saves, skills, AC, HP, resources, slots, spells.

**Phase B — Types + engine skeleton**
- `domain/engine/` with types from §2, effect registry, `derive()` for ability scores, proficiencies,
  AC, HP. Unit tests per handler. No UI yet.

**Phase C — Compiler: species, backgrounds, feats**
- Move existing parsers into adapters. Golden tests for the origin parts pass.

**Phase D — Compiler: classes, subclasses, optional features, spellcasting**
- Class/subclass adapters, `ScalingValue` tables, patches for the core 12 classes (2024 first, since
  that's most of your library). All golden builds pass.

**Phase E — Store + migration**
- New `buildStore` (decisions) + `playStateStore`. `useDerivedCharacter(id)` hook (memoized).
- Migration: old `Character` → `CharacterBuild` best-effort (classes → level entries, feats/optional
  features/featureChoices → decisions). Anything that can't be inferred lands as `warnings` and the
  character shows "needs review" pending choices — never silently wrong. Keep the old record as backup.

**Phase F — UI cut-over**
- Sheet & widgets read `DerivedSheet` (mostly prop renames). Tooltips can now show provenance
  ("Athletics: Fighter, Soldier background").
- Wizard + level-up rebuilt on `<PendingChoiceList>`. Delete the reconcile code listed in §3.

**Phase G — Content breadth**
- Patches for the remaining books you own, driven by the coverage report. Pure data work.

## 6. Decisions to confirm

1. **Migrate existing characters, or recreate them?** Migration is Phase E work; if you only have a
   handful of test characters, recreating is cheaper.
2. **Multiclass HP and proficiency rules**: follow RAW strictly, with `overrides` for table rulings?
   (Recommended.)
3. **Edition mixing**: allow 2014 subclasses on 2024 classes when not reprinted (current behaviour), or
   strict per-edition?
4. **Strict validation**: does the builder *block* illegal picks (prerequisites, duplicates) or *warn*?
   Recommended: warn, because DMs house-rule.

## 7. Data note
The reference dump contains content from books you own; keep the deployed PWA private (it ships
`public/data/` to anyone who can open the URL).

## 8. Progress log

**2026-12-14 — Phase A + B landed** (`src/domain/engine/`, additive — no existing file changed)
- `derive(build, content)` → `{ sheet, pending, warnings }`, pure, no React/Dexie.
- Effect primitives + handler registry (`effectHandlers.ts`), `registerCustomEffect` escape hatch.
- Sheet sections: abilities, proficiencies/saves/skills/initiative, AC (armor, unarmored formulas,
  shield rules, conditional modifiers), HP (per-level, CON re-flow), speed, senses, resistances,
  resources (upgrade-by-redeclare), spell grants, weapon mastery. Every value carries provenance.
- Choices: static lists or queries (skill / feat / subclass), nested choices through granted
  features, duplicates/limits, pending list, orphan/invalid-pick warnings.
- Golden builds (hand-computed): Fighter 5 Champion (2024), Barbarian 3 Berserker (2014),
  Monk 2 (2024), Rogue 1 / Bard 2 multiclass (2024) + behaviour tests for the old bug classes.
  Content for them is hand-authored in `__fixtures__/content.ts`.
- Decisions taken with defaults: RAW + `overrides`; edition mixing unchanged; invalid picks warn.

**2026-12-14 — Phase C landed** (`src/data/compile/`, additive)
- `compileOrigins(raw)` compiles all races, subraces (as lineages), backgrounds and feats in the dump.
  Root feature per entity + one sub-feature per grant key; multi-block arrays become a "choose one
  variant" choice. Ids are name+source based (`feat:alert|xphb`, `background:soldier|xphb#ability`).
- Faithful grant parsing (from-lists, counts, weighted +2/+1 with distinct picks, skill/tool/language
  mixes, expertise, saves, defenses, senses, speeds, feat grants/choices, additionalSpells with level
  gates, daily/rest uses and spellcasting-ability choices). `_copy` records resolved.
- Lineages replace exactly what they `overwrite` (and the Human|PHB linked +1-to-all).
- Spell choices resolve against the real spell list per edition (`createSpellMatcher`).
- `patches.ts`: 12 prose-only mechanics (Alert, Tough, Lucky, Speedy, Defense, Mobile, Observant,
  Dwarven Toughness…). Coverage: 3 unsupported shapes left (weapon choice by item filter — needs the
  item index, Phase D), 54 description-only roots (candidates for patches, Phase G).
- Engine additions: sub-features (`parent`), `replaces`, per-choice `minLevel`, `distinctFrom`,
  spell query choices, `ability: 'choice'` for granted spells, `defense` effect (resist/immune/vuln/condition).
- Acceptance: the golden Fighter 5 rebuilt from REAL Dwarf/Soldier/Defense/Tough data matches the
  hand-computed sheet; plus Human & Variant Human (2014), Hill Dwarf, High Elf spells, Magic Initiate.

**2026-12-14 — Phase D landed** (`compileClasses.ts`, `classPatches.ts`, `items.ts`, engine spellcasting)
- Every class file compiles (PHB, XPHB, TCE/EFA artificer, and the homebrew classes): starting vs
  multiclass proficiencies, class features gated by class level, subclass choice → subclass features
  (incl. features granted through a subclass's header text), ASI (2024: feat choice; 2014: ASI or any
  feat), Expertise, "choose one" options (Divine Order, Totem Spirit…), featProgression (Fighting Style,
  Epic Boon), optionalfeatureProgression (invocations, metamagic, maneuvers, 2014 fighting styles).
- Class-table columns → resources (Rage, Focus/Ki, Sorcery Points, Channel Divinity, Wild Shape, Second
  Wind, Favored Enemy), Weapon Mastery counts, Unarmored Movement. Prose-only pools in `classPatches.ts`
  (Action Surge, Indomitable, Bardic Inspiration/Font, Lay on Hands, 2014 Channel Divinity, …). The old
  hardcoded `rules/featureChoices.ts` GRANTS table is now data (Protector, Warden).
- Spellcasting: slots from each class's own table when single-classed; the official multiclass table
  otherwise (full / ½ down / ½ up for Artificer & 2024 Paladin/Ranger / ⅓ for EK & AT); Pact Magic
  separate; cantrips, prepared (2024 table or 2014 "level/2 + mod" formula) and known counts; save DC
  and attack bonus. Real armor/shield stats from items-base/items.
- `compileContent(raw, edition)` builds the whole ContentIndex in one call.
- Acceptance: the 4 golden characters rebuilt from 100% real data match their hand-computed sheets;
  caster tests (Wizard 5, Paladin 2/Warlock 3, Cleric 3/Wizard 2, Paladin 3/Sorcerer 2, Paladin 5,
  Eldritch Knight 3); a sweep of 13,440 builds (every class × subclass × level 1–20, both editions)
  derives with no crash and no broken reference.
- Coverage: 3 weapon-by-item-filter picks and 24 spells "cast with a class resource" are reported,
  not modelled. Attacks/weapon damage are not computed yet (the existing attacks widget keeps working).

**2026-12-14 — Phase E landed** (one existing file touched: `data/db.ts`, +Dexie v3 table `characterRecords`)
- `domain/character/record.ts`: `CharacterRecord` (schema 2) = build (decisions) + `PlayState` (counts of
  USED hp/resources/slots/hit dice) + the player's own text, inventory and dashboard.
- `domain/character/play.ts`: pure table rules over a derived sheet — damage (temp first, death-save
  failures at 0), heal, temp HP (no stacking), hit dice, resources, slots, Pact Magic, short rest (incl.
  2024 "regain one"), long rest, death saves, and `viewPlay` (values clamped to current maximums).
- `domain/character/migrate.ts`: non-destructive best-effort migration of old characters: infers
  choices by answering pending choices from the old picks, back-solves base scores, keeps rolled HP as a
  labelled adjustment, carries table state over; anything unknowable stays pending + explained in notes.
- `data/content/loadContent.ts`: fetch + compile content once per session per edition.
- `stores/characterRecordStore.ts` (repository injected; in-memory in tests), hooks
  `useEngineContent` and `useDerivedCharacter` (derive memoised on build/inventory only).
- Old `Character` model, `characterStore` and all 35 consumers untouched; nothing in the UI uses the new
  path yet. Production build passes.

**2026-12-14 — Phase F1 landed** (`features/character/v2/`; edited: `App.tsx`, `CharacterListPage.tsx`)
- `ChoiceList`: one generic renderer for every engine choice (open first, finished ones collapsed with
  "Change", duplicates, search for long lists, feature descriptions). Engine now also returns
  `derive().choices` (all active choices with their picks) so decisions can be reviewed/changed.
- New wizard at `/characters/new`: name + edition → base scores (array / point buy / manual) → species
  (+ lineage) → background → class → choices. The classic wizard stays at `/characters/new-classic`.
- New sheet for engine characters (`/characters/:id` picks old/new automatically): HP (damage, heal,
  temp, hit dice, death saves), AC/init/speed/PB/passive with sources, abilities & saves, skills with
  provenance, resources (spend/restore, short/long rest), proficiencies & defenses, spellcasting
  (DC/attack/counts, slots, Pact Magic, granted spells, class spell picker for cantrips + prepared/known
  spells), features by origin, choices, notes, delete, level up / multiclass / remove last level.
- Party page lists engine characters first; every classic character has "Convert to new system".
- Verified in headless Chrome on the production build with real data: create Dwarf Fighter → choices →
  level to 3 → subclass choice appears; convert an old Fighter 5 (HP 40/59, AC 19 kept); High Elf
  Wizard with real cantrip list and spell picker. No console errors.

**2026-12-14 — Phase F2 landed** (dashboard + widgets on the engine)
- New widget contract: `WidgetProps = { instance, ch: ActiveCharacter }`. `useActiveCharacter(id)` gives
  record + derived sheet + clamped table state + compiled content + actions bound to the character.
  Widgets import no store and compute no rules.
- All 20 widgets ported (same type ids → saved layouts keep working). Notable: Combat Stats shows the
  engine's AC/initiative/speed (the old AC/speed override config is gone — use overrides); Resource
  Tracker reads derived pools (incl. 2024 "+1 on short rest"); Spell Slots include Pact Magic;
  Concentration offers learned + prepared + granted spells; "Prepared Spells" became "Spells" (learned,
  prepared, granted; picking lives on the sheet); Features groups engine features by origin; HP tracker
  has an inline short-rest panel (spend hit dice) and a max-HP modifier sheet.
- Dashboard picks among engine characters; classic characters are listed with "Convert" (the dashboard
  needs an engine character). Default layout adds a tracker per pool and spell slots for casters.
- DM roster + encounter difficulty include engine characters (`useDerivedParty`, `recordToCombatant`);
  the lobby sends the active engine character's snapshot (`useLobbyCharacter`); custom items on engine
  characters resolve in the compendium.
- Verified: widget tests (incl. "equip armor in the inventory widget → AC changes, no sync step"),
  562 tests, build, and a headless-Chrome run: create → dashboard defaults → damage/Rage → DM roster.

**Next — F3**: retire the classic system — after a last "convert all" prompt, remove `characterStore`,
the old wizard/sheet/level-up, `useGrantedSpellSync`, reconcile helpers and the now-unused rules
helpers (§3), and drop the `characters` table from the Dexie schema in a later version.

Found along the way (pre-existing, not fixed): the build is served from `/TTCompanion/` but
`BrowserRouter` has no `basename`, so deep links / refreshes on a sub-page land on the dashboard.

### F3 — classic character system retired
- **Conversion**: on startup `LegacyConversion` converts every classic character not yet converted
  (`features/character/engine/legacyConversionRules.ts`; skips ids already in a record's `migratedFrom`,
  keeps the original id so links and DM initiative still match) and shows a one-line notice. The
  classic `characters` Dexie table is **left untouched as a backup**, read only by
  `data/legacy/legacyCharacters.ts` (which carries the old save normalization).
- **Party page** is records-only; Export writes `{ version: 2, records }`; Import accepts that or a
  classic export (`{ characters }` / bare array), converting the latter.
- **Sheet** gained an Items tab (Weapon Mastery picker, inventory with custom items — ported from the
  old sheet onto `ActiveCharacter`) and Identity in Notes. Custom armor/shields/AC items now feed the
  engine through `deriveRecord` (`domain/character/deriveRecord.ts`); inventory edits are pure
  functions in `domain/character/inventory.ts`.
- **Removed**: old character store + repository, wizard (`creation/`), sheet (`sheet/`), level-up,
  granted-spell sync, `CharacterRoute`, `snapshotOf`, `pcToCombatant`, the `characters/new-classic`
  route, the classic sections of Dashboard/DM/lobby/compendium, and the rules helpers only they used
  (progression, resources, classResources, spellSlots, featureChoices, grantedSpells, raceGrants, …)
  with their tests. Remaining rules helpers are the ones the compiler/widgets use.
- Checks: tsc clean; lint clean on new/changed files (old files' error counts unchanged or lower);
  24 test files / 260 tests pass (the drop from 562 is the deleted helpers' tests); production build OK;
  headless Chrome: seeded a classic 2024 Fighter 5 → converted on load (HP 40/59, AC 16, 4 open
  choices, notes listed), original kept in `characters`, no second conversion on reload, no console errors.
- Still dead from before this work (left alone): `ReferenceRepository`/`DexieReferenceRepository`,
  `rules/backgroundRewards.ts`, `compendium/SpellDetail.tsx`. Later: drop the `characters` table in a
  future Dexie version once you're happy with the converted characters.

## 9. Backlog (reported 2026-12-14, after F3)

1. **Item bonuses beyond armor AC aren't applied.** Magic items that give AC, saving throws or
   spell save DC / spell attack (e.g. Staff of Power: +2 AC, saves, spell attacks) don't show on the
   sheet. Only armor/shield `bonusAc` and custom items' AC bonus feed the engine today
   (`domain/character/deriveRecord.ts`). Fix: compile equipped (and attuned, where required) items'
   `bonusAc`, `bonusSavingThrow`, `bonusSpellAttack`, `bonusSpellSaveDc` (+ ability-check ones) into
   modifiers, so they show with their source in the AC/save/DC breakdowns. Needs targets for saves and
   spell DC/attack in `ModifierTarget`, and attunement tracking on inventory items.
2. **Links should open as a popup.** Clicking a reference link (spell, item, feat, condition…) should
   show its details in a sheet/popup; closing it returns to the same page and scroll position,
   instead of navigating away. Applies everywhere `rendering/entryRenderer` makes links.
3. **Visible "remove character" button.** Deleting exists but is hidden at the bottom of the sheet's
   Notes tab. Add a clear delete action (e.g. in the sheet header menu and/or on the Party card),
   with a confirmation.
4. **Custom max HP adjustment.** A button to raise or lower max HP for curses/blessings (e.g. −10
   from a curse, +5 from a boon), with a note of why. The engine already supports an `hpMax`
   modifier via the build's overrides; this needs UI on the HP panel showing the adjustment
   separately from the computed max so it's easy to undo.
5. **Wizard's Scholar gives no Expertise choice.** The 2024 Wizard's Scholar feature (level 2) should
   ask for Expertise in one of Arcana, History, Investigation, Medicine, Nature or Religion (a skill
   you're proficient in). Cause: the compiler only adds an expertise choice to features literally
   named "Expertise" (`compileClasses.ts`); Scholar's grant is only in its text. Fix: a patch in
   `classPatches.ts` with a 1-pick expertise choice limited to those skills. While there, sweep for
   other features that grant expertise only in text (e.g. Ranger's Deft Explorer, Knowledge Domain's
   Blessings of Knowledge, Skill Expert/Prodigy-style feats) and add a regression test per class.
6. **Wizard needs a spellbook.** The app currently treats the Wizard like a Cleric or Druid: you can
   prepare any wizard spell of a level you can cast, straight from the whole class list
   (`ClassSpells.tsx`, prepared count from `preparedSpellsProgression`). Wizards should instead:
   - have a **spellbook**: 6 level-1 spells at level 1, +2 free spells each wizard level (of a level
     they can cast), recorded as build decisions so level-up asks for them;
   - be able to **copy found spells** (scrolls, other spellbooks) into the book at any time, with the
     cost noted (2014: 50 gp + 2 h per spell level; 2024: 50 gp + 2 h per level) — a play-time action,
     not tied to levelling;
   - **prepare only from the spellbook** (count from the class table in 2024, Int mod + level in 2014);
   - keep cantrips as known spells as now; Ritual Adept: cast rituals from the book without preparing.
   Likely shape: a `spellbook` option on the spellcasting effect (`mode: 'spellbook'`, spells gained
   per level) driving a "Spellbook" list in the Spells tab, with "prepare" picking from it.

### Backlog done (2026-12-15)
1. **Item bonuses** — the compiler turns each magic item's data into effects (`compileItemEffects`,
   `data/compile/items.ts`): non-armor AC, `save` (all saves), `spellAttack`, `spellSaveDc` (new
   `ModifierTarget`s), fixed ability scores (belts, Amulet of Health), +N ability items that need
   attunement (Ioun stones, max 20), resistances/immunities. Bracers of Defense only count without
   armor/shield. The engine applies an equipped item's effects (origin `item`) — only while attuned
   if it needs attunement; >3 attuned warns. Inventory rows show Attune/Attuned for such items;
   custom items gained Saves / Spell attack / Spell DC bonuses. Breakdowns list the item.
2. **Links open a popup** — `{@spell|item|creature|condition|feat|race|background|optfeature|skill|
   sense|action|variantrule …}` open `ReferencePopup` over the current page (stacked: a link in a popup
   opens on top; close returns to the one below, then the page). Spell/item buttons on the sheet and
   widgets use it too. Spell/Item/Monster pages now share `SpellView`/`ItemView`/`MonsterView`.
   Classes/subclasses/deities/tables stay plain text (no popup view yet).
3. **Delete character** — trash button in the sheet header and on each Party card, with confirmation.
4. **Max HP adjustment** — "Adjust max" on the HP panel: labelled ± entries stored as `hpMax` overrides,
   listed in the HP breakdown, removable.
5. **Prose-only expertise** — patches for Wizard Scholar, Ranger Deft Explorer (2024 + TCE Canny),
   Knowledge Domain (2014 + FRHoF), Scout Survivalist, Purple Dragon Knight Royal Envoy, homebrew
   Demon Hunter Deft Explorer — incl. the languages/tools those features also grant.
6. **Wizard spellbook** — a "Spellbook" class feature with one choice per wizard level (6 first-level
   spells, then 2 of a castable level; no repeats), grants with mode `spellbook`. Spells tab shows the
   book and "Copy a spell" (50 gp + 2 h per level, optional payment from the purse; stored in
   `learnedSpells`). Wizard prepares only from the book; the dashboard spell list hides unprepared
   book spells.
Checks: 28 test files / 280 tests; tsc, lint (changed files) and build clean; headless Chrome on a
converted Wizard 5: delete (card + header), max HP −5 (32→27), Staff of Power attune (AC 12→14,
saves +2), copy Shield → book → preparable, spell and rule-link popups close back to the sheet,
Scholar + 10 spellbook choices listed, no console errors.
Not done: ritual casting from the book isn't marked; "choose" ability items (Book of Vile Darkness)
and Robe of the Archmagi's base AC aren't modelled.

## 10. Acceptance tests against web-sourced truth (2026-12-15)
`tools/truth-oracle/` builds 48 characters, one per 2024 Player's Handbook subclass, from rules read
on D&D Beyond's class pages and the 2024 wiki (never the app's data): random level 3–20, species,
background, ASIs, skill/expertise picks, armor, shield and up to four attunement items. It computes
each expected sheet. `src/test/truth/` rebuilds them in the companion through level-up and the
inventory and compares ~60 values each. Two oracle errors were found and fixed by rechecking sources
(Sea druid's Shatter, order of "+2" vs "becomes 19" items). The app now refuses a 4th attunement and
the engine ignores extras.

Bugs found (all fixed — see below):
- 2024 Paladin/Ranger features resolve to the homebrew Death Knight / Demon Hunter copies: 2014-style
  feat choice, no Fighting Style (level 2), no Weapon Mastery.
- Epic Boon (19) offers only boons — the 2024 rule allows any feat you qualify for (e.g. ASI).
- Missing class features: Barbarian Fast Movement and Primal Knowledge, Ranger Roving, Monk
  Disciplined Survivor, Paladin Aura of Protection, Champion's level-7 Fighting Style.
- Jack of All Trades wrongly adds to Initiative in 2024.
- Divine Order Thaumaturge / Primal Order Magician check bonuses missing.
- Subclasses: College of Dance AC, College of Lore skills, Circle of the Land spells, Battle Master
  dice + skill, Psi Warrior/Soulknife dice, Warrior of Mercy skills, Oath of Glory speed, Gloom Stalker
  (initiative, darkvision, save, uses), Fey Wanderer (spells, skill, Cha bonus), Draconic Resilience.
- Wood Elf speed 35; heavy armor Strength speed penalty; Robe of the Archmagi base AC.
- Untracked limited uses: Innate Sorcery, species uses (Stonecunning, Giant Ancestry, Adrenaline Rush,
  Relentless Endurance) and 13 subclass ones.

### Bugs fixed (2026-12-15, same day)
All 26 bugs above are fixed; all 48 truth characters match (the only entry left in `knownGaps.ts` is
the Arcane Trickster cantrip count, which is a counting convention, not a bug).
- Class features borrowed by another class file are now copied per class (`…@class:<ref>` ids); the
  owning class keeps the plain id and its own choices. Patches apply to the copies too.
  **Side effect:** a homebrew character (Death Knight, Demon Hunter…) loses its saved picks on the
  borrowed features (ASI etc.) and is asked again.
- Engine: `skill.<name>` modifier target, `notWearingHeavyArmor` condition, heavy armor Strength
  requirement (-10 ft Speed), senses that extend an existing range (Umbral Sight).
- Epic Boon (2024) also offers General/Origin (and Fighting Style) feats.
- Patches for the class, subclass, species and item features listed above (`classPatches.ts`,
  `patches.ts`, `items.ts`), and a test that every patch targets an existing feature.

## 11. D&D: World of Warcraft as an official book (2026-12-15)

The WoW sourcebook (source `WoW`) counts as official 2024 content, next to XPHB/XDMG/XMM
(`SOURCES_2024`, `entryEdition`). It is hidden from 2014 characters.

- **Shortcut classes.** Druid, Evoker, Mage, Monk, Paladin, Priest, Rogue, Warlock and Warrior are
  WoW names for 2024 classes (`WOW_CLASS_BASES`: Mage → Wizard, Priest → Cleric, Evoker → Sorcerer,
  Warrior → Fighter, the rest → same name). They are not separate classes: the creation wizard
  offers them as shortcuts that pick the 2024 class, and the record keeps `wowClass` for display
  ("Mage (Wizard 5)").
- **Own classes.** Death Knight (Paladin), Demon Hunter and Hunter (Ranger) and Shaman (Barbarian)
  stay their own classes. They `_copy` their 2024 base from another file, which is now resolved
  (class and subclass copy pools across files), so they inherit hit die, proficiencies,
  spellcasting and tables. `includeSubclassesFrom` offers the base class's subclasses too; a class's
  own subclass beats an included one of the same name (the Hunter's own Beast Master).
- **Subclasses.** WoW subclasses that copy another unchanged are pointers and are not listed twice.
  Ones with content of their own are offered under the 2024 class (Draconic Sorcery from the
  Evoker → Sorcerer, labelled "(D&D: World of Warcraft)" when names clash).
- Tests: `data/compile/wow.realData.test.ts`.
- Side effect: WoW characters made before this change pointed at the pointer classes; they may be
  asked their choices again.
- **TODO:** acceptance tests for WoW against web-sourced characters (as in §10): the four WoW
  classes with their subclasses and the WoW subclasses under 2024 classes. Public sources are thin
  (paid book); subclasses without an independent source should be marked untested, not checked
  against our own data.

## 12. Character sheet PDF export (2026-12-19)

"PDF" button in the sheet header saves the sheet as `<name>.pdf` (A4, black on white).
Contents: header and combat strip, abilities/saves, skills, attacks, limited uses, proficiencies
and defenses, details and notes; features & traits grouped by origin; spellcasting (DC/attack,
slots, Pact Magic, every spell with level, school, time, range, duration, components and how the
character has it); inventory with attunement and currency.

- `features/character/export/sheetModel.ts` — pure: derived sheet + record + looked-up items and
  spells → `SheetModel` (numbers and strings only).
- `sheetPdfDocument.ts` — pure: `SheetModel` → pdfmake document definition (layout only).
- `exportSheetPdf.ts` — looks up items/spells, then lazy-loads pdfmake + Roboto (Greek-capable)
  and downloads. pdfmake (~315 KB gz) and fonts (~470 KB gz) are separate chunks, kept out of the
  PWA precache and cached on first export (`pdf-export` runtime cache).
- Shared helpers: `domain/reference/spellFormat.ts` (moved out of SpellDetailPage),
  `rendering/plainText.ts` (5etools markup → plain text / blocks, no React).
- Tests: `sheetPdf.realData.test.ts` (acceptance characters → model, document, real PDF render;
  `PDF_OUT=<dir>` writes the PDFs), `plainText.test.ts`.
