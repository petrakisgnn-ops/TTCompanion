import { classDisplay } from '../../../domain/rules/wowClasses';
import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import type { CharacterRecord } from '../../../domain/character/record';
import { useCharacterRecordStore } from '../../../stores/characterRecordStore';
import { useDerivedCharacter } from '../engine/useDerivedCharacter';
import { DeleteCharacterButton } from './DeleteCharacter';

/** The party's characters as cards (HP, AC, open choices). */
export function RecordList() {
  const navigate = useNavigate();
  const { records, loaded, load } = useCharacterRecordStore();
  useEffect(() => { if (!loaded) void load(); }, [loaded, load]);
  if (!records.length) return null;
  return (
    <div className="flex flex-col gap-2.5">
      {records.map(r => <RecordCard key={r.id} record={r} onOpen={() => void navigate(`/characters/${r.id}`)} />)}
    </div>
  );
}

function RecordCard({ record, onOpen }: { record: CharacterRecord; onOpen: () => void }) {
  const { derived, view } = useDerivedCharacter(record.id);
  const s = derived?.sheet;
  const pct = view ? Math.round((view.hpCurrent / view.maxHp) * 100) : 100;
  const color = pct > 60 ? 'var(--color-hp-high)' : pct > 25 ? 'var(--color-hp-mid)' : 'var(--color-hp-low)';
  return (
    <div className="relative rounded-[18px] bg-[var(--color-card)] border border-[var(--color-border)]">
    <button type="button" onClick={onOpen} className="w-full text-left p-3.5 pr-12">
      <div className="flex items-start gap-3">
        <div className="w-11 h-11 rounded-[13px] flex items-center justify-center font-extrabold text-lg text-white shrink-0"
          style={{ background: 'linear-gradient(135deg,#b87333,#6b3a1f)' }}>{record.name[0]?.toUpperCase() ?? '?'}</div>
        <div className="flex-1 min-w-0">
          <h2 className="text-base font-extrabold text-[var(--color-text)] leading-tight">{record.name}</h2>
          <p className="text-xs text-[var(--color-muted)] mt-0.5 truncate">
            {record.build.species.name} · {s ? classDisplay(s.classes, record.wowClass) : record.build.levels[0]?.classRef.name} · Lv {record.build.levels.length}
          </p>
        </div>
        {view && (
          <div className="text-right shrink-0">
            <span className="font-mono text-xl font-bold" style={{ color }}>{view.hpCurrent}</span>
            <span className="text-sm text-[var(--color-faint)]">/{view.maxHp}</span>
            <p className="text-[10px] text-[var(--color-faint)]">HP · AC {s?.ac.value}</p>
          </div>
        )}
      </div>
      {derived && derived.pending.length > 0 && (
        <p className="mt-2 text-xs font-bold text-amber-400">{derived.pending.length} choice{derived.pending.length > 1 ? 's' : ''} to make</p>
      )}
    </button>
    <div className="absolute top-1.5 right-1.5"><DeleteCharacterButton record={record} /></div>
    </div>
  );
}
