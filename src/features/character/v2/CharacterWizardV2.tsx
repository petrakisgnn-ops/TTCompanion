import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { derive, setDecision, type AbilityScoreSet } from '../../../domain/engine';
import { refKey, type RefId } from '../../../domain/reference/types';
import type { Edition } from '../../../domain/rules/edition';
import { newCharacterRecord } from '../../../domain/character/newRecord';
import { toEngineBuild } from '../../../domain/character/record';
import { catalogFor } from '../../../data/compile';
import { useSettingsStore } from '../../../stores/settingsStore';
import { useCharacterRecordStore } from '../../../stores/characterRecordStore';
import { useEngineContent } from '../engine/useEngineContent';
import { ChoiceList } from './ChoiceList';
import { AbilityBaseEditor, RefPicker } from './pickers';
import { PageHeader, Pill } from './ui';

type Step = 'basics' | 'abilities' | 'species' | 'background' | 'class' | 'choices';
const STEPS: { id: Step; label: string }[] = [
  { id: 'basics', label: 'Basics' }, { id: 'abilities', label: 'Scores' }, { id: 'species', label: 'Species' },
  { id: 'background', label: 'Background' }, { id: 'class', label: 'Class' }, { id: 'choices', label: 'Choices' },
];

/**
 * Character creation on the rules engine. Only the first five steps know anything about D&D
 * (origins, scores, class); every other decision — skills, feats, spells, fighting styles,
 * ability bumps — is whatever `derive()` reports as open, shown by the generic ChoiceList.
 */
export function CharacterWizardV2() {
  const navigate = useNavigate();
  const defaultEdition = useSettingsStore(s => s.edition);
  const add = useCharacterRecordStore(s => s.add);

  const [step, setStep] = useState<Step>('basics');
  const [name, setName] = useState('');
  const [edition, setEdition] = useState<Edition>(defaultEdition);
  const [scores, setScores] = useState<AbilityScoreSet>({ str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 });
  const [species, setSpecies] = useState<RefId | null>(null);
  const [lineage, setLineage] = useState<RefId | null>(null);
  const [background, setBackground] = useState<RefId | null>(null);
  const [cls, setCls] = useState<RefId | null>(null);
  /** Picked through a D&D: World of Warcraft shortcut ("Mage" → Wizard), shown on the sheet. */
  const [wowClass, setWowClass] = useState<string | null>(null);
  const [decisions, setDecisions] = useState<Record<string, string[]>>({});
  const [saving, setSaving] = useState(false);

  const { compiled, error } = useEngineContent(edition);
  const catalog = useMemo(() => (compiled ? catalogFor(compiled, edition) : null), [compiled, edition]);
  const lineages = species && catalog ? catalog.lineages.get(refKey(species)) ?? [] : [];

  const draft = useMemo(() => {
    if (!species || !background || !cls) return null;
    const r = newCharacterRecord({
      id: 'draft', name: name || 'Unnamed', edition, abilityBase: scores, species, lineage, background, firstClass: cls,
      dashboard: { widgets: [] }, wowClass,
    });
    return { ...r, build: { ...r.build, decisions } };
  }, [name, edition, scores, species, lineage, background, cls, decisions, wowClass]);

  const result = useMemo(() => (draft && compiled ? derive(toEngineBuild(draft), compiled.content) : null), [draft, compiled]);

  const canNext: Record<Step, boolean> = {
    basics: name.trim().length > 0, abilities: true, species: !!species, background: !!background, class: !!cls, choices: true,
  };
  const idx = STEPS.findIndex(s => s.id === step);

  const create = async () => {
    if (!draft) return;
    setSaving(true);
    const record = { ...draft, id: crypto.randomUUID(), name: name.trim() };
    await add(record);
    void navigate(`/characters/${record.id}`);
  };

  // Changing edition invalidates content picks.
  const pickEdition = (e: Edition) => {
    if (e === edition) return;
    setEdition(e); setSpecies(null); setLineage(null); setBackground(null); setCls(null); setWowClass(null); setDecisions({});
  };

  if (error) return <p className="p-4 text-[var(--color-bad)]">Couldn't load rules content: {error}</p>;

  return (
    <div className="flex flex-col pb-28">
      <PageHeader icon="person_add" title="New character" onBack={() => void navigate('/characters')} />

      <nav className="flex gap-1 overflow-x-auto px-3 py-2 border-b border-[var(--color-border)]">
        {STEPS.map((s, i) => (
          <button key={s.id} type="button" disabled={i > idx && !STEPS.slice(0, i).every(p => canNext[p.id])}
            onClick={() => setStep(s.id)}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold ${s.id === step ? 'bg-[var(--color-gold)] text-[var(--color-gold-on)]' : 'bg-[var(--color-raised)] text-[var(--color-muted)] disabled:opacity-40'}`}>
            {i + 1}. {s.label}
          </button>
        ))}
      </nav>

      <main className="p-3 flex flex-col gap-3">
        {!compiled && <p className="text-sm text-[var(--color-muted)]">Loading rules content…</p>}

        {step === 'basics' && (
          <>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-bold text-[var(--color-muted)]">Name</span>
              <input autoFocus value={name} onChange={e => setName(e.target.value)}
                className="rounded-xl bg-[var(--color-card-inner)] border border-[var(--color-border)] px-3 py-2.5 text-[var(--color-text)]" />
            </label>
            <div className="flex flex-col gap-1">
              <span className="text-xs font-bold text-[var(--color-muted)]">Rules</span>
              <div className="flex gap-2">
                <Pill on={edition === '5.5e'} onClick={() => pickEdition('5.5e')}>2024 (5.5e)</Pill>
                <Pill on={edition === '5e'} onClick={() => pickEdition('5e')}>2014 (5e)</Pill>
              </div>
            </div>
          </>
        )}

        {step === 'abilities' && <AbilityBaseEditor value={scores} onChange={setScores} />}

        {step === 'species' && catalog && (
          <>
            <RefPicker items={catalog.species} value={species} placeholder="Search species…"
              onChange={s => { setSpecies(s); setLineage(null); }} />
            {lineages.length > 0 && (
              <div className="flex flex-col gap-1">
                <span className="text-xs font-bold text-[var(--color-muted)]">Lineage / subrace (optional)</span>
                <div className="flex flex-wrap gap-1.5">
                  <Pill on={!lineage} onClick={() => setLineage(null)}>None</Pill>
                  {lineages.map(l => <Pill key={refKey(l)} on={!!lineage && refKey(lineage) === refKey(l)} onClick={() => setLineage(l)}>{l.name.replace(/^.*\((.*)\)$/, '$1')}</Pill>)}
                </div>
              </div>
            )}
          </>
        )}

        {step === 'background' && catalog && <RefPicker items={catalog.backgrounds} value={background} onChange={setBackground} placeholder="Search backgrounds…" />}

        {step === 'class' && catalog && (
          <>
            <RefPicker items={catalog.classes.map(c => c.ref)} value={wowClass ? null : cls} onChange={c => { setCls(c); setWowClass(null); setDecisions({}); }} placeholder="Search classes…" />
            {catalog.wowClasses.length > 0 && (
              <section className="flex flex-col gap-1.5 mt-2">
                <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]">D&amp;D: World of Warcraft</h2>
                <p className="text-xs text-[var(--color-faint)]">These are D&amp;D classes with a World of Warcraft specialization (pick it as the subclass at level 3).</p>
                {catalog.wowClasses.map(w => {
                  const on = wowClass === w.name;
                  return (
                    <button key={w.name} type="button" aria-pressed={on} onClick={() => { setCls(w.base); setWowClass(w.name); setDecisions({}); }}
                      className={`min-h-[44px] rounded-xl px-3 py-2 text-left border ${on ? 'bg-[var(--color-gold)] text-[var(--color-gold-on)] border-transparent' : 'bg-[var(--color-raised)] text-[var(--color-text-2)] border-[var(--color-border)]'}`}>
                      <span className="text-sm font-semibold">{w.name}</span>
                      <span className="text-xs opacity-75"> → {w.base.name}</span>
                      {w.specializations.length > 0 && <span className="block text-[11px] opacity-70">{w.specializations.join(', ')}</span>}
                    </button>
                  );
                })}
              </section>
            )}
          </>
        )}

        {step === 'choices' && compiled && result && (
          <>
            <Summary result={result} />
            <ChoiceList
              choices={result.choices}
              content={compiled.content}
              onDecide={(id, picks) => setDecisions(d => setDecision({ ...draft!.build, decisions: d }, id, picks).decisions)}
              emptyText="No choices needed."
            />
          </>
        )}
      </main>

      <footer className="fixed bottom-16 left-0 right-0 z-20 px-3 py-2 bg-[var(--color-app)] border-t border-[var(--color-border)] flex gap-2">
        {idx > 0 && (
          <button type="button" onClick={() => setStep(STEPS[idx - 1].id)}
            className="rounded-xl px-4 min-h-[44px] font-bold bg-[var(--color-raised)] text-[var(--color-text-2)]">Back</button>
        )}
        {step !== 'choices' ? (
          <button type="button" disabled={!canNext[step] || !compiled} onClick={() => setStep(STEPS[idx + 1].id)}
            className="flex-1 rounded-xl min-h-[44px] font-bold bg-[var(--color-gold)] text-[var(--color-gold-on)] disabled:opacity-40">Next</button>
        ) : (
          <button type="button" disabled={!draft || saving} onClick={() => void create()}
            className="flex-1 rounded-xl min-h-[44px] font-bold bg-[var(--color-gold)] text-[var(--color-gold-on)] disabled:opacity-40">
            {result && result.pending.length ? `Create (${result.pending.length} choices open)` : 'Create character'}
          </button>
        )}
      </footer>
    </div>
  );
}

function Summary({ result }: { result: ReturnType<typeof derive> }) {
  const s = result.sheet;
  const stats = [
    ['HP', s.hpMax.value], ['AC', s.ac.value], ['Init', fmt(s.initiative.value)], ['Speed', s.speed.walk?.value ?? 30],
  ] as const;
  return (
    <div className="rounded-2xl bg-[var(--color-card)] border border-[var(--color-border)] p-3 flex flex-col gap-2">
      <div className="grid grid-cols-6 gap-1 text-center">
        {(['str', 'dex', 'con', 'int', 'wis', 'cha'] as const).map(a => (
          <div key={a}>
            <p className="text-[10px] font-bold uppercase text-[var(--color-faint)]">{a}</p>
            <p className="font-mono font-bold text-[var(--color-text)]">{s.abilities[a].value}</p>
            <p className="text-[11px] text-[var(--color-muted)]">{fmt(s.abilities[a].mod)}</p>
          </div>
        ))}
      </div>
      <div className="flex gap-4 justify-center text-sm">
        {stats.map(([k, v]) => <span key={k}><span className="text-[var(--color-faint)] text-xs font-bold">{k} </span><b className="font-mono">{v}</b></span>)}
      </div>
    </div>
  );
}

export const fmt = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
