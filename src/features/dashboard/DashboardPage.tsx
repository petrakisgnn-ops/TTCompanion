// Import all widgets so they self-register before the engine renders.
import '../../widgets/index';

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCharacterRecordStore } from '../../stores/characterRecordStore';
import { DashboardEngine } from './DashboardEngine';
import { AddWidgetSheet } from './AddWidgetSheet';
import { WidgetConfigSheet } from './WidgetConfigSheet';
import type { WidgetInstance } from '../../domain/widgets/types';
import type { ResourceTrackerConfig } from '../../widgets/ResourceTrackerWidget';
import { useActiveCharacter, type ActiveCharacter } from '../character/engine/useActiveCharacter';
import { useDerivedParty } from '../character/engine/useDerivedParty';
import { classLine, speciesLine } from '../../domain/character/projections';

/** First-open layout: HP, abilities, one tracker per limited-use pool, spell slots for casters, notes. */
function buildDefaultWidgets(ch: ActiveCharacter): WidgetInstance[] {
  const widgets: WidgetInstance[] = [];
  let order = 0;
  const add = (type: string, span: 1 | 2, config: unknown = {}) => widgets.push({ id: crypto.randomUUID(), type, config, span, order: order++ });
  add('hp-tracker', 2);
  add('combat-stats', 2);
  add('ability-scores', 2);
  for (const r of ch.view.resources) add('resource-tracker', 1, { resourceId: r.id } satisfies ResourceTrackerConfig);
  if (ch.view.slots.length || ch.view.pact) add('spell-slots', 2);
  add('notes', 2);
  return widgets;
}

const avatar = (name: string, size: number, radius: number, font: number) => (
  <div style={{
    width: size, height: size, borderRadius: radius, flexShrink: 0, background: 'linear-gradient(135deg,#b87333,#6b3a1f)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: font, color: '#fff',
  }}>{name[0]?.toUpperCase()}</div>
);

/* ── Empty / picker state ─────────────────────────────────────────────────── */

function NoDashboard() {
  const navigate = useNavigate();
  const setActive = useCharacterRecordStore(s => s.setActive);
  const loaded = useCharacterRecordStore(s => s.loaded);
  const party = useDerivedParty();

  if (!loaded) return <div style={{ padding: 20, color: 'var(--color-muted)', fontSize: 13 }}>Loading…</div>;

  if (party.length === 0) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, padding: '64px 24px', textAlign: 'center' }}>
        <span className="msym" style={{ fontSize: 48, color: 'var(--color-disabled)' }}>person_off</span>
        <p style={{ color: 'var(--color-muted)', fontSize: 14, lineHeight: 1.5 }}>Create a character first to use the dashboard.</p>
        <button onClick={() => void navigate('/characters/new')} style={{
          background: '#b87333', color: '#1a1206', fontWeight: 700, fontSize: 14, padding: '12px 28px', borderRadius: 14, border: 'none', cursor: 'pointer', fontFamily: 'inherit',
        }}>New Character</button>
      </div>
    );
  }

  const rowStyle = {
    display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', textAlign: 'left' as const, background: 'none', border: 'none',
    fontFamily: 'inherit', borderBottom: '1px solid var(--color-border)', width: '100%',
  };
  return (
    <div style={{ padding: '14px 0 80px' }}>
      <div style={{ padding: '0 14px 12px', display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-muted)' }}>Choose a character</span>
        <span style={{ fontSize: 11, color: 'var(--color-faint)' }}>Their dashboard will load here.</span>
      </div>
      {party.map(({ record, sheet }) => (
        <button key={record.id} onClick={() => setActive(record.id)} style={{ ...rowStyle, cursor: 'pointer' }}>
          {avatar(record.name, 36, 10, 15)}
          <div>
            <p style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-text)' }}>{record.name}</p>
            <p style={{ fontSize: 11, color: 'var(--color-muted)' }}>{speciesLine(record)} · {classLine(sheet, record)}</p>
          </div>
        </button>
      ))}
    </div>
  );
}

/* ── Main page ────────────────────────────────────────────────────────────── */

export function DashboardPage() {
  const { loaded, load, activeId, setActive, update } = useCharacterRecordStore();
  const [editMode, setEditMode] = useState(false);
  const [showAddSheet, setShowAddSheet] = useState(false);
  const [configuringId, setConfiguringId] = useState<string | null>(null);
  useEffect(() => { if (!loaded) void load(); }, [loaded, load]);

  const { ch, loading, error } = useActiveCharacter(activeId);

  // First open: give the character a sensible default layout (needs the derived sheet for its pools).
  useEffect(() => {
    if (!ch || ch.record.dashboard.widgets.length > 0) return;
    ch.act.update(r => ({ ...r, dashboard: { widgets: buildDefaultWidgets(ch) } }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once per character, when its sheet is ready
  }, [ch?.id, ch?.record.dashboard.widgets.length]);

  if (!loaded) return <div style={{ padding: 20, color: 'var(--color-muted)', fontSize: 13 }}>Loading…</div>;
  if (!activeId) return <NoDashboard />;
  if (error) return <div style={{ padding: 20, color: 'var(--color-bad)', fontSize: 13 }}>Couldn't load rules content: {error}</div>;
  if (loading || !ch) return <div style={{ padding: 20, color: 'var(--color-muted)', fontSize: 13 }}>Loading character…</div>;

  const widgets = ch.record.dashboard.widgets;
  const setWidgets = (fn: (w: WidgetInstance[]) => WidgetInstance[]) => void update(ch.id, r => ({ ...r, dashboard: { widgets: fn(r.dashboard.widgets) } }));

  const toolbarButton = (on: boolean) => ({
    display: 'flex', alignItems: 'center', gap: 5, padding: '7px 13px', borderRadius: 11,
    background: on ? '#b87333' : 'var(--color-raised)', border: `1px solid ${on ? '#b87333' : 'var(--color-border)'}`,
    color: on ? '#1a1206' : 'var(--color-text-2)', fontSize: 12.5, fontWeight: on ? 800 : 600, cursor: 'pointer', fontFamily: 'inherit',
  });

  return (
    <>
      <div style={{
        position: 'sticky', top: 0, zIndex: 10, background: 'var(--color-app)', borderBottom: '1px solid var(--color-border)',
        display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px',
      }}>
        <button onClick={() => setActive(null)} style={{
          flex: 1, display: 'flex', alignItems: 'center', gap: 7, minWidth: 0, background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left',
        }}>
          {avatar(ch.record.name, 26, 7, 12)}
          <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-text-2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ch.record.name}</span>
          {ch.result.pending.length > 0 && (
            <span title={`${ch.result.pending.length} choices to make`} aria-label={`${ch.result.pending.length} choices to make`} style={{
              flexShrink: 0, minWidth: 18, height: 18, padding: '0 5px', borderRadius: 9, background: 'rgba(251,191,36,.15)',
              color: '#fbbf24', fontSize: 10.5, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>{ch.result.pending.length}</span>
          )}
          <span className="msym" style={{ fontSize: 17, color: 'var(--color-disabled)', flexShrink: 0 }}>swap_horiz</span>
        </button>
        <button onClick={() => setShowAddSheet(true)} style={toolbarButton(false)}>
          <span className="msym" style={{ fontSize: 16 }}>add</span>Widget
        </button>
        <button onClick={() => setEditMode(e => !e)} style={toolbarButton(editMode)}>
          <span className="msym" style={{ fontSize: 16 }}>{editMode ? 'check' : 'tune'}</span>{editMode ? 'Done' : 'Edit'}
        </button>
      </div>

      {editMode && (
        <div style={{ background: 'rgba(184,115,51,.12)', borderBottom: '1px solid rgba(184,115,51,.25)', padding: '8px 14px', display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="msym" style={{ fontSize: 18, color: '#d08c4a' }}>drag_indicator</span>
          <span style={{ fontSize: 12, color: '#d08c4a', fontWeight: 600 }}>Drag widgets to reorder · tap ⋮ to remove</span>
        </div>
      )}

      {widgets.length === 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, padding: '48px 20px', textAlign: 'center' }}>
          <span className="msym" style={{ fontSize: 44, color: 'var(--color-disabled)' }}>widgets</span>
          <p style={{ color: 'var(--color-muted)', fontSize: 13 }}>No widgets yet.</p>
          <button onClick={() => setShowAddSheet(true)} style={{ color: '#d08c4a', fontSize: 13, fontWeight: 600, background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit' }}>Add your first widget</button>
        </div>
      ) : (
        <DashboardEngine
          instances={widgets}
          ch={ch}
          editMode={editMode}
          onReorder={updated => setWidgets(() => updated)}
          onRemove={id => setWidgets(ws => ws.filter(w => w.id !== id))}
          onConfigure={setConfiguringId}
        />
      )}

      {showAddSheet && <AddWidgetSheet ch={ch} existingWidgets={widgets} onAdd={inst => setWidgets(ws => [...ws, inst])} onClose={() => setShowAddSheet(false)} />}

      {configuringId && (() => {
        const inst = widgets.find(w => w.id === configuringId);
        return inst ? (
          <WidgetConfigSheet instance={inst} ch={ch}
            onSave={(widgetId, config) => setWidgets(ws => ws.map(w => (w.id === widgetId ? { ...w, config } : w)))}
            onClose={() => setConfiguringId(null)} />
        ) : null;
      })()}
    </>
  );
}
