import { useEffect, useState } from 'react';
import type { Edition } from '../../../domain/rules/edition';
import type { CompiledContent } from '../../../data/compile';
import { loadEngineContent } from '../../../data/content/loadContent';

export interface EngineContentState {
  compiled: CompiledContent | null;
  error: string | null;
}

/**
 * The compiled rules content for an edition. Loads once per session (shared promise), so every
 * component calling this gets the same instance. React note: the effect only subscribes to that
 * promise — `cancelled` stops a late result from updating an unmounted component.
 */
/** Pass `null` when no content is needed (hooks can't be called conditionally). */
export function useEngineContent(edition: Edition | null): EngineContentState {
  const [state, setState] = useState<EngineContentState>({ compiled: null, error: null });
  useEffect(() => {
    if (!edition) return;
    let cancelled = false;
    loadEngineContent(edition).then(
      compiled => { if (!cancelled) setState({ compiled, error: null }); },
      (err: unknown) => { if (!cancelled) setState({ compiled: null, error: String(err) }); },
    );
    return () => { cancelled = true; };
  }, [edition]);
  return state;
}
