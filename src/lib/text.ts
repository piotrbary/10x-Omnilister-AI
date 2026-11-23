// Text normalisation shared by validation of user comments / moderator notes.
// Must stay identical to public.norm_text() (migration 20261123000001):
// trim only [ \t\n\r\f\v] from both ends, empty → null.
const EDGE_WHITESPACE = /^[ \t\n\r\f\v]+|[ \t\n\r\f\v]+$/g;

export function normText(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.replace(EDGE_WHITESPACE, "");
  return trimmed === "" ? null : trimmed;
}

/**
 * Length in Unicode code points — what Postgres `char_length` counts in UTF-8.
 * (`String.length` and zod `.max()` count UTF-16 units, so an emoji counts as 2.)
 */
export function cpLength(value: string): number {
  return Array.from(value).length; // iterates code points, not UTF-16 units
}
