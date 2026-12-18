import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ABILITIES, type DeriveResult, type ProficiencyLevel, type Source } from '../../../domain/engine';
import { refKey, type RefId } from '../../../domain/reference/types';
import * as play from '../../../domain/character/play';
import type { CharacterRecord } from '../../../domain/character/record';
import { catalogFor, type CompiledContent } from '../../../data/compile';
import { useCharacterRecordStore } from '../../../stores/characterRecordStore';
import { CollapsibleFeature } from '../../../ui/CollapsibleFeature';
import { Sheet } from '../../../ui/Sheet';
import { useDerivedCharacter } from '../engine/useDerivedCharacter';
import { useEngineContent } from '../engine/useEngineContent';
import { ChoiceList } from './ChoiceList';
import { ClassSpells } from './ClassSpells';
import { classDisplay } from '../../../domain/rules/wowClasses';
import { Spellbook } from './Spellbook';
import { InventorySection } from './InventorySection';
import { IdentitySection } from './IdentitySection';
import { WeaponMastery } from './WeaponMastery';
import { DeleteCharacterButton } from './DeleteCharacter';
import { ExportPdfButton } from '../export/ExportPdfButton';
import { MaxHpAdjustments } from './MaxHpAdjustments';
import { useActiveCharacter } from '../engine/useActiveCharacter';
import { openReference } from '../../../stores/referencePopupStore';
import { fmt } from './CharacterWizardV2';
import { PageHeader, Pill, Section, SmallButton, StatBox } from './ui';

type Tab = 'stats' | 'choices' | 'spells' | 'items' | 'features' | 'notes';

export function CharacterSheetV2({ id: idProp }: { id?: string }) {
  const params = useParams<{ id: string }>();
  const id = idProp ?? params.id;
  const navigate = useNavigate();
  const { loaded, load } = useCharacterRecordStore();
  useEffect(() => { if (!loaded) void load(); }, [loaded, load]);

  const { record, derived, view, loading, error } = useDerivedCharacter(id);
  const { compiled } = useEngineContent(record?.build.edition ?? '5.5e');
  const { ch } = useActiveCharacter(id);
  const [tab, setTab] = useState<Tab>('stats');
  const [levelUp, setLevelUp] = useState(false);

  if (!loaded || loading) return <p className="p-4 text-sm text-[var(--color-muted)]">Loading…</p>;
  if (error) return <p className="p-4 text-[var(--color-bad)]">Couldn't load rules content: {error}</p>;
  if (!record || !derived || !view || !compiled) return <p className="p-4 text-sm text-[var(--color-muted)]">Character not found.</p>;

  const s = derived.sheet;
  const classLine = classDisplay(s.classes, record.wowClass);
  const open = derived.pending.length;

  return (
    <div className="flex flex-col pb-24">
      <PageHeader icon="shield_person" title={record.name}
        subtitle={`${record.build.lineage?.name ?? record.build.species.name} · ${classLine} · Lv ${s.level}`}
        onBack={() => void navigate('/characters')}
        right={<div className="flex items-center gap-1">
          <DeleteCharacterButton record={record} onDeleted={() => void navigate('/characters')} />
          {ch && <ExportPdfButton ch={ch} />}
          <SmallButton tone="gold" onClick={() => setLevelUp(true)}>Level</SmallButton>
        </div>} />

      <nav className="flex gap-1 overflow-x-auto px-3 py-2 border-b border-[var(--color-border)]">
        {([['stats', 'Stats'], ['choices', open ? `Choices (${open})` : 'Choices'], ['spells', 'Spells'], ['items', 'Items'], ['features', 'Features'], ['notes', 'Notes']] as [Tab, string][]).map(([t, label]) => (
          <Pill key={t} on={tab === t} onClick={() => setTab(t)}>{label}</Pill>
        ))}
      </nav>

      <main className="p-3 flex flex-col gap-3">
        {record.migratedFrom && record.migratedFrom.notes.length > 0 && <MigrationNotes record={record} />}
        {derived.warnings.length > 0 && (
          <Section title="Needs attention">
            <ul className="text-sm text-amber-400 list-disc ml-4">{derived.warnings.map((w, i) => <li key={i}>{w.message}</li>)}</ul>
          </Section>
        )}
        {open > 0 && tab !== 'choices' && (
          <button type="button" onClick={() => setTab('choices')}
            className="rounded-2xl border border-[var(--color-border-accent)] bg-amber-500/10 text-amber-400 text-sm font-bold p-3 text-left">
            {open} choice{open > 1 ? 's' : ''} to make → open Choices
          </button>
        )}

        {tab === 'stats' && <StatsTab record={record} derived={derived} view={view} />}
        {tab === 'choices' && (
          <ChoiceList choices={derived.choices} content={compiled.content}
            onDecide={(cid, picks) => void useCharacterRecordStore.getState().decide(record.id, cid, picks)} />
        )}
        {tab === 'spells' && <SpellsTab record={record} derived={derived} view={view} compiled={compiled} />}
        {tab === 'items' && ch && (
          <>
            <WeaponMastery ch={ch} />
            <Section title="Inventory"><InventorySection ch={ch} /></Section>
          </>
        )}
        {tab === 'features' && <FeaturesTab derived={derived} />}
        {tab === 'notes' && (
          <>
            {ch && <Section title="Identity"><IdentitySection ch={ch} /></Section>}
            <NotesTab record={record} />
          </>
        )}
      </main>

      {levelUp && <LevelUpSheetV2 record={record} derived={derived} compiled={compiled} onClose={() => setLevelUp(false)} onDone={() => { setLevelUp(false); setTab('choices'); }} />}
    </div>
  );
}

type View = NonNullable<ReturnType<typeof useDerivedCharacter>['view']>;

// ── Stats ────────────────────────────────────────────────────────────────────

const LEVEL_MARK: Record<ProficiencyLevel, string> = { none: '○', half: '◐', proficient: '●', expertise: '◆' };

function SourcesLine({ sources }: { sources: Source[] }) {
  if (!sources.length) return null;
  return <p className="text-[11px] text-[var(--color-faint)] mt-0.5">from {sources.map(x => x.label + (x.amount !== undefined && x.amount !== 0 ? ` (${fmt(x.amount)})` : '')).join(', ')}</p>;
}

function StatsTab({ record, derived, view }: { record: CharacterRecord; derived: DeriveResult; view: View }) {
  const s = derived.sheet;
  const store = useCharacterRecordStore.getState();
  const [openSkill, setOpenSkill] = useState<string | null>(null);
  const [showAc, setShowAc] = useState(false);

  return (
    <>
      <HpPanel record={record} derived={derived} view={view} />

      <div className="grid grid-cols-5 gap-1.5">
        <StatBox label="AC" value={s.ac.value} hint={s.ac.formula} onClick={() => setShowAc(v => !v)} />
        <StatBox label="Init" value={fmt(s.initiative.value)} />
        <StatBox label="Speed" value={s.speed.walk?.value ?? 30} />
        <StatBox label="Prof" value={fmt(s.proficiencyBonus)} />
        <StatBox label="Passive" value={s.passivePerception} hint="Perception" />
      </div>
      {showAc && <div className="px-1 -mt-1"><SourcesLine sources={s.ac.sources} /></div>}

      <Section title="Abilities & saves">
        <div className="grid grid-cols-3 gap-1.5">
          {ABILITIES.map(a => (
            <div key={a} className="rounded-xl bg-[var(--color-raised)] border border-[var(--color-border)] p-2 text-center">
              <p className="text-[10px] font-bold uppercase text-[var(--color-faint)]">{a}</p>
              <p className="font-mono text-xl font-bold text-[var(--color-text)]">{fmt(s.abilities[a].mod)}</p>
              <p className="text-xs text-[var(--color-muted)]">{s.abilities[a].value}</p>
              <p className="text-[11px] mt-1 text-[var(--color-text-3)]" title={s.saves[a].sources.map(x => x.label).join(', ')}>{LEVEL_MARK[s.saves[a].level]} save {fmt(s.saves[a].bonus)}</p>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Skills">
        <ul className="flex flex-col">
          {Object.entries(s.skills).map(([name, sk]) => (
            <li key={name}>
              <button type="button" onClick={() => setOpenSkill(openSkill === name ? null : name)} className="w-full flex items-center gap-2 py-1.5 text-left min-h-[36px]">
                <span className="w-4 text-[var(--color-gold-lt)]">{LEVEL_MARK[sk.level]}</span>
                <span className="flex-1 text-sm text-[var(--color-text-2)]">{name} <span className="text-[10px] uppercase text-[var(--color-faint)]">{sk.ability}</span></span>
                <span className="font-mono font-bold text-sm">{fmt(sk.bonus)}</span>
              </button>
              {openSkill === name && <div className="pl-6 pb-1"><SourcesLine sources={sk.sources} /></div>}
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Resources" right={
        <div className="flex gap-1.5">
          <SmallButton onClick={() => void store.shortRest(record.id, s)}>Short rest</SmallButton>
          <SmallButton onClick={() => void store.longRest(record.id, s)}>Long rest</SmallButton>
        </div>
      }>
        {view.resources.length === 0 && <p className="text-sm text-[var(--color-muted)]">No limited-use features.</p>}
        <ul className="flex flex-col gap-1.5">
          {view.resources.map(r => (
            <li key={r.id} className="flex items-center gap-2">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-[var(--color-text-2)] truncate">{r.label}</p>
                <p className="text-[11px] text-[var(--color-faint)]">{r.recharge === 'shortRest' ? 'Short rest' : r.recharge === 'longRest' ? 'Long rest' : r.recharge}{r.shortRestRegain ? ` · +${r.shortRestRegain} on short rest` : ''}</p>
              </div>
              <button type="button" aria-label={`Use ${r.label}`} onClick={() => void store.spendResource(record.id, s, r.id)} className="w-10 h-10 rounded-xl bg-[var(--color-raised)] font-bold">−</button>
              <span className="font-mono font-bold w-14 text-center">{r.remaining}/{r.max}</span>
              <button type="button" aria-label={`Restore ${r.label}`} onClick={() => void store.restoreResource(record.id, r.id)} className="w-10 h-10 rounded-xl bg-[var(--color-raised)] font-bold">+</button>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Proficiencies & defenses">
        <div className="text-sm text-[var(--color-text-2)] flex flex-col gap-1">
          {(['armor', 'weapon', 'tool', 'language'] as const).map(k => s.proficiencies[k].length > 0 && (
            <p key={k}><b className="text-[var(--color-muted)] capitalize">{k === 'armor' ? 'Armor' : k === 'weapon' ? 'Weapons' : k === 'tool' ? 'Tools' : 'Languages'}:</b> {s.proficiencies[k].map(p => p.value).join(', ')}</p>
          ))}
          {Object.keys(s.senses).length > 0 && <p><b className="text-[var(--color-muted)]">Senses:</b> {Object.entries(s.senses).map(([k, v]) => `${k} ${v} ft.`).join(', ')}</p>}
          {Object.entries(s.speed).filter(([m]) => m !== 'walk').map(([m, v]) => <p key={m}><b className="text-[var(--color-muted)] capitalize">{m}:</b> {v.value} ft.</p>)}
          {s.defenses.resistance.length > 0 && <p><b className="text-[var(--color-muted)]">Resistances:</b> {s.defenses.resistance.map(d => d.value).join(', ')}</p>}
          {s.defenses.immunity.length > 0 && <p><b className="text-[var(--color-muted)]">Immunities:</b> {s.defenses.immunity.map(d => d.value).join(', ')}</p>}
          {s.defenses.conditionImmunity.length > 0 && <p><b className="text-[var(--color-muted)]">Condition immunities:</b> {s.defenses.conditionImmunity.map(d => d.value).join(', ')}</p>}
          {s.weaponMasteryCount > 0 && <p><b className="text-[var(--color-muted)]">Weapon Mastery:</b> {s.weaponMasteryCount} weapons</p>}
        </div>
      </Section>
    </>
  );
}

function HpPanel({ record, derived, view }: { record: CharacterRecord; derived: DeriveResult; view: View }) {
  const [amount, setAmount] = useState('');
  const store = useCharacterRecordStore.getState();
  const s = derived.sheet;
  const n = Math.max(0, Number(amount) || 0);
  const pct = Math.round((view.hpCurrent / view.maxHp) * 100);
  const color = pct > 60 ? 'var(--color-hp-high)' : pct > 25 ? 'var(--color-hp-mid)' : 'var(--color-hp-low)';
  const act = (fn: (p: CharacterRecord['play']) => CharacterRecord['play']) => { void store.playAction(record.id, fn); setAmount(''); };

  return (
    <Section title="Hit points" right={<div className="flex items-center gap-2">
      <span className="text-xs text-[var(--color-muted)]">Hit dice {view.hitDiceRemaining}/{view.hitDiceTotal}</span>
      <MaxHpAdjustments record={record} />
    </div>}>
      <div className="flex items-end gap-3">
        <p className="font-mono text-4xl font-bold" style={{ color }}>{view.hpCurrent}</p>
        <p className="font-mono text-lg text-[var(--color-faint)] mb-1">/ {view.maxHp}</p>
        {view.hpTemp > 0 && <p className="mb-1 text-sm font-bold text-sky-400">+{view.hpTemp} temp</p>}
      </div>
      <div className="h-1.5 rounded bg-[var(--color-border)] overflow-hidden mt-1 mb-3"><div style={{ width: `${pct}%`, background: color }} className="h-full" /></div>
      <div className="flex gap-1.5">
        <input inputMode="numeric" value={amount} onChange={e => setAmount(e.target.value.replace(/\D/g, ''))} placeholder="0" aria-label="Amount"
          className="w-16 rounded-xl bg-[var(--color-card-inner)] border border-[var(--color-border)] px-2 text-center font-mono text-[var(--color-text)]" />
        <SmallButton tone="bad" disabled={!n} onClick={() => act(p => play.takeDamage(p, s, n))}>Damage</SmallButton>
        <SmallButton disabled={!n} onClick={() => act(p => play.heal(p, s, n))}>Heal</SmallButton>
        <SmallButton disabled={!n} onClick={() => act(p => play.gainTempHp(p, n))}>Temp</SmallButton>
        <SmallButton disabled={!n || view.hitDiceRemaining === 0} onClick={() => act(p => play.spendHitDie(p, s, n))}>Hit die</SmallButton>
      </div>
      {view.hpCurrent === 0 && (
        <div className="mt-3 flex items-center gap-2 text-sm">
          <span className="text-[var(--color-muted)] font-bold">Death saves</span>
          <span className="text-[var(--color-good)]">{'●'.repeat(record.play.deathSaves.successes)}{'○'.repeat(3 - record.play.deathSaves.successes)}</span>
          <span className="text-[var(--color-bad)]">{'●'.repeat(record.play.deathSaves.failures)}{'○'.repeat(3 - record.play.deathSaves.failures)}</span>
          <SmallButton onClick={() => act(p => play.recordDeathSave(p, true))}>Success</SmallButton>
          <SmallButton tone="bad" onClick={() => act(p => play.recordDeathSave(p, false))}>Fail</SmallButton>
        </div>
      )}
      <SourcesLine sources={s.hpMax.sources} />
    </Section>
  );
}

// ── Spells ───────────────────────────────────────────────────────────────────

const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th'];

function SpellsTab({ record, derived, view, compiled }: { record: CharacterRecord; derived: DeriveResult; view: View; compiled: CompiledContent }) {
  const s = derived.sheet;
  const store = useCharacterRecordStore.getState();
  if (!s.spellcasting.length && !s.spells.length) return <p className="text-sm text-[var(--color-muted)] px-1">No spellcasting.</p>;
  return (
    <>
      {s.spellcasting.map(sc => (
        <Section key={refKey(sc.classRef)} title={`${sc.classRef.name} spellcasting`}>
          <div className="grid grid-cols-4 gap-1.5">
            <StatBox label="Ability" value={sc.ability.toUpperCase()} />
            <StatBox label="Save DC" value={sc.saveDc} hint={sc.saveDcSources?.map(x => `${x.label} ${fmt(x.amount ?? 0)}`).join(', ')} />
            <StatBox label="Attack" value={fmt(sc.attackBonus)} hint={sc.attackSources?.map(x => `${x.label} ${fmt(x.amount ?? 0)}`).join(', ')} />
            <StatBox label={sc.prepared !== undefined ? 'Prepared' : 'Known'} value={sc.prepared ?? sc.known ?? '—'} hint={sc.cantrips ? `${sc.cantrips} cantrips` : undefined} />
          </div>
        </Section>
      ))}
      {s.spellcasting.filter(sc => sc.spellbook).map(sc => (
        <Spellbook key={`book-${refKey(sc.classRef)}`} record={record} sheet={s} line={sc} compiled={compiled}
          maxLevel={Math.max(1, s.spellSlots.reduce((m, n, i) => (n > 0 ? i + 1 : m), 0))} />
      ))}
      {s.spellcasting.map(sc => <ClassSpells key={`pick-${refKey(sc.classRef)}`} record={record} sheet={s} line={sc} compiled={compiled} />)}

      {(view.slots.length > 0 || view.pact) && (
        <Section title="Spell slots">
          <ul className="flex flex-col gap-1.5">
            {view.slots.map(sl => (
              <li key={sl.level} className="flex items-center gap-2">
                <span className="w-10 text-sm font-bold text-[var(--color-muted)]">{ORD[sl.level - 1]}</span>
                <div className="flex-1 flex gap-1">
                  {Array.from({ length: sl.max }, (_, i) => (
                    <span key={i} className={`w-5 h-5 rounded-full border ${i < sl.remaining ? 'bg-[var(--color-violet)] border-transparent' : 'border-[var(--color-border)]'}`} />
                  ))}
                </div>
                <button type="button" aria-label={`Use a ${ORD[sl.level - 1]}-level slot`} onClick={() => void store.spendSlot(record.id, s, sl.level)} className="w-10 h-10 rounded-xl bg-[var(--color-raised)] font-bold">−</button>
                <button type="button" aria-label={`Restore a ${ORD[sl.level - 1]}-level slot`} onClick={() => void store.restoreSlot(record.id, sl.level)} className="w-10 h-10 rounded-xl bg-[var(--color-raised)] font-bold">+</button>
              </li>
            ))}
            {view.pact && (
              <li className="flex items-center gap-2">
                <span className="flex-1 text-sm font-bold text-[var(--color-muted)]">Pact Magic ({ORD[view.pact.slotLevel - 1]}) · short rest</span>
                <span className="font-mono font-bold">{view.pact.remaining}/{view.pact.slots}</span>
                <button type="button" aria-label="Use a pact slot" onClick={() => void store.playAction(record.id, p => play.spendPactSlot(p, s))} className="w-10 h-10 rounded-xl bg-[var(--color-raised)] font-bold">−</button>
              </li>
            )}
          </ul>
        </Section>
      )}

      {s.spells.some(sp => sp.mode !== 'spellbook') && (
        <Section title="Granted spells">
          <ul className="flex flex-col gap-1 text-sm">
            {s.spells.filter(sp => sp.mode !== 'spellbook').map((sp, i) => (
              <li key={i} className="flex items-baseline gap-2">
                <button type="button" onClick={() => openReference({ kind: 'spell', name: sp.spell.name, source: sp.spell.source })}
                  className="flex-1 text-left capitalize text-[var(--color-text-2)] hover:text-amber-300">{sp.spell.name}</button>
                <span className="text-[11px] text-[var(--color-faint)]">
                  {sp.mode === 'alwaysPrepared' ? 'always prepared' : sp.mode}{sp.uses ? ` · ${sp.uses}/${sp.recharge === 'shortRest' ? 'short' : 'long'} rest` : ''}{sp.ability ? ` · ${sp.ability.toUpperCase()}` : ''} · {sp.source.label}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}

// ── Features ─────────────────────────────────────────────────────────────────

const GROUPS: [string, string][] = [['species', 'Species'], ['lineage', 'Lineage'], ['background', 'Background'], ['class', 'Class'], ['subclass', 'Subclass'], ['feat', 'Feats'], ['optional', 'Class options']];

function FeaturesTab({ derived }: { derived: DeriveResult }) {
  const withText = derived.sheet.features.filter(f => f.entries?.length);
  return (
    <>
      {GROUPS.map(([kind, label]) => {
        const list = withText.filter(f => f.origin.kind === kind);
        if (!list.length) return null;
        return (
          <Section key={kind} title={label}>
            <div className="flex flex-col gap-1.5">
              {list.map(f => <CollapsibleFeature key={f.instanceId} title={f.name} badge={f.origin.ref.name !== f.name ? f.origin.ref.name : undefined} entries={f.entries ?? []} />)}
            </div>
          </Section>
        );
      })}
    </>
  );
}

// ── Notes / danger zone ──────────────────────────────────────────────────────

function NotesTab({ record }: { record: CharacterRecord }) {
  const store = useCharacterRecordStore.getState();
  const [text, setText] = useState(record.notes);
  return (
    <Section title="Notes">
      <textarea value={text} onChange={e => setText(e.target.value)} onBlur={() => void store.update(record.id, r => ({ ...r, notes: text }))}
        rows={10} className="w-full rounded-xl bg-[var(--color-card-inner)] border border-[var(--color-border)] p-3 text-sm text-[var(--color-text)]" />
    </Section>
  );
}

function MigrationNotes({ record }: { record: CharacterRecord }) {
  const store = useCharacterRecordStore.getState();
  return (
    <Section title="Converted from the old system" right={
      <SmallButton onClick={() => void store.update(record.id, r => ({ ...r, migratedFrom: r.migratedFrom && { ...r.migratedFrom, notes: [] } }))}>Dismiss</SmallButton>
    }>
      <ul className="text-sm text-[var(--color-text-2)] list-disc ml-4 flex flex-col gap-1">{record.migratedFrom!.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
    </Section>
  );
}

// ── Level up ─────────────────────────────────────────────────────────────────

function LevelUpSheetV2({ record, derived, compiled, onClose, onDone }: {
  record: CharacterRecord; derived: DeriveResult; compiled: CompiledContent; onClose: () => void; onDone: () => void;
}) {
  const store = useCharacterRecordStore.getState();
  const catalog = useMemo(() => catalogFor(compiled, record.build.edition), [compiled, record.build.edition]);
  const current = derived.sheet.classes.map(c => c.ref);
  const [cls, setCls] = useState<RefId>(current[0]);
  const [multi, setMulti] = useState(false);
  const [roll, setRoll] = useState('');
  const [confirmRemove, setConfirmRemove] = useState(false);
  const hitDie = catalog.classes.find(c => refKey(c.ref) === refKey(cls))?.hitDie ?? 8;
  const rolled = Number(roll);
  const others = catalog.classes.filter(c => !current.some(r => refKey(r) === refKey(c.ref)));

  return (
    <Sheet icon="trending_up" title={`Level ${derived.sheet.level} → ${derived.sheet.level + 1}`} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-1.5">
          {current.map(r => <Pill key={refKey(r)} on={!multi && refKey(cls) === refKey(r)} onClick={() => { setMulti(false); setCls(r); }}>{r.name}</Pill>)}
          <Pill on={multi} onClick={() => { setMulti(true); if (others[0]) setCls(others[0].ref); }}>Multiclass…</Pill>
        </div>
        {multi && (
          <select value={refKey(cls)} onChange={e => setCls(others.find(o => refKey(o.ref) === e.target.value)!.ref)}
            className="rounded-xl bg-[var(--color-card-inner)] border border-[var(--color-border)] px-3 py-2.5 text-[var(--color-text)]">
            {others.map(o => <option key={refKey(o.ref)} value={refKey(o.ref)}>{o.ref.name} ({o.ref.source})</option>)}
          </select>
        )}
        <div className="flex items-center gap-2 text-sm">
          <span className="text-[var(--color-muted)]">HP (d{hitDie}):</span>
          <input inputMode="numeric" value={roll} onChange={e => setRoll(e.target.value.replace(/\D/g, ''))} placeholder={`avg ${hitDie / 2 + 1}`}
            className="w-24 rounded-xl bg-[var(--color-card-inner)] border border-[var(--color-border)] px-2 py-2 text-center font-mono text-[var(--color-text)]" />
          <span className="text-xs text-[var(--color-faint)]">leave empty for the average</span>
        </div>
        <SmallButton tone="gold" disabled={!!roll && (rolled < 1 || rolled > hitDie)} onClick={() => {
          void store.addLevel(record.id, { classRef: cls, hpRoll: roll ? rolled : 'average' }).then(onDone);
        }}>Add a {cls.name} level</SmallButton>
        <p className="text-xs text-[var(--color-faint)]">New features and choices appear right away; open choices show up in the Choices tab.</p>

        {record.build.levels.length > 1 && (
          <div className="border-t border-[var(--color-border)] pt-3">
            {confirmRemove ? (
              <div className="flex gap-2 items-center text-sm">
                <span className="text-[var(--color-muted)]">Remove the last level ({record.build.levels[record.build.levels.length - 1].classRef.name})? Its choices are kept and come back if you re-add it.</span>
                <SmallButton tone="bad" onClick={() => void store.removeLastLevel(record.id).then(onClose)}>Remove</SmallButton>
              </div>
            ) : <SmallButton tone="bad" onClick={() => setConfirmRemove(true)}>Remove last level</SmallButton>}
          </div>
        )}
      </div>
    </Sheet>
  );
}
