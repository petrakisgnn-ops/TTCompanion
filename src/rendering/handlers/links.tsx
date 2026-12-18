import { openReference, type RefKind } from '../../stores/referencePopupStore';
import { registerHandler } from '../TagRegistry';

/**
 * Entity link tags. Those we can show open the reference popup over the current page
 * ({@spell fireball|xphb|display text}: name | source | display); the rest render as styled text.
 */
const POPUP_TAGS: Record<string, RefKind> = {
  spell: 'spell', item: 'item', creature: 'creature', monster: 'creature', condition: 'condition', disease: 'disease',
  feat: 'feat', race: 'race', background: 'background', optfeature: 'optfeature', skill: 'skill', sense: 'sense',
  action: 'action', variantrule: 'variantrule', status: 'condition',
};

const linkFor = (kind: RefKind) => (args: string[]) => {
  const [name = '', source, display] = args;
  return (
    <button type="button" className="text-sky-400 hover:underline cursor-pointer"
      onClick={e => { e.stopPropagation(); openReference({ kind, name, ...(source ? { source } : {}) }); }}>
      {display || name}
    </button>
  );
};
for (const [tag, kind] of Object.entries(POPUP_TAGS)) registerHandler(tag, linkFor(kind));

// Entity tags with no popup view yet (classes, deities, tables, …) — styled text, not clickable.
const entityText = (args: string[]) => <span className="text-sky-400">{args[2] || args[0] || ''}</span>;
// {@subclass Life|Cleric|XPHB|XPHB|Life Domain}: short name | class | sources | display.
registerHandler('subclass', args => <span className="text-sky-400">{args[4] || args[0] || ''}</span>);
for (const tag of ['class', 'deity', 'object', 'trap', 'hazard', 'vehicle', 'reward', 'psionic', 'table', 'language', 'charoption']) {
  registerHandler(tag, entityText);
}

// Navigation/reference tags — display text only
const plainText = (args: string[]) => args[0] ?? '';
registerHandler('filter', plainText);
registerHandler('quickref', plainText);
registerHandler('book', plainText);
registerHandler('adventure', plainText);
registerHandler('area', plainText);
registerHandler('deck', plainText);
registerHandler('card', plainText);
registerHandler('legroup', plainText);
