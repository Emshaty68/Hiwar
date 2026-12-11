/**
 * Hiwar's message model (docs/ARCHITECTURE.md §4 and §6).
 * Plain TypeScript: no React, no AI SDK. Every component renders from these types,
 * and every adapter (AI SDK today, generic SSE later) produces them.
 */

export type Dir = 'ltr' | 'rtl';
export type Locale = 'ar' | 'en';
/** `latn` = 0–9 (default, D7); `arab` = Arabic-Indic ٠–٩. */
export type NumberingSystem = 'latn' | 'arab';

export type HiwarRole = 'user' | 'assistant';
export type HiwarStatus = 'streaming' | 'complete' | 'stopped' | 'error';

export interface HiwarMessage {
  id: string;
  role: HiwarRole;
  status: HiwarStatus;
  parts: HiwarPart[];
  error?: { message: string; retryable: boolean };
}

export type ToolState = 'input-streaming' | 'running' | 'awaiting-approval' | 'done' | 'error' | 'denied';

export interface Approval {
  id: string;
  /** Why the action needs a person, as sent by the server (shown on the ApprovalCard). */
  requestReason?: string;
  decision?: 'approved' | 'rejected';
  /** The person's reason, e.g. for rejecting. */
  reason?: string;
  /** ISO 8601 timestamp of the decision. */
  decidedAt?: string;
}

export interface HiwarTextPart {
  type: 'text';
  text: string;
}

export interface HiwarToolPart {
  type: 'tool';
  id: string;
  name: string;
  state: ToolState;
  input?: unknown;
  output?: unknown;
  errorText?: string;
  approval?: Approval;
}

export interface HiwarSourcePart {
  type: 'source';
  /** 1-based number shown in the text as [index]. */
  index: number;
  id: string;
  title: string;
  url?: string;
  snippet?: string;
  /** Where in the source, e.g. "Lesson 4 §2". */
  locator?: string;
}

export interface HiwarFilePart {
  type: 'file';
  id: string;
  name: string;
  mediaType: string;
  size?: number;
  url?: string;
}

export type HiwarPart = HiwarTextPart | HiwarToolPart | HiwarSourcePart | HiwarFilePart;

/**
 * What a chat adapter gives the UI. Both `useHiwarChat` (AI SDK, T1.3) and the
 * documented-but-not-built `useHiwarStream` (generic SSE, §6) return this shape.
 */
export interface HiwarChat {
  /**
   * The conversation. Every reply has an assistant message from the moment it is requested:
   * before its first chunk that message has no parts and status `streaming`, and it stays
   * (still empty) as `stopped` or `error` if the reply ends before any content. A reply that was
   * stopped or failed keeps that status, and its error, after later replies (T2.4).
   */
  messages: HiwarMessage[];
  status: 'idle' | 'streaming' | 'error';
  send(text: string, files?: File[]): void;
  /** Aborts the current reply; its message becomes status `stopped`. */
  stop(): void;
  /** Asks for a reply again: the last one, or the reply `messageId` (later messages are dropped). */
  retry(messageId?: string): void;
  edit(messageId: string, text: string): void;
  approve(approvalId: string): void;
  reject(approvalId: string, reason?: string): void;
}
