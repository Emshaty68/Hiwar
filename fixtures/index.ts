import { arBasic } from './ar-basic';
import { arCode } from './ar-code';
import { enBasic } from './en-basic';
import type { Fixture } from './types';

export type { Fixture } from './types';

/** All scenarios, by id. ARCHITECTURE.md §7 lists the ones still to come (T2.2). */
export const fixtures = {
  'ar-basic': arBasic,
  'en-basic': enBasic,
  'ar-code': arCode,
} as const satisfies Record<string, Fixture>;

export type ScenarioId = keyof typeof fixtures;

export const scenarioIds = Object.keys(fixtures) as ScenarioId[];

export function getFixture(id: string): Fixture | undefined {
  return Object.hasOwn(fixtures, id) ? fixtures[id as ScenarioId] : undefined;
}
