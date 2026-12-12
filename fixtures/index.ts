import { arApproval } from './ar-approval';
import { arBasic } from './ar-basic';
import { arCitations } from './ar-citations';
import { arCode } from './ar-code';
import { arError } from './ar-error';
import { arLatinStart } from './ar-latin-start';
import { arNestedList } from './ar-nested-list';
import { arTable } from './ar-table';
import { arTool } from './ar-tool';
import { arUnclosedFence } from './ar-unclosed-fence';
import { enApproval } from './en-approval';
import { enBasic } from './en-basic';
import { enToolError } from './en-tool-error';
import type { Fixture } from './types';

export type { Fixture } from './types';

/**
 * All scenarios, by id: the v1 fixtures of ARCHITECTURE.md §7. The first three came with
 * T1.2, the rest with T2.2, and en-approval with T3.2. The demo's picker lists them in this order.
 */
export const fixtures = {
  'ar-basic': arBasic,
  'en-basic': enBasic,
  'ar-code': arCode,
  'ar-latin-start': arLatinStart,
  'ar-table': arTable,
  'ar-nested-list': arNestedList,
  'ar-tool': arTool,
  'en-tool-error': enToolError,
  'ar-approval': arApproval,
  'en-approval': enApproval,
  'ar-citations': arCitations,
  'ar-error': arError,
  'ar-unclosed-fence': arUnclosedFence,
} as const satisfies Record<string, Fixture>;

export type ScenarioId = keyof typeof fixtures;

export const scenarioIds = Object.keys(fixtures) as ScenarioId[];

export function getFixture(id: string): Fixture | undefined {
  return Object.hasOwn(fixtures, id) ? fixtures[id as ScenarioId] : undefined;
}
