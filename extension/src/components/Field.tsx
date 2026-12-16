import {
  CrossCircledIcon,
  ExclamationTriangleIcon,
  ResetIcon,
} from '@radix-ui/react-icons';
import { Tooltip } from '@radix-ui/themes';
import {
  type ChangeEvent,
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';

import { useApp } from '../App';
import { stageMatch } from '../checks';
import { AI_SENDS, type Meter, emptyDescription, source as sourceOf } from '../model';
import type { Action, Issue, Scope, State } from '../types';
import { Btn, SparkleIcon, reveal, revealSpan } from './ui';

/** The disclosure a field sits in: a jump opens it first. */
export const DisclosureContext = createContext<{ open(): void } | null>(null);

/** What the bar says after a one-click fix, by the fix's label. */
const DONE: Record<string, string> = {
  'Remove the repeat': 'Repeat removed',
  'Show in search results': 'Shown in search results',
  'Allow text previews': 'Text previews allowed',
  'Allow large previews': 'Large previews allowed',
};
export const fixedText = (label: string) => DONE[label] ?? 'Fixed';

export interface FieldOptions {
  scope: Scope;
  /** The dotted path within the scope: errors, reset and jumps use it. */
  path: string;
  label: string;
  /** Other paths this control also stores (their errors and jumps land here). */
  also?: string[];
  /** The source word when no layer supplies a value: "Same as search title". */
  fallback?: string;
  /** Replaces the computed source word. */
  source?: ReactNode;
  /** What Reset returns to, for its tooltip: "Back to …". */
  resetTip?: string;
  /** What Reset clears, when not the field: "title ending". */
  resetWhat?: string;
  /** Replaces the plain reset of `path`. */
  onReset?(): void;
  /** A message of the dialog's own, shown like the server's. */
  error?: string;
  /** The aside's action while nothing is set: "Use the site pattern". */
  action?: ReactNode;
  /** No Reset in the aside: the control has its own way back (a box's ×). */
  noReset?: boolean;
  /** The label shown, where its group says the rest ("Name" under Organizer); `label` stays its name. */
  shortLabel?: string;
  /** A part in its group's sheet: what the group misses, and what the page lacks, is said once for the group. */
  quiet?: boolean;
  /**
   * A jump shows what the field changes, above it: from the first of these
   * elements (in order of preference) that fits with the control jumped to.
   */
  revealFrom?: string[];
}

export interface FieldParts {
  /** Give it to the control. */
  id: string;
  labelId: string;
  /** The source word's id, for the control's description; '' without one. */
  asideId: string;
  invalid: boolean;
  disabled: boolean;
  /** A value is stored at this scope. */
  set: boolean;
  /** Source word and one action; null when there is nothing to say. */
  aside: ReactNode;
  /** The aside stays visible: an Undo is on offer. */
  pinned: boolean;
  message: string | undefined;
  focused: boolean;
  /** On the field's outer element. */
  ref: React.RefObject<HTMLDivElement>;
  onFocus(): void;
  onBlur(event: FocusEvent<HTMLElement>): void;
}

/** Everything a field knows about itself: its source, its error, its jump target. */
export function useField(options: FieldOptions): FieldParts {
  const { scope, path, label } = options;
  const { state, dispatch, view, locked, jump, goTo, setFocusField } =
    useApp();
  const server = state.server!;
  const target = server.target;
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  const disclosure = useContext(DisclosureContext);
  const paths = [path, ...(options.also ?? [])];
  const [focused, setFocused] = useState(false);

  // A jump: open the disclosure, scroll, focus, wash, say so.
  const handled = useRef(jump?.seq ?? 0);
  useEffect(() => {
    if (
      !jump ||
      jump.seq === handled.current ||
      jump.scope !== scope ||
      !paths.some(
        (own) => jump.field === own || jump.field.startsWith(`${own}.`),
      )
    ) {
      return;
    }
    handled.current = jump.seq;
    disclosure?.open();
    dispatch({ type: 'flash', flash: `Moved to ${label}` });
    let wash: ReturnType<typeof setTimeout>;
    // After the tab and the disclosure have been shown.
    const frame = requestAnimationFrame(() => {
      const root = ref.current;
      if (!root) {
        return;
      }
      root.closest('.seo-disclosure-body')?.removeAttribute('data-closed');
      if (options.revealFrom) {
        // The choice jumped to, and what it shows under it.
        const control = root.querySelector('[data-reveal-end]') ?? root.querySelector('[data-focus]') ?? root;
        revealSpan(options.revealFrom.map((selector) => root.ownerDocument.querySelector(selector)), control);
      } else {
        reveal(root, 'center');
      }
      // The input itself; the label only where there is none.
      (
        document.getElementById(id) ??
        root.querySelector<HTMLElement>('[data-focus]') ??
        document.getElementById(`${id}-label`)
      )?.focus({ preventScroll: true });
      root.dataset.wash = '';
      wash = setTimeout(() => delete root.dataset.wash, 1500);
    });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(wash);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jump?.seq]);

  const message =
    options.error ??
    Object.entries(state.errors[scope]).find(([key]) =>
      paths.some((own) => key === own || key.startsWith(`${own}.`)),
    )?.[1];

  const page = target?.scope === 'page';
  const from = scope === 'target' && view ? paths.map(view.source) : [];
  const set = from.includes('target');
  // What a reset returns to.
  const below =
    scope === 'target' && target
      ? sourceOf(path, {
          target: {},
          from_default: target.from_default,
          site: server.site.values,
        })
      : 'fallback';
  const language =
    server.languages[target?.default_langcode ?? ''] ?? 'default-language';
  const disabled = locked[scope];
  // Reset and its Undo remove the button that was pressed: focus stays in the
  // field. A control that is swapped once more as the value settles (a box
  // giving way to a composer) would drop it: for a few frames, focus that
  // fell out of the dialog comes back.
  const stayOnField = (frames = 8) =>
    requestAnimationFrame(() => {
      if (frames < 8 && document.activeElement && document.activeElement !== document.body) {
        return;
      }
      (
        document.getElementById(id) ??
        ref.current?.querySelector<HTMLElement>('[data-focus]') ??
        // The control that replaced it (a box, a select), else the label.
        ref.current?.querySelector<HTMLElement>('input, textarea, button:not([data-link])') ??
        document.getElementById(`${id}-label`)
      )?.focus({ preventScroll: true });
      if (frames > 0) {
        stayOnField(frames - 1);
      }
    });
  const justReset =
    state.undo?.text === 'Reset' &&
    state.undo.path !== undefined &&
    paths.includes(state.undo.path);
  // "Reset · Undo" stays in sight for 6 s.
  const [pinned, setPinned] = useState(false);
  useEffect(() => {
    if (!justReset) {
      setPinned(false);
      return;
    }
    setPinned(true);
    const timer = setTimeout(() => setPinned(false), 6000);
    return () => clearTimeout(timer);
  }, [justReset]);

  const shown = set ? 'target' : from.find((one) => one !== 'fallback');
  let word: ReactNode = options.source;
  if (word === undefined && scope === 'target' && target) {
    word =
      shown === 'target'
        ? page
          ? 'Set on this page'
          : `Set for every ${target.label}`
        : shown === 'default'
          ? `From the ${language} version`
          : shown === 'site'
            ? 'Site default'
            : options.fallback;
  }

  let action: ReactNode = null;
  if (justReset) {
    // Where the value now comes from, beside its Undo: "Reset · Set for
    // every Article · Undo". The field's description keeps the source
    // alone; the live region says Reset.
    action = (
      <Btn
        variant="ghost"
        size={24}
        accent
        onClick={() => {
          dispatch({ type: 'undo' });
          stayOnField();
        }}
      >
        Undo
      </Btn>
    );
  } else if (set && !disabled && !options.noReset) {
    const back =
      options.resetTip ??
      (below === 'site'
        ? 'the site default'
        : below === 'default'
          ? `the ${language} version`
          : 'the default');
    // Nothing to go back to: Reset clears.
    const none = !options.resetTip && below === 'fallback' && !options.fallback;
    action = (
      <Tooltip content={none ? 'Back to empty' : `Back to ${back}`}>
        <Btn
          variant="ghost"
          size={24}
          aria-label={`Reset ${options.resetWhat ?? label}`}
          onClick={() => {
            if (options.onReset) {
              options.onReset();
            } else {
              dispatch({ type: 'reset', scope, path });
            }
            stayOnField();
          }}
        >
          <ResetIcon aria-hidden width="12" height="12" />
          Reset
        </Btn>
      </Tooltip>
    );
  } else if (set) {
    action = null;
  } else if (shown === 'site' && server.can.site && !disabled) {
    action = (
      <Btn
        variant="ghost"
        size={24}
        aria-label={`Edit the site default for ${label}`}
        onClick={() =>
          // The part that comes from the site: the title's ending.
          goTo({
            scope: 'site',
            tab: 'defaults',
            field: `values.${paths[from.indexOf('site')] ?? path}`,
          })
        }
      >
        Edit
      </Btn>
    );
  } else if (!disabled) {
    action = options.action ?? null;
  }

  return {
    id,
    labelId: `${id}-label`,
    asideId: word ? `${id}-aside` : '',
    invalid: message !== undefined,
    disabled,
    set,
    aside:
      word || action ? (
        <>
          {(word || justReset) && (
            <span>
              {justReset && (word ? 'Reset · ' : 'Reset ·')}
              {word && <span id={`${id}-aside`}>{word}</span>}
              {justReset && (word ? ' ·' : '')}
            </span>
          )}
          {action}
        </>
      ) : null,
    pinned,
    message,
    focused,
    ref,
    onFocus() {
      setFocused(true);
      setFocusField(path);
    },
    onBlur(event) {
      if (!event.currentTarget.contains(event.relatedTarget)) {
        setFocused(false);
        setFocusField((current) => (current === path ? null : current));
      }
    },
  };
}

/**
 * The issue a field shows under itself: the first one to fix or improve that
 * is about it. `holding`: the control holds text it has not handed over.
 */
function useIssue(scope: Scope, path: string, holding = false): Issue | undefined {
  const { issues, state } = useApp();
  return scope === 'target'
    ? issues.find(
        (issue) =>
          issue.severity !== 'info' &&
          issue.jump?.scope === 'target' &&
          issue.jump.field === path &&
          !issue.id.startsWith('schema-required:') &&
          // Hand-added items are said item by item, under the JSON-LD.
          !issue.id.startsWith('hand-') &&
          // What a feature needs is the field's own guidance: "Needed for …".
          !issue.id.startsWith('feature-needs:') &&
          // The name field says it with its way to the title.
          issue.id !== 'schema-name-title' &&
          // A link says what it gives under its own field.
          !issue.id.startsWith('link-'),
      )
    : // Site: a row with a Site fix stays under the field it changes
      // ("Use these profiles" under Profiles), as do profiles that differ
      // past the ten Profiles hold, with no fix, until what it is about is
      // edited, or is being typed: Checks read the saved Site.
      issues.find((issue) => {
        const about = issue.fix && 'site' in issue.fix ? issue.fix.site.path : issue.id === 'profiles-differ' ? path : null;
        return (
          issue.severity !== 'info' &&
          issue.jump?.scope === 'site' &&
          issue.jump.field === path &&
          about !== null &&
          !(holding && about === path) &&
          siteSaved(state, about)
        );
      });
}

/** The value at a dotted path, or undefined. */
const at = (from: unknown, path: string): unknown =>
  path.split('.').reduce<unknown>((value, key) => (value && typeof value === 'object' ? (value as Record<string, unknown>)[key] : undefined), from);

/** Site's value at a path is as saved: a Site fix, worked out from the saved Site, may be offered. */
export const siteSaved = (state: State, path: string) => JSON.stringify(at(state.edits.site, path)) === JSON.stringify(at(state.server?.site, path));

/** One line under a control: guidance, an issue or an error. */
export function Guide(props: {
  id?: string;
  tone?: 'improve' | 'fix' | 'error';
  role?: 'alert';
  children: ReactNode;
  count?: ReactNode;
}) {
  return (
    <div
      className="seo-guide"
      data-tone={props.tone}
      id={props.id}
      role={props.role}
    >
      {props.tone === 'error' || props.tone === 'fix' ? (
        <CrossCircledIcon aria-hidden />
      ) : props.tone === 'improve' ? (
        <ExclamationTriangleIcon aria-hidden />
      ) : null}
      <span className="seo-guide-text" id={props.id ? `${props.id}-text` : undefined}>{props.children}</span>
      {props.count !== undefined && (
        <span className="seo-guide-count" id={props.id ? `${props.id}-count` : undefined}>{props.count}</span>
      )}
    </div>
  );
}

/** A fix that edits Site: what goes with it first, then its value. Saved with the rest of Site. */
export function applySiteFix(dispatch: (action: Action) => void, site: { path: string; value: unknown; also?: { path: string; value: unknown } }) {
  if (site.also) {
    dispatch({ type: 'edit', scope: 'site', path: site.also.path, value: site.also.value });
  }
  dispatch({ type: 'edit', scope: 'site', path: site.path, value: site.value });
}

/** The one-click fix of an issue, or its suggestion, as a button beside its sentence. */
export function IssueFix(props: {
  issue: Issue;
  /** The field, lower case: "Suggest a description". */
  label: string;
  onSuggest?(): void;
  /** The field's control, which takes the focus after a Site fix. */
  fieldId?: string;
  /** The issue's sentence, which describes the button. */
  describedBy?: string;
}) {
  const { state, dispatch, locked } = useApp();
  const { fix } = props.issue;
  if (fix && 'site' in fix && !locked.site) {
    return (
      <Btn
        variant="ghost"
        size={24}
        aria-describedby={props.describedBy}
        // As a note's action: the control keeps the focus until the click.
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          applySiteFix(dispatch, fix.site);
          // The button goes with its issue: focus goes to the value it set.
          const id = props.fieldId;
          if (id) requestAnimationFrame(() => document.getElementById(id)?.focus());
        }}
      >
        {fix.label}
      </Btn>
    );
  }
  if (!fix || locked.target) {
    return null;
  }
  if ('apply' in fix) {
    return (
      <Btn
        variant="ghost"
        size={24}
        aria-describedby={props.describedBy}
        onClick={() =>
          dispatch({
            type: 'apply',
            scope: 'target',
            values: fix.apply(state.edits.target),
            undo: fix.undo?.(state.edits.target) ?? fixedText(fix.label),
          })
        }
      >
        {fix.label}
      </Btn>
    );
  }
  return props.onSuggest ? (
    <Btn
      variant="ghost"
      size={24}
      // Named for its issue too: the field's own sparkle is "Suggest a …".
      aria-label={`Suggest a ${props.label}: ${props.issue.message}`}
      aria-description={AI_SENDS}
      onClick={props.onSuggest}
    >
      <SparkleIcon width="12" height="12" />
      Suggest
    </Btn>
  ) : null;
}

/**
 * Label row (label, aside), the control, then at most one line of guidance.
 * At rest a healthy field shows its label and its value, nothing else.
 */
export function Field(
  props: FieldOptions & {
    /** aria-required on the control; no visible mark. */
    required?: boolean;
    /** A required value is missing: "Needed for Product". */
    missing?: ReactNode;
    /** The label is for assistive technology only. */
    labelHidden?: boolean;
    /** The label names a group of controls, not one control. */
    group?: boolean;
    /** Label and control share one row. */
    inline?: boolean;
    /** An ⓘ beside the label. */
    info?: ReactNode;
    /** Right after the label: the link button of a value that can be linked. */
    link?: ReactNode;
    meter?: Meter;
    /** A composition with a field: its length is this item's ("event"); others vary. */
    varies?: string;
    /** Said on focus when nothing else is: "Type { to add a field". */
    hint?: string;
    /** The count is not of the refused value (a composer's): none beside an error. */
    quietCount?: boolean;
    /** What a linked value gives, shown on focus when no preview shows it. */
    resolved?: string;
    /** The field has no preview of its own (Schema, Site). */
    noStage?: boolean;
    /** A line that stays: the title pattern's example. */
    note?: ReactNode;
    /**
     * The note's action, after its sentence: "Use it". Named by its words and
     * described by the sentence, as the control is; once used, the control
     * takes the focus (the button goes with the note).
     */
    use?: { label: string; onUse(): void };
    /** Why a linked value gives nothing for the item, or why the field cannot be changed: before any issue, which it explains. */
    explain?: ReactNode;
    /** Opens this field's suggestions, for an issue whose fix is a suggestion. */
    onSuggest?(): void;
    /** Under the guidance line: the suggestions tray. */
    after?: ReactNode;
    /** The control holds text it has not handed over: issues about the saved value wait. */
    holding?: boolean;
    /** The control shows the field's error itself, beside what it is about. */
    errorInside?: boolean;
    children(field: FieldParts & { describedBy?: string }): ReactNode;
  },
) {
  const field = useField(props);
  const { stageVisible, state, issues } = useApp();
  const found = useIssue(props.scope, props.path, props.holding);
  // What the Schema stage already says about the page is said here again
  // only once the field is in use: one line at rest, not two.
  const issue =
    (found && !field.focused && found === stageMatch(issues)) ||
    (props.quiet && found && /^schema-(incomplete|not-on-page):/.test(found.id))
      ? undefined
      : found;
  const { meter } = props;
  const guideId = `${field.id}-guide`;

  // Length is guidance, as Checks files it: shown while editing, never as a
  // warning at rest. The count stays on the line whatever the line says.
  const long = meter?.state === 'long';
  // A bare number on screen; read as its own phrase, "247 characters".
  const characters = meter?.chars === 1 ? ' character' : ' characters';
  const count =
    field.focused && meter && meter.state !== 'empty' ? (
      <span data-long={long || undefined}>
        <span className="seo-visually-hidden">. </span>
        {meter.chars}
        {meter.state === 'unmeasured' ? characters : <span className="seo-visually-hidden">{characters}</span>}
      </span>
    ) : undefined;
  let guide: ReactNode = null;
  // What the control is described by: the line, or a note's sentence alone.
  let describes = guideId;
  if (field.message && !props.errorInside) {
    guide = (
      <Guide id={guideId} tone="error" role="alert" count={props.quietCount ? undefined : count}>
        {field.message}
      </Guide>
    );
  } else if (props.explain) {
    guide = <Guide id={guideId}>{props.explain}</Guide>;
  } else if (issue) {
    // The control and the fix are described by the sentence, never by the
    // fix's words; the count stays in the control's.
    describes = count ? `${guideId}-note ${guideId}-count` : `${guideId}-note`;
    guide = (
      <Guide
        id={guideId}
        tone={issue.severity === 'fix' ? 'fix' : 'improve'}
        count={count}
      >
        {/* Under its field, a fix named as the issue says what it is about;
            a home page's vague title, what is vague in it (Checks' sentence);
            Profiles, which addresses differ. */}
        <span id={`${guideId}-note`}>
          {(issue.fix?.label === issue.message || issue.id === 'home-name' || issue.id === 'profiles-differ') && issue.detail ? issue.detail : issue.message}
        </span>
        <IssueFix
          issue={issue}
          label={props.label.toLowerCase()}
          onSuggest={props.onSuggest}
          fieldId={field.id}
          describedBy={`${guideId}-note`}
        />
      </Guide>
    );
  } else if (props.missing) {
    guide = (
      <Guide id={guideId} tone="improve">
        {props.missing}
      </Guide>
    );
  } else if (field.focused && long) {
    guide = (
      <Guide id={guideId} count={count}>
        May be cut off after “…{meter.after}”{props.varies && ` for this ${props.varies}; others vary`}
      </Guide>
    );
  } else if (
    field.focused &&
    props.resolved !== undefined &&
    // Without a node to preview, no value has a result.
    state.server?.preview &&
    (props.noStage || !stageVisible)
  ) {
    guide = (
      <Guide id={guideId} count={count}>
        →{' '}
        <span
          className="seo-guide-resolved"
          title={props.resolved}
          dir="auto"
        >
          {props.resolved}
        </span>
      </Guide>
    );
  } else if (props.note && props.use) {
    const { label: words, onUse } = props.use;
    describes = `${guideId}-note`;
    guide = (
      <Guide id={guideId}>
        <span id={`${guideId}-note`}>{props.note}</span>{' '}
        <Btn
          variant="ghost"
          size={24}
          aria-describedby={`${guideId}-note`}
          // The control keeps the focus until the click: a commit on its blur
          // brings in the save bar, which would move the button between the
          // press and the click. A control that commits on blur (Profiles)
          // commits in its `onUse`.
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            onUse();
            requestAnimationFrame(() => document.getElementById(field.id)?.focus());
          }}
        >
          {words}
        </Btn>
      </Guide>
    );
  } else if (props.note) {
    guide = <Guide id={guideId}>{props.note}</Guide>;
  } else if (field.focused && meter) {
    guide =
      meter.state === 'empty' ? (
        props.path === 'description' && (
          <Guide id={guideId}>
            {emptyDescription('field', state.server?.headless === true)}
          </Guide>
        )
      ) : (
        <Guide id={guideId} count={count}>
          {meter.state === 'fits' && 'Fits in results'}
          {props.varies && `${meter.state === 'fits' ? ' ' : ''}for this ${props.varies}; others vary`}
        </Guide>
      );
  } else if (field.focused && props.hint) {
    guide = <Guide id={guideId}>{props.hint}</Guide>;
  }

  // Kept while the line closes, so it folds away instead of vanishing.
  const lastGuide = useRef<ReactNode>(null);
  if (guide) {
    lastGuide.current = guide;
  }
  const describedBy =
    [field.aside && field.asideId, guide && describes]
      .filter(Boolean)
      .join(' ') || undefined;
  const words = props.shortLabel ? (
    <>
      <span aria-hidden>{props.shortLabel}</span>
      <span className="seo-visually-hidden">{props.label}</span>
    </>
  ) : (
    props.label
  );
  const label = props.group ? (
    <span id={field.labelId} tabIndex={-1} className="seo-label">
      {words}
    </span>
  ) : (
    <label
      htmlFor={field.id}
      id={field.labelId}
      tabIndex={-1}
      className="seo-label"
    >
      {words}
    </label>
  );
  const row = (
    <div
      className={props.labelHidden ? 'seo-visually-hidden' : 'seo-label-row'}
    >
      {props.info || props.link ? (
        <span className="seo-label">
          {label}
          {props.info}
          {props.link}
        </span>
      ) : (
        label
      )}
    </div>
  );
  // After the control: Tab reaches the input before its Reset.
  const aside = (
    <div
      className="seo-aside"
      data-pinned={field.pinned || undefined}
    >
      {field.aside}
    </div>
  );
  const control = props.children({ ...field, describedBy });
  return (
    <div
      className={props.inline ? 'seo-field seo-inline' : 'seo-field'}
      ref={field.ref}
      data-path={props.path}
      data-disabled={field.disabled || undefined}
      role={props.group ? 'group' : undefined}
      aria-labelledby={props.group ? field.labelId : undefined}
      onFocus={field.onFocus}
      onBlur={field.onBlur}
    >
      {row}
      <div className="seo-control">{control}</div>
      {!props.labelHidden && aside}
      {/* No room is kept at rest: the line opens when there is one. */}
      <div className="seo-guide-slot" data-open={guide ? '' : undefined}>
        <div>{guide ?? lastGuide.current}</div>
      </div>
      {props.after}
    </div>
  );
}

/**
 * A date input's props. Not a controlled input: a date being retyped (one
 * part cleared) reads as empty, and writing that back would clear every
 * part, and its time with it. The stored date stays until the date is whole
 * again, with a year of four digits, or all of it is cleared; a change from
 * elsewhere (Reset) is shown once focus is away.
 */
export function useDayInput(date: string, commit: (date: string) => void) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const input = ref.current;
    if (input && input.value !== date && document.activeElement !== input) input.value = date;
  }, [date]);
  return {
    ref,
    type: 'date',
    defaultValue: date,
    onChange: (event: ChangeEvent<HTMLInputElement>) => {
      if (event.target.value === '' && event.target.validity.badInput) return;
      // A year being typed passes through 0002, 0020 and 0202: not a date.
      if (event.target.value.startsWith('0')) return;
      commit(event.target.value);
    },
    // Left half typed, or changed from elsewhere while focused: the stored date.
    onBlur: (event: FocusEvent<HTMLInputElement>) => {
      if (event.target.value !== date) event.target.value = date;
    },
  };
}

/**
 * For values whose half-typed states are invalid by nature: the text is the
 * field's own while it has focus and is handed over once, on blur or Enter
 * (Ctrl/Cmd+Enter in a multi-line field).
 */
export function useHeld(
  value: string,
  commit: (text: string) => void,
  multiline = false,
) {
  const [held, setHeld] = useState<string | null>(null);
  const done = () => {
    if (held !== null && held !== value) {
      commit(held);
    }
    setHeld(null);
  };
  return {
    value: held ?? value,
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setHeld(event.target.value),
    onBlur: done,
    onKeyDown: (event: KeyboardEvent) => {
      if (
        event.key === 'Enter' &&
        (!multiline || event.ctrlKey || event.metaKey)
      ) {
        done();
      }
    },
  };
}
