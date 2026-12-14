import { useMemo, useState } from 'react';
import type { ActiveChoice, ChoiceOption, ContentIndex } from '../../../domain/engine';
import type { Entry } from '../../../domain/reference/types';
import { renderEntries } from '../../../rendering';

/**
 * Renders ANY engine choice — skills, feats, subclasses, invocations, spells, ability bumps —
 * with no knowledge of classes or rules. This is the whole "character builder" UI: the wizard,
 * level-up and the sheet's Choices tab are all just this list over `derive().choices`.
 */
interface ChoiceListProps {
  choices: ActiveChoice[];
  content: ContentIndex;
  onDecide: (choiceId: string, optionIds: string[]) => void;
  /** Show only open choices (wizard) or everything (sheet). */
  onlyOpen?: boolean;
  emptyText?: string;
}

const ORIGIN_LABEL: Record<string, string> = {
  species: 'Species', lineage: 'Lineage', background: 'Background', class: 'Class', subclass: 'Subclass',
  feat: 'Feat', optional: 'Class option', item: 'Item', override: 'Custom',
};

export function ChoiceList({ choices, content, onDecide, onlyOpen = false, emptyText = 'Nothing to choose.' }: ChoiceListProps) {
  // Open choices first (in the engine's order), then finished ones.
  const open = choices.filter(c => c.remaining > 0);
  const shown = onlyOpen ? open : [...open, ...choices.filter(c => c.remaining === 0)];
  if (!shown.length) return <p className="text-sm text-[var(--color-muted)] px-1 py-3">{emptyText}</p>;
  return (
    <div className="flex flex-col gap-3">
      {shown.map(c => <ChoiceCard key={c.choiceId} choice={c} content={content} onDecide={onDecide} />)}
    </div>
  );
}

/** Long lists (feats, spells, invocations) get a search box and render at most this many rows. */
const SEARCH_THRESHOLD = 24;
const MAX_ROWS = 60;

function describe(content: ContentIndex, option: ChoiceOption): Entry[] | undefined {
  for (const fid of option.features ?? []) {
    const f = content.getFeature(fid);
    if (f?.entries?.length) return f.entries;
  }
  return undefined;
}

export function ChoiceCard({ choice, content, onDecide }: { choice: ActiveChoice; content: ContentIndex; onDecide: (id: string, picks: string[]) => void }) {
  const [query, setQuery] = useState('');
  const [infoFor, setInfoFor] = useState<string | null>(null);
  const picked = choice.picked;
  const done = choice.remaining === 0;
  // Finished choices start collapsed to one line; "Change" opens them.
  const [expanded, setExpanded] = useState(!done);
  const timesPicked = (id: string) => picked.filter(p => p === id).length;
  const perOptionLimit = choice.allowDuplicates ? (choice.maxPerOption ?? choice.count) : 1;

  const toggle = (id: string) => {
    if (choice.allowDuplicates) {
      // Tap adds another pick of this option; when it's at its limit (or the choice is full), tapping clears it.
      if (timesPicked(id) < perOptionLimit && picked.length < choice.count) onDecide(choice.choiceId, [...picked, id]);
      else onDecide(choice.choiceId, picked.filter(p => p !== id));
      return;
    }
    if (picked.includes(id)) onDecide(choice.choiceId, picked.filter(p => p !== id));
    else if (choice.count === 1) onDecide(choice.choiceId, [id]);
    else if (picked.length < choice.count) onDecide(choice.choiceId, [...picked, id]);
  };

  const searchable = choice.options.length > SEARCH_THRESHOLD;
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q ? choice.options.filter(o => o.label.toLowerCase().includes(q)) : choice.options;
    // Picked options always stay visible on top.
    return [...list.filter(o => picked.includes(o.id)), ...list.filter(o => !picked.includes(o.id))].slice(0, MAX_ROWS);
  }, [choice.options, picked, query]);

  if (done && !expanded) {
    const labels = picked.map(id => choice.options.find(o => o.id === id)?.label ?? id);
    return (
      <section className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2 flex items-center gap-2">
        <div className="flex-1 min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--color-faint)] truncate">
            {ORIGIN_LABEL[choice.origin.kind] ?? choice.origin.kind} · {choice.origin.ref.name} · {choice.prompt}
          </p>
          <p className="text-sm font-semibold text-[var(--color-text-2)] truncate">
            <span className="text-[var(--color-good)]">✓ </span>{labels.join(', ')}
          </p>
        </div>
        <button type="button" onClick={() => setExpanded(true)} className="shrink-0 min-h-[40px] px-2 text-xs font-bold text-[var(--color-gold-lt)]">Change</button>
      </section>
    );
  }

  const info = infoFor ? choice.options.find(o => o.id === infoFor) : undefined;
  const infoEntries = info ? describe(content, info) : undefined;

  return (
    <section className={`rounded-2xl border p-3 ${done ? 'border-[var(--color-border)] bg-[var(--color-card)]' : 'border-[var(--color-border-accent)] bg-[var(--color-card)]'}`}>
      <header className="flex items-start gap-2 mb-2">
        <div className="flex-1 min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--color-faint)]">
            {ORIGIN_LABEL[choice.origin.kind] ?? choice.origin.kind} · {choice.origin.ref.name}
          </p>
          <h3 className="text-sm font-bold text-[var(--color-text)]">{choice.prompt}</h3>
        </div>
        <span className={`shrink-0 text-[11px] font-bold px-2 py-0.5 rounded-full ${done ? 'bg-[var(--color-raised)] text-[var(--color-good)]' : 'bg-amber-500/10 text-amber-400'}`}>
          {done ? '✓ done' : `${choice.remaining} left`}
        </span>
      </header>

      {searchable && (
        <input
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder={`Search ${choice.options.length} options…`}
          className="w-full mb-2 rounded-xl bg-[var(--color-card-inner)] border border-[var(--color-border)] px-3 py-2 text-sm text-[var(--color-text)]"
        />
      )}

      <div className={searchable ? 'flex flex-col gap-1 max-h-72 overflow-y-auto' : 'flex flex-wrap gap-1.5'}>
        {visible.map(o => {
          const n = timesPicked(o.id);
          const on = n > 0;
          const hasInfo = !!describe(content, o);
          return (
            <div key={o.id} className={searchable ? 'flex items-center gap-1' : 'flex items-center'}>
              <button
                type="button"
                onClick={() => toggle(o.id)}
                aria-pressed={on}
                className={`min-h-[40px] rounded-xl px-3 text-sm font-semibold border transition-colors text-left ${searchable ? 'flex-1' : ''} ${
                  on ? 'bg-[var(--color-gold)] text-[var(--color-gold-on)] border-transparent' : 'bg-[var(--color-raised)] text-[var(--color-text-2)] border-[var(--color-border)]'
                }`}
              >
                {o.label}{n > 1 ? ` ×${n}` : ''}
              </button>
              {hasInfo && (
                <button
                  type="button"
                  aria-label={`About ${o.label}`}
                  onClick={() => setInfoFor(infoFor === o.id ? null : o.id)}
                  className="w-9 h-10 flex items-center justify-center text-[var(--color-faint)]"
                >
                  <span className="msym" style={{ fontSize: 18 }}>info</span>
                </button>
              )}
            </div>
          );
        })}
        {searchable && choice.options.length > visible.length && (
          <p className="text-xs text-[var(--color-faint)] px-1 py-1">Showing {visible.length} — search to narrow down.</p>
        )}
      </div>

      {infoEntries && (
        <div className="mt-2 rounded-xl bg-[var(--color-card-inner)] p-3 text-sm leading-relaxed text-[var(--color-text-2)] max-h-64 overflow-y-auto">
          <p className="font-bold mb-1 text-[var(--color-text)]">{info!.label}</p>
          {renderEntries(infoEntries)}
        </div>
      )}

      {picked.length > 0 && (
        <button type="button" onClick={() => onDecide(choice.choiceId, [])} className="mt-2 text-xs text-[var(--color-muted)] underline">
          Clear
        </button>
      )}
    </section>
  );
}
