/**
 * Plain-text formatting of a spell's header fields (school, level, casting time, range,
 * components, duration). Shared by the spell page and the character sheet PDF.
 */

export const SCHOOL_NAMES: Readonly<Record<string, string>> = {
  A: 'Abjuration', C: 'Conjuration', D: 'Divination', E: 'Enchantment',
  V: 'Evocation',  I: 'Illusion',   N: 'Necromancy', T: 'Transmutation',
};

export const LEVEL_ORDINALS = ['Cantrip', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th'] as const;

export const schoolName = (school: string): string => SCHOOL_NAMES[school] ?? school;

/** "Cantrip" or "3rd-level". */
export const spellLevelLabel = (level: number): string =>
  (level === 0 ? 'Cantrip' : `${LEVEL_ORDINALS[level] ?? level}-level`);

const TIME_UNITS: Readonly<Record<string, string>> = { bonus: 'bonus action' };

export function formatTime(time: unknown[]): string {
  if (!time || time.length === 0) return '—';
  const t = time[0] as { number?: number; unit?: string; condition?: string };
  const n = t.number ?? 1;
  const unit = TIME_UNITS[t.unit ?? ''] ?? t.unit ?? '';
  const base = `${n} ${unit}${n > 1 && !unit.endsWith('s') ? 's' : ''}`;
  return t.condition ? `${base} (${t.condition})` : base;
}

export function formatRange(range: unknown): string {
  const r = range as { type: string; distance?: { type: string; amount?: number } };
  if (!r) return '—';
  if (r.type === 'special') return 'Special';
  if (!r.distance) return r.type;
  const { type, amount } = r.distance;
  if (type === 'touch') return 'Touch';
  if (type === 'sight') return 'Sight';
  if (type === 'self') return 'Self';
  return `${amount ?? '?'} ${type}`;
}

export function formatComponents(components: unknown): string {
  const c = components as { v?: boolean; s?: boolean; m?: string | { text?: string } };
  if (!c) return '—';
  const parts: string[] = [];
  if (c.v) parts.push('V');
  if (c.s) parts.push('S');
  if (c.m) {
    const mat = typeof c.m === 'string' ? c.m : (c.m.text ?? '');
    parts.push(`M (${mat})`);
  }
  return parts.join(', ') || '—';
}

export function formatDuration(duration: unknown[]): string {
  if (!duration || duration.length === 0) return '—';
  const d = duration[0] as {
    type: string;
    duration?: { type: string; amount?: number };
    concentration?: boolean;
  };
  const conc = d.concentration ? 'Concentration, up to ' : '';
  if (d.type === 'instant') return 'Instantaneous';
  if (d.type === 'permanent') return 'Until dispelled';
  if (d.type === 'special') return 'Special';
  if (d.duration) {
    const { type, amount } = d.duration;
    return `${conc}${amount ?? '?'} ${type}${(amount ?? 1) > 1 ? 's' : ''}`;
  }
  return d.type;
}

export const isConcentration = (duration: unknown[]): boolean =>
  !!(duration?.[0] as { concentration?: boolean } | undefined)?.concentration;

export const isRitual = (spell: { meta?: unknown }): boolean =>
  !!(spell.meta as { ritual?: boolean } | undefined)?.ritual;
