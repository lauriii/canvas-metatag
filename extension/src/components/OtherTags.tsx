/**
 * Other tags: this scope's meta and link rows, the ones it inherits with a
 * switch each, and "Paste a snippet" (seo-dialog "Other tags open in a
 * sheet"). Rows are written into the working copy as they are edited; a
 * row with no value yet is never sent (model.ts prune()), and one that was
 * never given a key or a value is gone when the sheet closes.
 */
import { SegmentedControl, Select, Switch } from '@radix-ui/themes';
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

import { useApp } from '../App';
import { isSentRow, setPath } from '../model';
import { reviewPaste, PASTE_MAX, type PasteVerdict } from '../paste';
import {
  LINK_KINDS,
  MAX_PER_KEY,
  emptyTagsWords,
  fullTagsWords,
  inheritedState,
  inheritedView,
  isPropertyKey,
  keyLabel,
  moduleTagsWords,
  orphanOffs,
  tagIdentity,
  tagLine,
  tagProblem,
  tagValueProblem,
  tagsFull,
  typedValueProblem,
  unwritten,
  withOff,
  withoutShadowedOff,
  type TagProblem,
} from '../tags';
import type { Jump, Part, Scope, TagPolicy, TagRow } from '../types';
import { resolve, composed, tagOf } from '../values';
import { Sheet } from './Header';
import { Field, Guide } from './Field';
import { Btn } from './ui';
import { ValueField } from './Value';

/** Where a control the policy points at is, as a jump. */
const jumpTo = (policy: TagPolicy, control: string): Jump | null => {
  const at = policy.controls[control];
  return at ? { scope: at.scope === 'site' ? 'site' : 'target', tab: at.tab, field: at.field } : null;
};



/** A row's value as visitors get it, for the previewed item: a path on the public address. */
function useShown() {
  const { state, view } = useApp();
  const base = state.server?.origin.url.replace(/\/$/, '') ?? '';
  return (row: TagRow): string => {
    const value = row.value;
    if (!value || !view) return '';
    if ('text' in value) return row.element === 'link' && value.text.startsWith('/') ? base + value.text : value.text;
    if ('parts' in value) return composed(value, 'line', view.lookup).join('');
    return resolve(value, row.element === 'meta' ? 'line' : 'address', view.lookup).value;
  };
}

/**
 * A row's value at rest: typed text as it is; at a type, its fields as
 * chips, as the Description shows them, so that a row that follows a field
 * never reads as fixed text every item gets.
 */
function useAtRest() {
  const { view } = useApp();
  const shown = useShown();
  return (row: TagRow): ReactNode => {
    const value = row.value;
    if (!value || !view || 'text' in value) return shown(row) || null;
    const parts: Part[] = 'parts' in value ? value.parts : [value as Part];
    return parts.map((part, at) =>
      'text' in part ? (
        <span key={at}>{part.text}</span>
      ) : (
        <span key={at} className="seo-field-chip">
          {tagOf(part, view.lookup)}
        </span>
      ),
    );
  };
}

export function OtherTagsSheet(props: { scope: Scope; onClose(): void }) {
  const { state, dispatch, locked, openSheet, goTo, closeSheet } = useApp();
  const server = state.server!;
  const policy = server.tag_policy!;
  const scope = props.scope;
  const kind = scope === 'site' ? 'site' : server.target!.scope;
  const prefix = scope === 'site' ? 'values.' : '';
  const values = scope === 'site' ? state.edits.site.values : state.edits.target;
  // A row being added has no key yet: the working copy keeps no empty text.
  const rows = (values.tags ?? []).map((row) => ({ ...row, key: row.key ?? '' }) as TagRow);
  // An own row for a key this scope turned off takes the key back: the off
  // row goes.
  const write = (next: TagRow[]) => {
    const kept = withoutShadowedOff(next);
    dispatch({ type: 'edit', scope, path: `${prefix}tags`, value: kept.length ? kept : undefined });
  };
  const readOnly = locked[scope];
  const [open, setOpen] = useState<number | null>(null);
  const [pasting, setPasting] = useState(false);
  // Back from the paste panel, its button has focus again.
  const [fromPaste, setFromPaste] = useState(false);
  const shown = useShown();
  const atRest = useAtRest();
  const feeds = policy.feeds;
  const label = (row: TagRow) => keyLabel(row, feeds);
  const here = kind === 'page' ? 'on this page' : kind === 'template' ? `for every ${server.target!.label}` : '';
  const Here = kind === 'page' ? 'Set on this page' : kind === 'template' ? `Set for every ${server.target!.label}` : 'Set for the site';
  const site = scope === 'target' ? server.site.values.tags ?? [] : [];
  const codes = (scope === 'site' ? state.edits.site.identity.verification : server.site.identity.verification)?.map((one) => one.name) ?? [];
  const metatag = server.resolved?.metatag ?? [];
  const modules = (server.resolved?.sources ?? []).filter((one) => one.source.startsWith('module:')).length;
  const own = rows.map((row, index) => ({ row, index })).filter(({ row }) => !row.off);
  const opener = useRef<HTMLButtonElement>(null);
  const paster = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const fullId = useId();
  // The row whose editor closed by Done or Escape: its button takes focus.
  const refocus = useRef<number | null>(null);

  // Rows never given a key or a value are gone once the sheet closes, by
  // Back, Escape, Show or Go to Site alike: never counted, never kept.
  const latest = useRef({ rows, write });
  latest.current = { rows, write };
  // A key turned off that an own row now sets goes too (write()).
  useEffect(
    () => () => {
      const { rows: now, write: put } = latest.current;
      const kept = withoutShadowedOff(now.filter((row) => !unwritten(row)));
      if (kept.length !== now.length) put(kept);
    },
    [],
  );
  useLayoutEffect(() => {
    if (refocus.current !== null) {
      const button = list.current?.querySelector<HTMLElement>(`[data-tag-row="${refocus.current}"]`);
      (button ?? opener.current)?.focus();
      refocus.current = null;
    }
  });
  useEffect(() => {
    if (fromPaste && !pasting) {
      paster.current?.focus();
      setFromPaste(false);
    }
  }, [fromPaste, pasting]);

  // A new row that was left without anything typed is gone, and a key this
  // scope turned off goes once a row of its own sets it. `focus`: closed by
  // Done or Escape, so focus goes back to the row (or to Add tag).
  const leave = (index: number, focus: boolean) => {
    const row = rows[index];
    if (row && unwritten(row)) {
      write(rows.filter((_, at) => at !== index));
      if (focus) opener.current?.focus();
    } else {
      const kept = withoutShadowedOff(rows);
      if (kept.length !== rows.length) write(kept);
      if (focus) refocus.current = row ? kept.indexOf(row) : index;
    }
    setOpen(null);
  };

  // Remove, with Undo; focus moves on to the next row (or the one before,
  // or Add tag), as Remove does in Services.
  const remove = (index: number, toRows = true) => {
    const removed = rows[index];
    const next = withoutShadowedOff(rows.filter((_, at) => at !== index));
    const all = scope === 'site' ? state.edits.site : state.edits.target;
    if (unwritten(removed)) {
      write(next);
    } else {
      dispatch({ type: 'apply', scope, values: setPath(all, `${prefix}tags`, next.length ? next : undefined), undo: `Removed ${label(removed)}` });
    }
    setOpen(null);
    const others = own.filter((one) => one.index !== index);
    const after = !toRows ? undefined : (others.find((one) => one.index > index) ?? [...others].reverse().find((one) => one.index < index));
    if (after) {
      refocus.current = next.indexOf(after.row);
    } else {
      opener.current?.focus();
    }
  };

  const show = (control: string) => {
    const to = jumpTo(policy, control);
    if (to) {
      closeSheet(false);
      goTo(to);
    }
  };

  if (pasting) {
    return (
      // Its own sheet level: back up, its button takes focus again.
      <Sheet
        key="paste"
        title="Paste a snippet"
        backLabel="Other tags"
        onBack={() => {
          setFromPaste(true);
          setPasting(false);
        }}
        onClose={props.onClose}
      >
        <PastePanel
          kind={kind}
          policy={policy}
          rows={rows.filter((row) => !unwritten(row))}
          canSite={server.can.site}
          onShow={show}
          onSite={() => show('services')}
          onAdd={(added) => {
            write([...rows, ...added]);
            setFromPaste(true);
            setPasting(false);
          }}
        />
      </Sheet>
    );
  }

  const inherited = (title: string, group: TagRow[], from: 'site' | 'metatag') => {
    if (group.length === 0) return null;
    const count = new Map<string, number>();
    for (const row of group) count.set(tagIdentity(row), (count.get(tagIdentity(row)) ?? 0) + 1);
    // Where the group's rows are changed: said once, under its heading.
    const note = inheritedView({ status: 'applies', from, scope, here, shown: '', first: false, refused: false, readOnly }).note;
    return (
      <section className="seo-tags-group" aria-labelledby={`seo-tags-${from}`}>
        <h3 id={`seo-tags-${from}`} className="seo-group-label">
          {title}
        </h3>
        {note && <p className="seo-tags-group-note">{note}</p>}
        <ul className="seo-tags-list">
          {group.map((row, index) => {
            const identity = tagIdentity(row);
            const status = inheritedState(row, from, rows, site, codes);
            const off = status === 'off';
            const many = count.get(identity) ?? 1;
            const { words, state: sentence, switchable } = inheritedView({
              status,
              from,
              scope,
              here,
              shown: shown(row),
              first: group.findIndex((one) => tagIdentity(one) === identity) === index,
              refused: !!tagProblem(row, kind, policy),
              readOnly,
            });
            return (
              <li key={index} className="seo-tag" data-off={off || undefined}>
                <span className="seo-tag-text">
                  <code>{label(row)}</code>
                  <span dir="auto" data-state={sentence || undefined}>
                    {words}
                  </span>
                </span>
                {switchable && (
                  <Switch
                    size="2"
                    checked={!off}
                    aria-label={many > 1 ? `Use the ${many} ${label(row)} ${row.element === 'link' ? 'links' : 'tags'} ${here}` : `Use ${label(row)} ${here}`}
                    onCheckedChange={(checked) => write(withOff(rows, row, !checked))}
                  />
                )}
              </li>
            );
          })}
        </ul>
      </section>
    );
  };

  // Keys turned off that nothing inherited sets any more.
  const orphans = scope === 'target' ? orphanOffs(rows, [...site, ...metatag]) : [];
  const full = tagsFull(rows);
  const nothing = own.length === 0 && site.length === 0 && metatag.length === 0 && orphans.length === 0;
  return (
    <Sheet key="tags" title="Other tags" onClose={props.onClose} focusTitle={!fromPaste}>
      {!readOnly && (
        <div className="seo-tags-actions">
          <Btn ref={paster} variant="soft" onClick={() => setPasting(true)}>
            Paste a snippet
          </Btn>
          <Btn
            ref={opener}
            variant="ghost"
            disabled={full}
            aria-describedby={full ? fullId : undefined}
            onClick={() => {
              const next = withoutShadowedOff([...rows.filter((row) => !unwritten(row)), { element: 'meta', attr: 'name', key: '' }]);
              write(next);
              setOpen(next.length - 1);
            }}
          >
            Add tag
          </Btn>
          {full && (
            <p id={fullId} className="seo-tags-full">
              {fullTagsWords(kind)}
            </p>
          )}
        </div>
      )}
      {readOnly && scope === 'site' && <p className="seo-quiet">Only people who administer SEO site settings can change these.</p>}
      {nothing && <p className="seo-tags-empty">{emptyTagsWords(kind, readOnly)}</p>}
      {own.length > 0 && (
        <section className="seo-tags-group" aria-labelledby="seo-tags-own">
          <h3 id="seo-tags-own" className="seo-group-label">
            {Here}
          </h3>
          <ul className="seo-tags-list" ref={list}>
            {own.map(({ row, index }) =>
              open === index && !readOnly ? (
                <li key={index}>
                  <TagEditor
                    index={index}
                    scope={scope}
                    kind={kind}
                    policy={policy}
                    rows={rows}
                    canSite={server.can.site}
                    onShow={show}
                    onSite={() => show('services')}
                    onDone={(focus) => leave(index, focus)}
                    onRemove={() => remove(index)}
                  />
                </li>
              ) : readOnly ? (
                <li key={index} className="seo-tag">
                  <span className="seo-tag-text">
                    <code>{label(row)}</code>
                    <span dir="auto">{atRest(row)}</span>
                  </span>
                </li>
              ) : (
                <li key={index} className="seo-tag">
                  <button type="button" className="seo-tag-text" data-tag-row={index} onClick={() => setOpen(index)}>
                    {/* Named by what it shows: "rating: general". */}
                    <code>{row.key ? label(row) : 'New tag'}</code>
                    <span className="seo-visually-hidden">: </span>
                    <span dir="auto">{atRest(row) ?? 'Empty'}</span>
                  </button>
                </li>
              ),
            )}
          </ul>
        </section>
      )}
      {inherited('From the site', site, 'site')}
      {inherited('From the Metatag module', metatag, 'metatag')}
      {orphans.length > 0 && (
        // Stored, and nothing sets the key now: in sight, with a way out.
        <section className="seo-tags-group" aria-labelledby="seo-tags-orphans">
          <h3 id="seo-tags-orphans" className="seo-group-label">
            No longer inherited
          </h3>
          <ul className="seo-tags-list">
            {orphans.map((index) => (
              <li key={index} className="seo-tag" data-off>
                <span className="seo-tag-text">
                  <code>{label(rows[index])}</code>
                  <span data-state>Off {here}</span>
                </span>
                {!readOnly && (
                  <Btn
                    variant="ghost"
                    size={24}
                    aria-label={`Remove ${label(rows[index])}`}
                    onClick={() => remove(index, false)}
                  >
                    Remove
                  </Btn>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {modules > 0 && (
        <p className="seo-tags-note">
          {moduleTagsWords(modules)}{' '}
          <Btn variant="ghost" size={24} onClick={() => openSheet({ kind: 'output' })}>
            View output
          </Btn>
        </p>
      )}
    </Sheet>
  );
}

/** One row being edited: meta or link, its key, its value and the tag it gives. */
function TagEditor(props: {
  index: number;
  scope: Scope;
  kind: 'page' | 'template' | 'site';
  policy: TagPolicy;
  rows: TagRow[];
  canSite: boolean;
  onShow(control: string): void;
  onSite(): void;
  /** `focus`: closed by Done or Escape, not by focus leaving. */
  onDone(focus: boolean): void;
  onRemove(): void;
}) {
  const { state, dispatch } = useApp();
  const { index, scope, kind, policy, rows } = props;
  const row = rows[index];
  const prefix = scope === 'site' ? 'values.' : '';
  const errors = state.errors[scope];
  const shown = useShown();
  const root = useRef<HTMLDivElement>(null);
  const keyId = useId();
  const [key, setKey] = useState(row.key);
  const [problem, setProblem] = useState<TagProblem | null>(null);
  const [chosenAttr, setChosenAttr] = useState(row.key !== '');
  const [content, setContent] = useState(row.value && 'text' in row.value ? row.value.text : '');
  const [valueError, setValueError] = useState<string | null>(null);
  useEffect(() => {
    document.getElementById(keyId)?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const put = (next: TagRow) => dispatch({ type: 'edit', scope, path: `${prefix}tags.${index}`, value: next });
  const choose = (element: string) => {
    const next = (element === 'link'
      ? { element: 'link', attr: 'rel', key: 'me', ...(row.value ? { value: row.value } : {}) }
      : { element: 'meta', attr: 'name', key: '', ...(row.value ? { value: row.value } : {}) }) as TagRow;
    setKey(next.key);
    setProblem(null);
    put(next);
  };
  // A refused key stays typed here and is never written: the row keeps
  // the key it had.
  const checkKey = (text: string) => {
    const next = { ...row, key: text.trim() } as TagRow;
    // Ten rows of one key at most, as the server counts them.
    const same = rows.filter((one, at) => at !== index && !one.off && isSentRow(one) && tagIdentity(one) === tagIdentity(next)).length;
    const found =
      text.trim() === ''
        ? null
        : (tagProblem(next, kind, policy) ?? (same >= MAX_PER_KEY ? { message: policy.messages.per_key.replace('%key', next.key) } : null));
    setProblem(found);
    if (!found) {
      put({ ...row, key: text.trim() } as TagRow);
    }
  };
  // A refused value, the same: the row keeps its last good one, and nothing
  // the server would refuse is sent.
  const checkValue = (text: string) => {
    const found = text.trim() === '' ? null : tagValueProblem(text, row.element === 'meta', policy);
    setValueError(found);
    if (!found) {
      put({ ...row, value: text.trim() === '' ? undefined : { text } } as TagRow);
    }
  };
  const serverKey = errors[`${prefix}tags.${index}.key`];
  const message = problem?.message ?? serverKey;
  // A type's rows may follow a field (a meta row's content composes); a
  // page's and the site's are typed.
  const typed = kind !== 'template';
  // A type's typed text is checked as the server checks it: it stays typed
  // with the sentence, and is never sent (App: tags.ts refusedRows()).
  const typedError = typed ? null : typedValueProblem(row.value, row.element === 'meta', policy);
  // The tag line follows the typing; a refused tag is not added at all.
  const value = typed ? shown({ ...row, value: content.trim() ? { text: content } : undefined } as TagRow) : shown(row);
  const refused = !!(message || valueError || typedError);

  return (
    <div
      ref={root}
      className="seo-tag-editor"
      role="group"
      aria-label={row.key ? `Tag ${row.key}` : 'New tag'}
      onBlur={(event) => {
        if (!root.current?.contains(event.relatedTarget as Node | null) && !(event.relatedTarget as HTMLElement | null)?.closest('[data-radix-popper-content-wrapper], .seo-menu')) {
          props.onDone(false);
        }
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !event.defaultPrevented) {
          // The row closes first, its button keeps focus; a second Escape
          // closes the sheet.
          event.preventDefault();
          event.stopPropagation();
          props.onDone(true);
        }
      }}
    >
      <SegmentedControl.Root
        size="1"
        className="seo-segmented"
        aria-label="Kind of tag"
        value={row.element}
        onValueChange={(element) => element && element !== row.element && choose(element)}
      >
        {/* A radio group: an arrow key moves the choice, not only focus. */}
        <SegmentedControl.Item value="meta" onFocus={() => row.element !== 'meta' && choose('meta')}>
          Meta tag
        </SegmentedControl.Item>
        <SegmentedControl.Item value="link" onFocus={() => row.element !== 'link' && choose('link')}>
          Link
        </SegmentedControl.Item>
      </SegmentedControl.Root>

      {row.element === 'meta' ? (
        <div className="seo-field" data-invalid={message ? '' : undefined}>
          <div className="seo-label-row">
            <label htmlFor={keyId}>Name</label>
          </div>
          <div className="seo-tag-key">
            <input
              id={keyId}
              className="seo-input"
              spellCheck={false}
              autoComplete="off"
              value={key}
              aria-invalid={message ? true : undefined}
              aria-describedby={message ? `${keyId}-error` : undefined}
              onChange={(event) => {
                setKey(event.target.value);
                // An Open Graph key is a property, unless the editor chose.
                if (!chosenAttr && row.element === 'meta') {
                  const attr = isPropertyKey(event.target.value) ? 'property' : 'name';
                  if (attr !== row.attr) put({ ...row, attr } as TagRow);
                }
              }}
              onBlur={() => checkKey(key)}
              onKeyDown={(event) => event.key === 'Enter' && checkKey(key)}
            />
            {/* The attribute the name is written in, as the tag line shows it. */}
            <Select.Root
              value={row.attr}
              onValueChange={(attr) => {
                setChosenAttr(true);
                put({ ...row, attr } as TagRow);
              }}
            >
              <Select.Trigger className="seo-select-box seo-tag-attr" aria-label="Attribute" />
              <Select.Content position="popper" align="end" className="seo-select-content">
                <Select.Item value="name">name</Select.Item>
                <Select.Item value="property">property</Select.Item>
              </Select.Content>
            </Select.Root>
          </div>
          {message && (
            <Guide id={`${keyId}-error`} tone="error" role="alert">
              {message}
              {problem?.control && (
                <Btn variant="ghost" size={24} onClick={() => props.onShow(problem.control!)}>
                  Show
                </Btn>
              )}
              {problem?.reason === 'site_only' && props.canSite && (
                <Btn variant="ghost" size={24} onClick={props.onSite}>
                  Go to Site
                </Btn>
              )}
            </Guide>
          )}
        </div>
      ) : (
        <div className="seo-tag-link">
          <div className="seo-field">
            <div className="seo-label-row">
              <label htmlFor={keyId}>Kind</label>
            </div>
            <Select.Root
              value={row.key}
              onValueChange={(rel) => put({ ...row, key: rel, ...(rel === 'alternate' ? { type: row.type ?? 'application/rss+xml' } : { type: undefined }) } as TagRow)}
            >
              <Select.Trigger id={keyId} className="seo-select-box" />
              <Select.Content position="popper" className="seo-select-content">
                {LINK_KINDS.map((one) => (
                  <Select.Item key={one.rel} value={one.rel}>
                    {one.label}
                  </Select.Item>
                ))}
              </Select.Content>
            </Select.Root>
          </div>
          {row.key === 'alternate' && (
            <div className="seo-field">
              <div className="seo-label-row">
                <label htmlFor={`${keyId}-format`}>Format</label>
              </div>
              <Select.Root value={row.type ?? 'application/rss+xml'} onValueChange={(type) => put({ ...row, type } as TagRow)}>
                <Select.Trigger id={`${keyId}-format`} className="seo-select-box" />
                <Select.Content position="popper" className="seo-select-content">
                  {Object.entries(policy.feeds).map(([type, label]) => (
                    <Select.Item key={type} value={type}>
                      {label}
                    </Select.Item>
                  ))}
                </Select.Content>
              </Select.Root>
            </div>
          )}
        </div>
      )}

      {typed ? (
        <Field
          scope={scope}
          path={`${prefix}tags.${index}.value`}
          label={row.element === 'meta' ? 'Content' : 'Address'}
          error={valueError ?? undefined}
          noReset
        >
          {(field) => (
            <input
              id={field.id}
              className="seo-input"
              dir={row.element === 'meta' ? 'auto' : undefined}
              inputMode={row.element === 'link' ? 'url' : undefined}
              spellCheck={row.element === 'meta'}
              value={content}
              disabled={field.disabled}
              aria-invalid={field.invalid || undefined}
              aria-describedby={field.describedBy}
              onChange={(event) => setContent(event.target.value)}
              onBlur={() => checkValue(content)}
            />
          )}
        </Field>
      ) : (
        <ValueField
          path={`tags.${index}.value`}
          label={row.element === 'meta' ? 'Content' : 'Address'}
          kind={row.element === 'meta' ? 'text' : 'address'}
          linkable
          noReset
          error={typedError ?? undefined}
          instead="the tag is left out"
          oneLine
        />
      )}

      <p className="seo-tag-line" aria-label="The tag visitors get">
        {refused || (row.value && !value) ? (
          // Refused, or a linked value that gives nothing for the item
          // (its field says why, once): no tag at all.
          <span className="seo-meta">Not added</span>
        ) : (
          <code>{tagLine({ ...row, key: row.element === 'meta' ? key : row.key } as TagRow, value || '…')}</code>
        )}
      </p>
      <div className="seo-tag-foot">
        <Btn variant="ghost" onClick={props.onRemove}>
          Remove
        </Btn>
        <Btn variant="soft" onClick={() => props.onDone(true)}>
          Done
        </Btn>
      </div>
    </div>
  );
}

/**
 * "Paste a snippet": one verdict per element; allowed ones added on confirm.
 * Once read, the outcome and its one action come first, the snippet shrinks
 * to two lines, and the tags are grouped: what will be added, then what is
 * skipped and why.
 */
function PastePanel(props: {
  kind: 'page' | 'template' | 'site';
  policy: TagPolicy;
  /** The scope's stored rows, keys turned off included: they count towards the 20. */
  rows: TagRow[];
  canSite: boolean;
  onShow(control: string): void;
  onSite(): void;
  onAdd(rows: TagRow[]): void;
}) {
  const [text, setText] = useState('');
  const id = useId();
  const result = text.trim() ? reviewPaste(text, props.kind, props.policy, props.rows.filter(isSentRow)) : null;
  const verdicts: PasteVerdict[] = result?.verdicts ?? [];
  const added = verdicts.flatMap((one) => (one.row ? [one.row] : []));
  const skipped = verdicts.filter((one) => !one.row);
  const read = verdicts.length > 0;
  const group = (title: string, items: PasteVerdict[], adds: boolean) =>
    items.length > 0 && (
      <section className="seo-tags-review-group" aria-labelledby={`${id}-${adds ? 'added' : 'skipped'}`}>
        <h3 id={`${id}-${adds ? 'added' : 'skipped'}`} className="seo-group-label">
          {title}
        </h3>
        <ul className="seo-tags-review">
          {items.map((one, index) => (
            <li key={index} data-added={adds || undefined}>
              <code>{one.tag}</code>
              {!adds && (
                <span className="seo-meta">
                  {one.verdict}
                  {one.show && (
                    <Btn variant="ghost" size={24} onClick={() => props.onShow(one.show!)}>
                      Show
                    </Btn>
                  )}
                  {one.site && props.canSite && (
                    <Btn variant="ghost" size={24} onClick={props.onSite}>
                      Go to Site
                    </Btn>
                  )}
                </span>
              )}
            </li>
          ))}
        </ul>
      </section>
    );
  return (
    <div className="seo-tags-paste">
      <div className="seo-field">
        <div className="seo-label-row">
          <label htmlFor={id}>Snippet</label>
        </div>
        <textarea
          id={id}
          className="seo-input"
          rows={read ? 2 : 4}
          data-read={read || undefined}
          spellCheck={false}
          maxLength={PASTE_MAX + 1}
          placeholder={'<meta name="…" content="…">'}
          value={text}
          aria-describedby={read ? undefined : `${id}-note`}
          // eslint-disable-next-line jsx-a11y/no-autofocus
          autoFocus
          onChange={(event) => setText(event.target.value)}
        />
        {/* Once read, the outcome below takes its place. */}
        {!read && (
          <p id={`${id}-note`} className="seo-guide">
            Only meta and link tags are read. The pasted text isn&apos;t kept.
          </p>
        )}
      </div>
      {result?.error && (
        <p className="seo-guide" data-tone="error" role="alert">
          {result.error}
        </p>
      )}
      {read && (
        <div className="seo-creview-foot" role="status">
          {added.length === 0 ? (
            <span className="seo-meta">Nothing new to add.</span>
          ) : (
            <>
              <span className="seo-meta">
                {added.length} will be added{skipped.length > 0 && ` · ${skipped.length} skipped`}
              </span>
              {/* Soft: the bar's Save may be in sight, and stays the one solid button. */}
              <Btn variant="soft" onClick={() => props.onAdd(added)}>
                Add {added.length} {added.length === 1 ? 'tag' : 'tags'}
              </Btn>
            </>
          )}
        </div>
      )}
      {read && (
        <div role="group" aria-label="What the snippet holds">
          {group('Will be added', verdicts.filter((one) => one.row), true)}
          {group('Skipped', skipped, false)}
        </div>
      )}
    </div>
  );
}
