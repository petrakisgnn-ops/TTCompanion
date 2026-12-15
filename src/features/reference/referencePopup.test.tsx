import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { renderInline } from '../../rendering';
import { useReferencePopupStore } from '../../stores/referencePopupStore';
import { pickReference } from './lookupReference';

describe('reference links', () => {
  beforeEach(() => useReferencePopupStore.getState().closeAll());

  it('a {@spell} link opens the popup with name and source, showing the display text', () => {
    render(<p>{renderInline('Cast {@spell fireball|XPHB|a fireball} now.')}</p>);
    fireEvent.click(screen.getByRole('button', { name: 'a fireball' }));
    expect(useReferencePopupStore.getState().stack).toEqual([{ kind: 'spell', name: 'fireball', source: 'XPHB' }]);
  });

  it('links inside a popup stack; closing returns to the previous one', () => {
    render(<p>{renderInline('{@condition Blinded|XPHB} and {@item Longsword|PHB}')}</p>);
    fireEvent.click(screen.getByRole('button', { name: 'Blinded' }));
    fireEvent.click(screen.getByRole('button', { name: 'Longsword' }));
    expect(useReferencePopupStore.getState().stack.map(t => t.kind)).toEqual(['condition', 'item']);
    useReferencePopupStore.getState().close();
    expect(useReferencePopupStore.getState().stack.map(t => t.name)).toEqual(['Blinded']);
  });

  it('tags without a popup view render as text, not buttons', () => {
    render(<p>{renderInline('{@class Fighter|PHB}')}</p>);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('Fighter')).toBeTruthy();
  });
});

describe('pickReference', () => {
  const list = [{ name: 'Grappled', source: 'PHB' }, { name: 'Grappled', source: 'XPHB' }, { name: 'Prone', source: 'PHB' }];
  it('exact source wins; otherwise the 2024 printing; otherwise any', () => {
    expect(pickReference(list, 'grappled', 'PHB')?.source).toBe('PHB');
    expect(pickReference(list, 'Grappled', 'MM')?.source).toBe('XPHB');
    expect(pickReference(list, 'prone', 'XPHB')?.source).toBe('PHB');
    expect(pickReference(list, 'Restrained', 'PHB')).toBeUndefined();
  });
});
