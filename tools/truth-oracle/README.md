# Truth oracle

Independent "source of truth" for the subclass acceptance tests (`src/test/truth/`).

- `rules2024.py` — D&D 2024 rules transcribed from the web (D&D Beyond's official class pages and the
  community 2024 wiki, dnd2024.wikidot.com). Each table names its page. **Nothing here comes from the
  app's code or its 5etools data.**
- `generate.py` — builds one random character per 2024 Player's Handbook subclass (48): random level
  3–20, species, background, standard-array scores, ASIs, skill/expertise picks, armor, shield and
  0–4 attunement items (a 4th item is carried but can't be attuned — max 3), and computes its whole
  expected sheet: abilities, saves, skills, AC, HP, initiative, passive Perception, speed,
  darkvision, weapon masteries, spellcasting (DC, attack, cantrips, prepared, slots/pact), subclass
  always-prepared spells and limited-use resources.

Regenerate (same seed → same characters):

    python3 tools/truth-oracle/generate.py > src/test/truth/characters.json

When a test disagrees with a truth value, recheck the web page listed in that character's
`sources` before deciding whether the app or the oracle is wrong.

## The test

`src/test/truth/subclasses.truth.test.ts` (`npm run test:truth`) rebuilds every character in the
companion — `newCharacterRecord` at level 1, then `addLevel` one level at a time with each choice
answered from the truth character (`truthDriver.ts`), then the gear added, equipped and attuned
through the inventory functions (attuning a 4th item must be refused) — and compares the derived
sheet field by field.

`knownGaps.ts` lists the reviewed differences, one entry per app bug, for the characters it affects.
A second test fails if an entry no longer reproduces, so fixed bugs get their entry removed.

Set `TRUTH_LOG=1` to print each character's mismatches as JSON lines (`TRUTH|{…}`).
