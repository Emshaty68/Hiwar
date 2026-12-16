/**
 * Checking files before they are sent (T4.2). Pure functions: the UI decides what to show.
 * The kit validates and previews; uploading is the app's job (AUDIT M9).
 */

/** What the Composer accepts unless the app says otherwise: what chat models read. */
export const DEFAULT_ACCEPT: readonly string[] = ['image/*', 'application/pdf', 'text/*', '.md'];
/** 4 MB: a Vercel function's body is limited to 4.5 MB (AUDIT M9). `formatFileSize` counts in thousands. */
export const DEFAULT_MAX_BYTES = 4_000_000;
export const DEFAULT_MAX_FILES = 5;

export interface AttachmentRules {
  /** MIME types (`application/pdf`), wildcards (`image/*`) and extensions (`.md`). Empty: any file. */
  accept: readonly string[];
  /** The most bytes one file may have. */
  maxBytes: number;
  /** The most files one message may carry. */
  maxFiles: number;
}

/** Why a file was turned down: its type, its size, or one file too many. */
export type AttachmentProblem = 'type' | 'size' | 'count';

export interface CheckedFile {
  file: File;
  problem?: AttachmentProblem;
}

export function matchesAccept(file: Pick<File, 'name' | 'type'>, accept: readonly string[]): boolean {
  if (accept.length === 0) return true;
  const type = file.type.toLowerCase();
  const name = file.name.toLowerCase();
  return accept.some((raw) => {
    const rule = raw.trim().toLowerCase();
    if (rule.startsWith('.')) return name.endsWith(rule);
    // Some systems give no type for .md or .csv: such a file is judged by its extension rules only.
    if (type === '') return false;
    if (rule.endsWith('/*')) return type.startsWith(rule.slice(0, -1));
    return type === rule;
  });
}

/**
 * Judges `incoming` in order. `kept` is how many files already wait without a problem; a file that
 * would be the one past `maxFiles` gets `count`. Type is judged before size, size before count.
 */
export function checkFiles(incoming: readonly File[], kept: number, rules: AttachmentRules): CheckedFile[] {
  let count = kept;
  return incoming.map((file) => {
    if (!matchesAccept(file, rules.accept)) return { file, problem: 'type' };
    if (file.size > rules.maxBytes) return { file, problem: 'size' };
    if (count >= rules.maxFiles) return { file, problem: 'count' };
    count++;
    return { file };
  });
}
