import type { ComponentType } from 'react';
import type { WidgetInstance } from '../domain/widgets/types';
import type { ActiveCharacter } from '../features/character/engine/useActiveCharacter';

/**
 * A widget gets the active character as one object (record + derived sheet + table state +
 * bound actions). Widgets never import a store or recompute rules — the engine did that.
 */
export interface WidgetProps {
  instance: WidgetInstance;
  ch: ActiveCharacter;
}

export interface WidgetRegistration {
  typeId: string;
  label: string;
  /** Material Symbol icon name */
  icon?: string;
  defaultConfig: unknown;
  defaultSpan: 1 | 2;
  hasConfig?: boolean;
  component: ComponentType<WidgetProps>;
}

const registry = new Map<string, WidgetRegistration>();

export function registerWidget(reg: WidgetRegistration): void {
  registry.set(reg.typeId, reg);
}

export function getWidget(typeId: string): WidgetRegistration | undefined {
  return registry.get(typeId);
}

export function getAllWidgets(): WidgetRegistration[] {
  return [...registry.values()];
}
