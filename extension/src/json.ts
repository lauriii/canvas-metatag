/**
 * One JSON text, read and set one value at a time without moving a byte
 * that value does not change. Comments and trailing commas are refused, as
 * the server refuses them.
 */
import { applyEdits, findNodeAtLocation, modify, parseTree, type JSONPath, type Node, type ParseError } from 'jsonc-parser';

export type Path = (string | number)[];

export const OPTIONS = { disallowComments: true, allowTrailingComma: false, allowEmptyContent: true };
export const FORMAT = { insertSpaces: true, tabSize: 2, eol: '\n' };

/** The text's tree, or null when it has a syntax problem. */
export function tree(text: string): Node | null {
  const errors: ParseError[] = [];
  const root = parseTree(text, errors, OPTIONS);
  return errors.length ? null : (root ?? null);
}

/** The value of the text, or undefined when it does not parse. */
export function value(text: string): unknown {
  if (text.trim() === '') return undefined;
  try {
    return tree(text) ? JSON.parse(text) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Sets one value; only its bytes change (R2).
 *
 * `undefined` removes it.
 */
export function set(text: string, path: Path, next: unknown): string {
  if (text.trim() === '') {
    return path.length ? set('{}', path, next) : JSON.stringify(next, null, 2);
  }
  // A list's item goes with the comma before it, the first with the one
  // after it. `modify` cuts the wrong bytes when it removes the last item
  // of a list written on one line, and lays out the whole list anew.
  const at = path[path.length - 1];
  if (next === undefined && typeof at === 'number') {
    const list = findNodeAtLocation(parseTree(text) ?? ({} as Node), path.slice(0, -1));
    const items = list?.type === 'array' ? (list.children ?? []) : [];
    const [from, to] = at > 0 ? [items[at - 1] && items[at - 1].offset + items[at - 1].length, items[at] && items[at].offset + items[at].length] : [items[0]?.offset, items[1]?.offset];
    if (from !== undefined && to !== undefined) {
      return text.slice(0, from) + text.slice(to);
    }
  }
  return applyEdits(text, modify(text, path as JSONPath, next, { formattingOptions: FORMAT }));
}
