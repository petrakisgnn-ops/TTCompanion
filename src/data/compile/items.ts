import type { RefId } from '../../domain/reference/types';
import type { ArmorStats, Effect, EffectCondition, ItemEffects } from '../../domain/engine';
import { parseItemArmor } from '../../domain/rules/ac';
import { asStrings, isRaw, str, type Raw } from './piece';
import { isAbility } from './names';

/** Armor & shields from items-base.json (`baseitem`) and items.json (`item`, magic armor). */
export function compileArmorIndex(...itemLists: Raw[][]): { ref: RefId; stats: ArmorStats }[] {
  const out: { ref: RefId; stats: ArmorStats }[] = [];
  for (const list of itemLists) {
    for (const item of list) {
      const stats = parseItemArmor(item);
      if (stats) out.push({ ref: { name: str(item.name), source: str(item.source) }, stats });
    }
  }
  return out;
}

/** Signed number from "+2" / 2 / "-1"; 0 when absent or unparseable. */
const bonus = (v: unknown): number => {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v.replace(/\s/g, '')) : NaN;
  return Number.isFinite(n) ? n : 0;
};

/**
 * Items whose data bonus has a condition the data doesn't encode.
 * Bracers of Defense: "+2 bonus to AC if you are wearing no armor and using no shield".
 */
const AC_CONDITIONS: Record<string, EffectCondition[]> = {
  'bracers of defense': ['notWearingArmor', 'noShield'],
};

/**
 * What a magic item does while worn/wielded, from its structured data: AC (non-armor items — magic
 * armor/shields carry their bonus in ArmorStats), saving throws, spell attack, spell save DC, fixed
 * ability scores (belts, amulets: "becomes 21"), +N ability items that need attunement (Ioun stones),
 * and resistances / immunities. Consumables (manuals, tomes) and "choose" items are left out.
 */
export function compileItemEffects(...itemLists: Raw[][]): { ref: RefId; effects: ItemEffects }[] {
  const out: { ref: RefId; effects: ItemEffects }[] = [];
  for (const list of itemLists) {
    for (const item of list) {
      const effects: Effect[] = [];
      const name = str(item.name);
      const reqAttune = !!item.reqAttune;
      const ac = bonus(item.bonusAc);
      if (ac && !parseItemArmor(item)) {
        const conditions = AC_CONDITIONS[name.toLowerCase()];
        effects.push({ kind: 'modifier', target: 'ac', value: ac, ...(conditions ? { conditions } : {}) });
      }
      const save = bonus(item.bonusSavingThrow);
      if (save) effects.push({ kind: 'modifier', target: 'save', value: save });
      const spellAttack = bonus(item.bonusSpellAttack);
      if (spellAttack) effects.push({ kind: 'modifier', target: 'spellAttack', value: spellAttack });
      // Robe of the Archmagi: "If you aren't wearing armor, your base Armor Class is 15 plus your Dexterity modifier."
      if (name === 'Robe of the Archmagi') effects.push({ kind: 'acFormula', label: name, base: 15, abilities: ['dex'], allowsShield: true });
      const spellDc = bonus(item.bonusSpellSaveDc);
      if (spellDc) effects.push({ kind: 'modifier', target: 'spellSaveDc', value: spellDc });

      if (isRaw(item.ability)) {
        const ability = item.ability;
        if (isRaw(ability.static)) {
          for (const [a, v] of Object.entries(ability.static)) {
            if (isAbility(a) && typeof v === 'number') effects.push({ kind: 'abilityScore', ability: a, op: 'setMin', value: v });
          }
        } else if (reqAttune) {
          // +2 while attuned (Ioun stones, Belt of Dwarvenkind), to a maximum of 20.
          for (const [a, v] of Object.entries(ability)) {
            if (isAbility(a) && typeof v === 'number') effects.push({ kind: 'abilityScore', ability: a, op: 'add', value: v, cap: 20 });
          }
        }
      }
      for (const [field, type] of [['resist', 'resistance'], ['immune', 'immunity'], ['conditionImmune', 'conditionImmunity']] as const) {
        for (const v of asStrings(item[field])) effects.push({ kind: 'defense', type, value: v });
      }
      if (effects.length) out.push({ ref: { name, source: str(item.source) }, effects: { effects, requiresAttunement: reqAttune } });
    }
  }
  return out;
}
