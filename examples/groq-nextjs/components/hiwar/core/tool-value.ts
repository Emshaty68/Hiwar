/**
 * A tool call's input or result as the text ToolCallCard shows (T3.1): a string as it is, anything
 * else as JSON indented by two spaces. A model's arguments and a tool's output are JSON on the wire,
 * so that is what they read as; a string result (some tools return plain text) isn't quoted.
 *
 * Never throws, since it runs while a reply renders and a thrown error would take the thread down:
 * a value JSON can't hold (a cycle, a BigInt) is shown through `String`.
 */
export function formatToolValue(value: unknown): string {
  if (typeof value === 'string') return value;
  try {
    // undefined, functions and symbols have no JSON form: stringify gives undefined for them.
    return JSON.stringify(value, null, 2) ?? describe(value);
  } catch {
    return describe(value);
  }
}

function describe(value: unknown): string {
  try {
    return String(value);
  } catch {
    // An object with no prototype has no toString, so String() throws.
    return Object.prototype.toString.call(value);
  }
}
