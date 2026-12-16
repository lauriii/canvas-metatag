import {
  ExclamationTriangleIcon,
  LockClosedIcon,
} from '@radix-ui/react-icons';
import { Tabs } from '@radix-ui/themes';
import {
  type Dispatch,
  type KeyboardEvent,
  type ReactNode,
  type SetStateAction,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import { flushSync } from 'react-dom';

import { type Api, ApiError, createApi } from './api';
import { checks } from './checks';
import { CHECKS_NOTE, ChecksSheet } from './components/ChecksSheet';
import { Header, Sheet } from './components/Header';
import { type ImageRequest, ImageSheet, PICKED } from './components/MediaPicker';
import { OutputSheet, originNote } from './components/Output';
import { SearchSkeleton } from './components/Previews';
import { GroupSheet, HoursSheet, KindSheet, SchemaTab } from './components/SchemaTab';
import { draftKey, readDraft } from './drafts';
import { SearchTab } from './components/SearchTab';
import { SiteView } from './components/SiteTab';
import { ColourSheet } from './components/Sharing';
import { SocialTab } from './components/SocialTab';
import { Btn, InfoTip, Notice, reveal } from './components/ui';
import { OtherTagsSheet } from './components/OtherTags';
import { HomePageSheet } from './components/HomePage';
import { type Host, type HostContext, createHost } from './host';
import { setDateLocale } from './readback';
import { refusedRows } from './tags';
import { draftRegistry } from './values';
import {
  type DraftIO,
  type Footer,
  type FooterAction,
  MESSAGES,
  type Strip,
  type View,
  applyChanges,
  canon,
  catchingUp,
  draftPayload,
  footer,
  foreignForm,
  freshStore,
  holdsStore,
  inSentence,
  initialState,
  nowEditing,
  openPending,
  pendingFor,
  pendingKey,
  tidySite,
  prune,
  readPending,
  reducer,
  robotsUnsent,
  saveDraft,
  sheetOf,
  sitePaths,
  workingPaths,
  strips,
  tabOf,
  unsent,
  view,
} from './model';
import type {
  Action,
  CustomNode,
  Issue,
  Jump,
  Measurer,
  Pending,
  Scope,
  State,
  StatePayload,
  Texts,
} from './types';

/** A full-frame tool over the view. */
export type SheetState =
  | { kind: 'checks' }
  /** `focus`: the name of the button to focus, coming back from a sheet it opened. */
  | { kind: 'output'; section?: 'schema'; focus?: string }
  /** Your own JSON-LD, or details added to one of the module's items. */
  /**
   * `start`: at "What is it?" (from the kinds sheet); `from`: the name of
   * the Output button that opened it, where Back returns.
   */
  | { kind: 'custom'; node?: CustomNode; start?: 'search'; from?: string; at?: { item: number; path: string }; entry?: string }
  /** `focus: 'else'`: back from the type search it opened, on "Something else on this page". */
  | { kind: 'kinds'; focus?: 'else' }
  | { kind: 'image'; request: ImageRequest }
  /** A group of details: the venue, the pay. `link`: the focused part's link menu opens too. */
  | { kind: 'group'; type: string; group: string; focus?: string; link?: boolean }
  /** `scope: 'site'`: the publisher's hours (identity.opening_hours). */
  | { kind: 'hours'; path: string; label: string; scope?: 'site' }
  | { kind: 'colour' }
  /** Other tags of a scope: the page's or type's, or the site's. */
  | { kind: 'tags'; scope: Scope }
  /** What the site's home page is (Site). */
  | { kind: 'home' };

// What components get. One context, read with useApp().

export interface AppContext {
  state: State;
  /** Every change goes through here; `{ type: 'edit', scope, path, value }` is typing. */
  dispatch(action: Action): void;
  host: Host;
  api: Api;
  /** The target scope's derived values. Null until the first state. */
  view: View | null;
  /** The Checks rules for the target; empty at Site scope. */
  issues: Issue[];
  /** For meter() and previewText(); null when text cannot be measured. */
  measurer: Measurer;
  /** A scope whose controls are disabled: values stay readable. */
  locked: Record<Scope, boolean>;
  /** The last jump: fields compare `field` and `seq` to take focus. */
  jump: (Jump & { seq: number; suggest: boolean; link?: boolean }) | null;
  /**
   * Closes any sheet, switches scope and tab, then names the field.
   * `suggest`: open its suggestions; `link`: open its link menu.
   */
  goTo(jump: Jump, how?: { suggest?: boolean; link?: boolean }): void;
  /** The texts a suggestion is trying out: the previews show them. */
  trial: (Texts & { index?: number }) | null;
  setTrial(trial: (Texts & { index?: number }) | null): void;
  /** Canvas's own Description is the field's while it has focus: previews follow `text`. */
  holdDescription(text: string): void;
  /** Hands the Description to Canvas, once. False when the editor did not take it. */
  commitDescription(text: string): boolean;
  /** The sheet over the view, if any. */
  sheet: SheetState | null;
  /** Opens a sheet; closing it returns focus to what had it. */
  openSheet(sheet: SheetState): void;
  /** `restore`: focus goes back to the opener. */
  closeSheet(restore?: boolean): void;
  /** The path of the field that has focus: its part of the preview lights up. */
  focusField: string | null;
  setFocusField: Dispatch<SetStateAction<string | null>>;
  /** The preview of the shown view is in sight. */
  stageVisible: boolean;
  setStageVisible(visible: boolean): void;
}

const Context = createContext<AppContext | null>(null);

export function useApp(): AppContext {
  const app = useContext(Context);
  if (!app) {
    throw new Error('useApp() needs <App>.');
  }
  return app;
}

const TARGET_TABS = ['search', 'social', 'schema'];

// Outside React.

const storage = {
  get(key: string): Pending | null {
    try {
      return readPending(sessionStorage.getItem(key));
    } catch {
      return null;
    }
  },
  set(key: string, entry: Pending | null) {
    try {
      if (entry) {
        sessionStorage.setItem(key, JSON.stringify(entry));
      } else {
        sessionStorage.removeItem(key);
      }
    } catch {
      // No storage: a change closed mid-save is not brought back.
    }
  },
};

function createMeasurer(): Measurer {
  try {
    const context = document.createElement('canvas').getContext('2d');
    if (!context) {
      return null;
    }
    const cache = new Map<string, number>();
    return (text, font) => {
      const key = `${font}\n${text}`;
      let width = cache.get(key);
      if (width === undefined) {
        context.font = font;
        width = context.measureText(text).width;
        if (cache.size > 2000) {
          cache.clear();
        }
        cache.set(key, width);
      }
      return width;
    };
  } catch {
    return null;
  }
}

const keyOf = (ctx: HostContext) =>
  ctx.kind === 'page'
    ? `page:${ctx.id}`
    : ctx.kind === 'template'
      ? `template:${ctx.id}:${ctx.previewId}`
      : `none:${ctx.template}`;

const CHANGES = ['edit', 'reset', 'apply', 'undo', 'discard'];

export default function App() {
  const [host] = useState(() => createHost());
  const [api] = useState(() => createApi(host.basePath()));
  const [measurer] = useState(createMeasurer);
  // Short editor windows: the frame takes the height there is.
  useEffect(() => host.fitFrame(), [host]);
  const [state, rawDispatch] = useReducer(reducer, undefined, () =>
    initialState(host.context()),
  );
  // Dates read as the server's words for the item do, before anything renders.
  setDateLocale(state.server?.date_locale);
  const [sheet, setSheet] = useState<SheetState | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const [jump, setJump] = useState<AppContext['jump']>(null);
  const [trial, setTrial] = useState<AppContext['trial']>(null);
  const [focusField, setFocusField] = useState<string | null>(null);
  const [stageVisible, setStageVisible] = useState(true);

  // The same reducer runs here first, so async code always reads the state
  // its own dispatches produced, and the session-storage mirror is written
  // in the same task as the keystroke.
  const now = useRef(state);
  const dispatch = useCallback(
    (action: Action) => {
      const before = now.current;
      const after = (now.current = reducer(before, action));
      if (CHANGES.includes(action.type) && after.server) {
        for (const scope of ['target', 'site'] as const) {
          const target = after.server.target;
          if (
            after.edits[scope] === before.edits[scope] ||
            (scope === 'target' && !target)
          ) {
            continue;
          }
          const key = pendingKey(
            scope === 'site' ? 'site' : target!.auto_save_key,
          );
          storage.set(
            key,
            pendingFor(
              // An entry that is on offer is not continued.
              after.offer?.scope === scope ? null : storage.get(key),
              host.uid(),
              // Like with like: the working copy is tidied.
              scope === 'site' ? tidySite(after.server, after.server.site) : target!.values,
              after.edits[scope],
            ),
          );
        }
      }
      rawDispatch(action);
    },
    [host],
  );

  // Effects' own bookkeeping.
  const loaded = useRef<string | null>(null);
  const shown = useRef<string | null>(null);
  const first = useRef(true);
  const saving = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout>>();
  const held = useRef<string | null>(null);
  const holding = useRef(false);
  /** A change kept for a draft the editor had not stored in time. */
  const stalled = useRef(false);
  /** The load whose change in session storage waits for a writable target. */
  const unopened = useRef<string | null>(null);

  /** Why the target may not be written, as far as the editor and the server tell. */
  const access = useCallback(
    (ctx: HostContext, payload: StatePayload): State['readonly'] => {
      if (!payload.target || ctx.kind === 'none') {
        return 'no';
      }
      // Canvas keeps no draft for a template without a node to preview.
      if (!payload.preview) {
        return 'empty';
      }
      if (!payload.can.target) {
        return 'access';
      }
      if (host.conflict()) {
        return 'conflict';
      }
      const token = host.editorToken(ctx);
      return token &&
        Object.hasOwn(token.autoSaves, payload.target.auto_save_key) &&
        (ctx.kind !== 'page' || token.langcode === payload.langcode)
        ? 'no'
        : 'store';
    },
    [host],
  );

  /** The rule for a change found in session storage on open. */
  const reopen = useCallback(
    (scope: Scope, payload: StatePayload) => {
      if (scope === 'target' && !payload.target) {
        return;
      }
      const key = pendingKey(
        scope === 'site' ? 'site' : payload.target!.auto_save_key,
      );
      const entry = storage.get(key);
      if (!entry) {
        return;
      }
      const server = scope === 'site' ? payload.site : payload.target!.values;
      const rule = openPending(entry, host.uid(), server);
      const writable =
        scope === 'site' ? payload.can.site : now.current.readonly === 'no';
      if (rule === 'drop') {
        storage.set(key, null);
      } else if (rule === 'restore' && writable) {
        dispatch({
          type: 'apply',
          scope,
          values: applyChanges(server, entry.changes),
          undo: MESSAGES.restored,
        });
      } else if (rule === 'offer' && writable && !now.current.offer) {
        // ponytail: one offer at a time. A second one (target and site both
        // left behind) stays in storage and is looked at on the next open.
        dispatch({ type: 'offer', offer: { scope, pending: entry } });
      }
    },
    [dispatch, host],
  );

  const load = useCallback(
    async (ctx: HostContext) => {
      const key = keyOf(ctx);
      try {
        const payload = await api.getState(
          ctx,
          host.editorToken(ctx)?.langcode,
        );
        if (loaded.current !== key) {
          return;
        }
        // Another preview of the same template: its pending entry is this
        // session's own, and already in the view.
        const refresh = now.current.phase === 'refreshing';
        dispatch({
          type: 'loaded',
          ctx,
          payload,
          readonly: access(ctx, payload),
          flash: first.current
            ? undefined
            : nowEditing(now.current.server?.target, payload.target),
        });
        dispatch({ type: 'live', live: host.inputs() ?? {} });
        dispatch({ type: 'facts', facts: host.readFacts() });
        if (payload.can.target || payload.can.site) {
          // A write sent while the iframe is being removed cannot wait for a token.
          api.prime();
        }
        if (!refresh) {
          reopen('target', payload);
          unopened.current = now.current.readonly === 'no' ? null : key;
        }
        if (first.current) {
          reopen('site', payload);
        }
        first.current = false;
      } catch (error) {
        if (loaded.current === key) {
          dispatch({
            type: 'failed',
            phase:
              error instanceof ApiError && error.code === 'forbidden'
                ? 'forbidden'
                : 'error',
          });
        }
      }
    },
    [access, api, dispatch, host, reopen],
  );

  /** One write for the target being left, without verification. */
  const flush = useCallback(() => {
    clearTimeout(saveTimer.current);
    const { ctx, server, edits, errors, readonly, phase } = now.current;
    if (
      phase !== 'ready' ||
      ctx.kind === 'none' ||
      !server?.target ||
      readonly !== 'no' ||
      !unsent(now.current)
    ) {
      return;
    }
    const token = host.editorToken(ctx);
    if (token) {
      api
        .putDraft(
          ctx,
          draftPayload(
            prune(edits.target),
            server.target.values,
            Object.keys(errors.target),
          ),
          server.langcode,
          token,
          // The iframe may be gone before the answer.
          true,
        )
        // The change is still in session storage.
        .catch(() => {});
    }
  }, [api, host]);

  /** Follows the editor: a new route is a new context, once its owner is set. */
  const follow = useCallback(() => {
    const ctx = host.context();
    const key = keyOf(ctx);
    if (key === loaded.current) {
      return;
    }
    if (key !== shown.current) {
      flush();
      shown.current = key;
      loaded.current = null;
      // Another node in the same template's preview: the same values, so the
      // view and its sheet stay until the new answer.
      const was = now.current;
      const refresh =
        (was.phase === 'ready' || was.phase === 'refreshing') &&
        was.ctx.kind === 'template' &&
        ctx.kind === 'template' &&
        was.ctx.id === ctx.id &&
        !!was.ctx.previewId &&
        !!ctx.previewId;
      if (!refresh) {
        setSheet(null);
      }
      dispatch({ type: 'loading', ctx, refresh });
    }
    // An entity route without an owner yet is loading, never "no page".
    if (!host.loading()) {
      loaded.current = key;
      void load(ctx);
    }
  }, [dispatch, flush, host, load]);

  const save = useCallback(async () => {
    clearTimeout(saveTimer.current);
    const { ctx, server, phase, readonly } = now.current;
    const waiting = now.current.save.target.phase;
    if (
      saving.current ||
      phase !== 'ready' ||
      ctx.kind === 'none' ||
      !server?.target ||
      (waiting !== 'pending' && waiting !== 'error')
    ) {
      return;
    }
    const status = (save: State['save']['target']) =>
      dispatch({ type: 'save', scope: 'target', save });
    if (readonly !== 'no') {
      // While a load's draft is being stored the change waits, and goes out
      // once it is (the timer below runs again). Stored later than that, it
      // still goes out then; meanwhile the footer says it is not stored.
      if (holding.current) {
        return;
      }
      stalled.current = readonly === 'store' && unsent(now.current);
      status(
        stalled.current
          ? { phase: 'error', message: MESSAGES.unstored }
          : { phase: 'idle' },
      );
      return;
    }
    const key = keyOf(ctx);
    const { langcode } = server;
    const current = () =>
      loaded.current === key && now.current.phase === 'ready';
    const io: DraftIO = {
      edits: () => now.current.edits.target,
      server: () => now.current.server?.target?.values ?? {},
      // A type's row whose typed text the server would refuse is held back
      // too, before any round trip (tags.ts refusedRows()).
      refused: () => [...new Set([...Object.keys(now.current.errors.target), ...Object.keys(refusedRows(now.current.edits.target.tags, now.current.server?.tag_policy))])],
      whenIdle: host.whenIdle,
      // The editor moving on, or a conflict, ends the write.
      token: () =>
        current() && now.current.readonly === 'no'
          ? host.editorToken(ctx)
          : null,
      put: (values, token) => api.putDraft(ctx, values, langcode, token),
      quiet: host.quiet,
      getState: () => api.getState(ctx, langcode),
      drawn: (resolved) => current() && dispatch({ type: 'drawn', resolved }),
      refuse: (fields, places) =>
        current() && dispatch({ type: 'errors', scope: 'target', fields, places }),
      confirmed(payload, sent) {
        if (!current() || !payload.target) {
          return;
        }
        dispatch({ type: 'confirmed', payload, sent });
        host.refreshPending();
        const { edits, errors } = now.current;
        storage.set(
          pendingKey(payload.target.auto_save_key),
          pendingFor(
            null,
            host.uid(),
            payload.target.values,
            edits.target,
            // Nothing newer: only refused text exists nowhere else.
            canon(edits.target) === sent
              ? Object.keys(errors.target)
              : undefined,
          ),
        );
      },
    };
    saving.current = true;
    status({ phase: 'saving' });
    const started = now.current.edits.target;
    const result = await saveDraft(io);
    saving.current = false;
    if (!current()) {
      // The editor moved on meanwhile; a change made there may be waiting.
      void save();
      return;
    }
    if (
      result !== 'done' &&
      result !== 'readonly' &&
      (typeof result === 'string' || result.code !== 'conflict') &&
      now.current.edits.target !== started &&
      unsent(now.current)
    ) {
      // An edit made during the call started no timer of its own: send it.
      status({ phase: 'pending' });
    } else if (result === 'done') {
      status({ phase: 'saved' });
    } else if (result === 'unchanged') {
      status({ phase: 'idle' });
    } else if (result === 'readonly') {
      status({ phase: 'idle' });
      if (now.current.readonly === 'no') {
        dispatch({ type: 'readonly', readonly: 'store' });
      }
    } else if (result === 'failed') {
      status({ phase: 'error', message: MESSAGES.unstored });
    } else if (result.code === 'conflict') {
      status({ phase: 'idle' });
      dispatch({ type: 'readonly', readonly: 'conflict' });
    } else if (result.code === 'invalid') {
      // Refused again for the same fields: nothing of this write was
      // stored. The fields carry the sentences; the footer says so.
      status({ phase: 'error', message: MESSAGES.unstored });
    } else {
      status({
        phase: 'error',
        message:
          result.code === 'forbidden' ? MESSAGES.signedOut : MESSAGES.failed,
      });
    }
  }, [api, dispatch, host]);

  // The jump a refused site save makes to its first field (set below, once
  // the app's goTo exists).
  const goToRef = useRef<AppContext['goTo'] | null>(null);
  const saveSite = useCallback(async () => {
    const { server, edits, siteDirty, ctx } = now.current;
    if (
      !server?.can.site ||
      !siteDirty ||
      now.current.save.site.phase === 'saving'
    ) {
      return;
    }
    const status = (save: State['save']['site']) =>
      dispatch({ type: 'save', scope: 'site', save });
    status({ phase: 'saving' });
    try {
      await api.putSite({
        identity: edits.site.identity,
        values: prune(edits.site.values, true),
        currency: edits.site.currency,
      });
      const payload = await api.getState(ctx, server.langcode);
      storage.set(pendingKey('site'), null);
      dispatch({ type: 'siteSaved', payload, sent: canon(edits.site) });
    } catch (error) {
      if (error instanceof ApiError && error.code === 'invalid') {
        // Other tags numbered as sent, as the working copy numbers them.
        const fields = sitePaths(workingPaths(error.fields, edits.site.values.tags));
        dispatch({
          type: 'errors',
          scope: 'site',
          fields,
          places: sitePaths(error.places),
        });
        status({ phase: 'idle' });
        // Focus goes to what needs attention, as Show takes it there: never
        // left on whatever control was there before.
        const first = Object.keys(fields)[0];
        if (first) {
          requestAnimationFrame(() => goToRef.current?.({ scope: 'site', tab: tabOf('site', first), field: first }));
        }
      } else {
        status({
          phase: 'error',
          message:
            error instanceof ApiError && error.code === 'forbidden'
              ? MESSAGES.signedOut
              : MESSAGES.failed,
        });
      }
    }
  }, [api, dispatch]);

  // A site currency that changes structured data elsewhere says where,
  // before it is saved.
  const currency = state.edits.site.currency;
  const savedCurrency = state.server?.site.currency;
  useEffect(() => {
    const { edits, server } = now.current;
    if (!server?.can.site || currency === savedCurrency) {
      if (now.current.effect) {
        dispatch({ type: 'effect', effect: null });
      }
      return;
    }
    let gone = false;
    const timer = setTimeout(() => {
      api.siteEffect({ ...edits.site, values: prune(edits.site.values, true) }).then(
        (result) => !gone && dispatch({ type: 'effect', effect: result.effect }),
        // The save says what it can: without the effect, as before.
        () => !gone && dispatch({ type: 'effect', effect: null }),
      );
    }, 300);
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [api, currency, dispatch, savedCurrency]);

  // The editor's signals.
  useEffect(() => {
    let refetchTimer: ReturnType<typeof setTimeout>;
    let factsTimer: ReturnType<typeof setTimeout>;
    const refetch = () => {
      clearTimeout(refetchTimer);
      refetchTimer = setTimeout(async () => {
        const { ctx, phase } = now.current;
        const key = loaded.current;
        if (phase !== 'ready' || key !== keyOf(ctx)) {
          return;
        }
        // Not while a write is in progress: its own read-back is newer.
        if (saving.current) {
          refetch();
          return;
        }
        try {
          const payload = await api.getState(
            ctx,
            host.editorToken(ctx)?.langcode ?? now.current.server?.langcode,
          );
          if (loaded.current === key && !saving.current) {
            dispatch({
              type: 'refreshed',
              payload,
              readonly: access(ctx, payload),
            });
          }
        } catch {
          // The next round trip tries again.
        }
      }, 300);
    };
    const stopStore = host.subscribe((change) => {
      if (change.context) {
        follow();
      }
      if (change.inputs) {
        dispatch({
          type: 'live',
          live: {
            ...host.inputs(),
            // While the Description has focus its text is the field's own.
            ...(held.current === null ? {} : { description: held.current }),
          },
        });
      }
      // Which page is the home page shows in the state (front-page).
      if (change.roundTrip || change.homepage) {
        refetch();
      }
      if (change.conflict && host.conflict()) {
        dispatch({ type: 'readonly', readonly: 'conflict' });
      }
    });
    const stopPreview = host.onPreviewChange(() => {
      clearTimeout(factsTimer);
      factsTimer = setTimeout(
        () => dispatch({ type: 'facts', facts: host.readFacts() }),
        500,
      );
    });
    follow();
    return () => {
      stopStore();
      stopPreview();
      clearTimeout(refetchTimer);
      clearTimeout(factsTimer);
    };
  }, [access, api, dispatch, follow, host]);

  // The editor and the server name different languages: known at load, and
  // not a draft on its way.
  const mismatch =
    state.ctx.kind === 'page' &&
    !!state.server &&
    (host.editorToken(state.ctx)?.langcode ?? state.server.langcode) !==
      state.server.langcode;
  // Until the editor has stored the draft of what it just loaded (another
  // page, or another node in a template's preview), it reports no draft: the
  // 'store' state. That is not shown for up to 2 s, so a preview switch
  // neither warns, locks the fields, moves the view nor speaks; a change
  // typed meanwhile waits for it. One reached later, on a save, shows at once.
  const [fresh, setFresh] = useState(true);
  useLayoutEffect(
    () => setFresh((was) => freshStore(was, state.phase, state.readonly)),
    [state.phase, state.readonly],
  );
  const arriving = holdsStore(state.phase, state.readonly, fresh, mismatch);
  // The load whose store took too long; each load has its own context.
  const [late, setLate] = useState<HostContext | null>(null);
  useEffect(() => {
    if (!arriving) {
      return;
    }
    const ctx = state.ctx;
    const timer = setTimeout(() => setLate(ctx), 2000);
    return () => clearTimeout(timer);
  }, [arriving, state.ctx]);
  const hold = arriving && late !== state.ctx;
  useLayoutEffect(() => {
    holding.current = hold;
  }, [hold]);
  // A change left in session storage is looked at only while the target can
  // be written: a load that came while the editor was storing its draft looks
  // again once it has, unless something was typed meanwhile.
  useEffect(() => {
    const { ctx, phase, readonly, server } = now.current;
    if (
      unopened.current !== keyOf(ctx) ||
      phase !== 'ready' ||
      readonly !== 'no' ||
      !server
    ) {
      return;
    }
    unopened.current = null;
    if (!unsent(now.current)) {
      reopen('target', server);
    }
  }, [reopen, state.phase, state.readonly]);
  // An edit starts the timer. A difference alone never does.
  useEffect(() => {
    if (state.save.target.phase !== 'pending') {
      return;
    }
    saveTimer.current = setTimeout(save, 400);
    return () => clearTimeout(saveTimer.current);
  }, [
    save,
    state.edits.target,
    state.save.target.phase,
    state.phase,
    state.readonly,
    hold,
  ]);
  // A change kept for a draft the editor stored late goes out once it is.
  useEffect(() => {
    if (state.readonly !== 'no' || !stalled.current) {
      return;
    }
    stalled.current = false;
    if (unsent(now.current)) {
      dispatch({ type: 'save', scope: 'target', save: { phase: 'pending' } });
    }
  }, [dispatch, state.readonly]);

  // Losing focus, or the iframe, sends a waiting change at once.
  useEffect(() => {
    const leave = () => void save();
    const hide = () => {
      const { ctx } = now.current;
      if (held.current !== null && ctx.kind === 'page') {
        host.setDescription(ctx.id, held.current);
        held.current = null;
      }
      // A write in progress makes save() wait; the frame cannot. What was
      // typed meanwhile goes out once, as it is.
      if (saving.current) {
        flush();
      } else {
        void save();
      }
    };
    window.addEventListener('blur', leave);
    window.addEventListener('pagehide', hide);
    return () => {
      window.removeEventListener('blur', leave);
      window.removeEventListener('pagehide', hide);
    };
  }, [flush, host, save]);

  // The only timed text is informational.
  const { flash } = state;
  const saved = (['target', 'site'] as const).filter(
    (scope) => state.save[scope].phase === 'saved',
  );
  const savedKey = saved.join();
  useEffect(() => {
    if (!savedKey) {
      return;
    }
    const timer = setTimeout(() => {
      for (const scope of savedKey.split(',') as Scope[]) {
        if (now.current.save[scope].phase === 'saved') {
          dispatch({ type: 'save', scope, save: { phase: 'idle' } });
        }
      }
    }, 2000);
    return () => clearTimeout(timer);
  }, [dispatch, savedKey]);
  useEffect(() => {
    if (!flash) {
      return;
    }
    const timer = setTimeout(
      () => dispatch({ type: 'flash', flash: null }),
      4000,
    );
    return () => clearTimeout(timer);
  }, [dispatch, flash]);

  // Derived, never stored.
  const shownView = useMemo(
    () => view(state, PICKED),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state.server, state.edits.target, state.live, state.sent],
  );
  // The registry as the draft reads it: an address linked through a
  // reference follows no Address field of the type's own (draftRegistry()).
  const registry = useMemo(
    () => state.server && shownView && draftRegistry(state.server.registry, shownView.effective.schema?.type, shownView.effective.schema?.props ?? {}, shownView.lookup),
    [state.server, shownView],
  );
  // While another preview of the same template loads, the view is the one
  // it was.
  const seen = useMemo<State>(() => {
    const server = state.server && registry && registry !== state.server.registry ? { ...state.server, registry } : state.server;
    return hold || state.phase === 'refreshing' || server !== state.server
      ? {
          ...state,
          server,
          phase: state.phase === 'refreshing' ? 'ready' : state.phase,
          readonly: hold ? 'no' : state.readonly,
        }
      : state;
  }, [hold, state, registry]);
  const robotsSettled = !robotsUnsent(state);
  const issues = useMemo(() => {
    const server = state.server;
    // Nothing to judge without a node to preview.
    if (!server?.target || !server.preview || !shownView) {
      return [];
    }
    return checks({
      effective: shownView.effective,
      sources: shownView.source,
      texts: shownView.texts,
      lookup: shownView.lookup,
      separator: server.separator,
      resolved: server.resolved,
      site: server.site,
      registry: registry ?? server.registry,
      rules: server.search_features,
      home: `${server.origin.url}/`,
      url: server.preview.url,
      moduleIds: Object.keys(server.module_ids),
      ui: server.ui,
      facts: state.facts,
      scope: server.target.scope,
      headless: server.headless,
      can: server.can,
      langcode: server.langcode,
      ai: server.capabilities.ai?.available === true,
      foreign: server.target.scope === 'page' && foreignForm(state.live.langcode, server),
      published: server.target.published,
      typeLabel: server.target.label,
      languages: Object.keys(server.languages).length,
      defaultLanguage:
        server.languages[server.target.default_langcode ?? ''] ??
        'default-language',
      measurer,
      robotsSettled,
      share: server.share,
      publisher: server.publisher,
      metatagImage: server.metatag_image ?? null,
      source: server.target.source ? { language: server.languages[server.target.source.langcode] ?? server.target.source.langcode, count: server.target.source.count } : null,
      refused: server.target.refused?.message ?? null,
      // Read again when a sheet closes: it may have left a draft.
      unsaved: readDraft(draftKey(server.target.auto_save_key, server.langcode, 'schema.custom')) !== null,
      front: server.target.front ?? null,
      governsFront: server.target.governs_front ?? null,
      homeInfo: server.home,
      origin: server.origin,
      alias: state.ctx.kind === 'page' ? state.live.alias : undefined,
      languageNames: server.languages,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [measurer, robotsSettled, shownView, state.facts, state.server, registry, state.live.alias, state.live.langcode, sheet]);

  const app = useMemo<AppContext>(
    () => ({
      state: seen,
      dispatch,
      host,
      api,
      view: shownView,
      issues,
      measurer,
      locked: {
        target: seen.readonly !== 'no',
        site: !seen.server?.can.site,
      },
      jump,
      goTo(to, how = {}) {
        setSheet(null);
        dispatch({ type: 'scope', scope: to.scope });
        if (to.tab === 'checks') {
          setSheet({ kind: 'checks' });
          return;
        }
        dispatch({ type: 'tab', tab: to.tab });
        if (to.field === 'schema.custom') {
          setSheet({ kind: 'custom', at: to.at });
          return;
        }
        if (to.field.startsWith('schema.extend.')) {
          setSheet({ kind: 'custom', node: to.field.slice('schema.extend.'.length) as CustomNode, at: to.at });
          return;
        }
        // A part of a group shown as a box: its sheet, on that part. Back
        // returns to the group's box (GroupSheet).
        const server = now.current.server;
        const typeId = shownView?.effective.schema?.type;
        const part = to.scope === 'target' && to.field.startsWith('schema.props.') && server?.target && typeId && server.registry[typeId]
          ? sheetOf(server.registry, typeId, to.field.slice('schema.props.'.length), server.target.scope)
          : null;
        if (part && typeId) {
          // Back returns to where the jump came from, else to the group's
          // box (GroupSheet).
          // "Link another field": that part's link menu, there.
          setSheet({ kind: 'group', type: typeId, group: part.group, focus: part.focus, ...(how.link && { link: true }) });
          return;
        }
        setJump((last) => ({
          ...to,
          suggest: how.suggest ?? false,
          link: how.link ?? false,
          seq: (last?.seq ?? 0) + 1,
        }));
      },
      trial,
      setTrial,
      holdDescription(text) {
        held.current = text;
        dispatch({
          type: 'live',
          live: { ...now.current.live, description: text },
        });
      },
      commitDescription(text) {
        held.current = null;
        const { ctx, readonly } = now.current;
        // Canvas's own field takes it while a new page's draft is on its way.
        // Never into another translation's Page data.
        const taken =
          ctx.kind === 'page' &&
          (readonly === 'no' || (readonly === 'store' && holding.current)) &&
          !foreignForm(host.inputs()?.langcode, now.current.server) &&
          (text === (host.inputs()?.description ?? '') ||
            host.setDescription(ctx.id, text));
        dispatch({
          type: 'live',
          live: taken
            ? { ...now.current.live, description: text }
            : (host.inputs() ?? {}),
        });
        return taken;
      },
      sheet,
      openSheet(next) {
        // From a sheet, the way back is to what opened the first one: the
        // sheet and its button are gone once the next one is open.
        const active = document.activeElement as HTMLElement | null;
        // Focus lost to the document is no opener.
        const lost = !active || active === document.body;
        if ((!lost && !active.closest('.seo-sheet')) || !opener.current?.isConnected) {
          opener.current = active;
        }
        setSheet(next);
      },
      closeSheet(restore = true) {
        // Committed now, so the view is no longer inert and focus never
        // rests on the document between frames.
        flushSync(() => setSheet(null));
        if (restore) {
          // Back to what opened it, else to the scope.
          (opener.current?.isConnected
            ? opener.current
            : document.querySelector<HTMLElement>('.seo-scope')
          )?.focus();
        }
      },
      focusField,
      setFocusField,
      stageVisible,
      setStageVisible,
    }),
    [
      api,
      dispatch,
      focusField,
      host,
      issues,
      jump,
      measurer,
      sheet,
      seen,
      shownView,
      stageVisible,
      trial,
    ],
  );
  goToRef.current = app.goTo;

  const act: Act = (action) => {
    const { scope, errors, offer, edits, server } = now.current;
    if (action === 'undo') {
      dispatch({ type: 'undo' });
    } else if (action === 'goto') {
      const field = Object.keys(errors[scope])[0];
      if (field) {
        app.goTo({ scope, tab: tabOf(scope, field), field });
      }
    } else if (action === 'retry') {
      void (scope === 'site' ? saveSite() : save());
    } else if (action === 'discard') {
      dispatch({ type: 'discard' });
    } else if (action === 'save' || action === 'hide') {
      void saveSite();
    } else if (action === 'reload') {
      host.reloadEditor();
    } else if (action === 'show') {
      // Equal to what the page inherits again, so nothing is stored.
      dispatch({
        type: 'edit',
        scope: 'target',
        path: 'robots.noindex',
        value: false,
      });
    } else if (offer) {
      // "Discard" forgets the offered change. "Use it" applies its paths on
      // top of today's values, as an ordinary edit with an entry of its own.
      storage.set(
        pendingKey(
          offer.scope === 'site'
            ? 'site'
            : (server?.target?.auto_save_key ?? ''),
        ),
        null,
      );
      dispatch({ type: 'offer', offer: null });
      if (action === 'use') {
        dispatch({
          type: 'apply',
          scope: offer.scope,
          values: applyChanges(edits[offer.scope], offer.pending.changes),
        });
      }
    }
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const { scope, siteDirty } = now.current;
    // Ctrl/Cmd+Z outside a text box: the bar's Undo.
    const typing = event.target instanceof HTMLElement && (event.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName));
    if (event.key.toLowerCase() === 'z' && (event.ctrlKey || event.metaKey) && !event.shiftKey && !typing && now.current.undo && !event.defaultPrevented) {
      event.preventDefault();
      dispatch({ type: 'undo' });
      return;
    }
    if (
      event.key === 'Enter' &&
      (event.ctrlKey || event.metaKey) &&
      scope === 'site' &&
      siteDirty &&
      // Hiding the whole site takes the named button.
      !footer(now.current).actions.includes('hide')
    ) {
      void saveSite();
    }
  };

  return (
    <Context.Provider value={app}>
      <main className="seo-app" onKeyDown={onKeyDown}>
        <h1 className="seo-visually-hidden">SEO</h1>
        {state.phase === 'loading' && !state.server && (
          <div className="seo-frame seo-loading">
            <header className="seo-header">
              <span className="seo-scope" data-static="">
                {state.ctx.kind === 'page'
                  ? 'This page'
                  : state.ctx.kind === 'none'
                    ? 'Site settings'
                    : 'Template'}
              </span>
            </header>
            <div className="seo-body">
              <Loading
                inputs={state.ctx.kind === 'page' ? host.inputs() : null}
              />
            </div>
          </div>
        )}
        {state.phase === 'forbidden' && (
          <div className="seo-center">
            <LockClosedIcon aria-hidden />
            <h2>SEO is not available</h2>
            <p>You don't have permission to edit SEO settings.</p>
          </div>
        )}
        {state.phase === 'error' && (
          <div className="seo-center">
            <ExclamationTriangleIcon aria-hidden />
            <h2>SEO settings couldn't load</h2>
            <Btn
              onClick={() => {
                shown.current = null;
                loaded.current = null;
                follow();
              }}
            >
              Try again
            </Btn>
          </div>
        )}
        {(state.phase === 'ready' ||
          state.phase === 'refreshing' ||
          state.phase === 'loading') &&
          state.server && (
            // One element in both phases: when the editor moves on, the
            // frame stays, and so do focus and the live region. Only the
            // body waits.
            <Ready
              strips={strips(seen, shownView, mismatch)}
              act={act}
              loading={
                state.phase === 'loading' ? (
                  <Loading
                    origin={state.server.origin.url}
                    inputs={state.ctx.kind === 'page' ? host.inputs() : null}
                  />
                ) : null
              }
            />
          )}
      </main>
    </Context.Provider>
  );
}

// Whole-app states.

function Loading(props: {
  origin?: string;
  inputs: { description?: string } | null;
}) {
  let host = '';
  try {
    // Before the first answer, the address the editor itself is open at.
    host = new URL(props.origin ?? location.href).host;
  } catch {
    // No address: the line stays empty.
  }
  return (
    <div className="seo-loading">
      <SearchSkeleton host={host} description={props.inputs?.description} />
    </div>
  );
}

// The frame: header, one body, the bar when a button is needed, sheets over it.

const BUTTONS: Record<
  Exclude<FooterAction, 'output'> | Strip['actions'][number],
  {
    label: string;
    variant: 'ghost' | 'soft' | 'solid' | 'danger' | 'outline';
    accent?: boolean;
  }
> = {
  undo: { label: 'Undo', variant: 'ghost', accent: true },
  goto: { label: 'Show', variant: 'ghost', accent: true },
  retry: { label: 'Try again', variant: 'ghost', accent: true },
  discard: { label: 'Discard', variant: 'soft' },
  save: { label: 'Save', variant: 'solid' },
  hide: { label: 'Hide site', variant: 'danger' },
  reload: { label: 'Reload editor', variant: 'outline' },
  show: { label: 'Show in search', variant: 'outline' },
  drop: { label: 'Discard', variant: 'outline' },
  use: { label: 'Use it', variant: 'outline' },
};

type Act = (action: keyof typeof BUTTONS) => void;

const BAR: FooterAction[] = ['undo', 'goto', 'retry', 'discard', 'save', 'hide'];

/** The bar shows only when a button is needed, or for a passing message. */
const barOf = (state: State, shown: Footer) =>
  shown.actions.some((action) => BAR.includes(action)) ||
  // A jump is answered by the focused field itself.
  (shown.dot === 'info' && !state.flash?.startsWith('Moved to '));

function Buttons(props: {
  actions: (keyof typeof BUTTONS)[];
  act: Act;
  /** Labels of the bar's own, in place of the usual ones. */
  labels?: Footer['labels'];
  /** Where focus goes when the pressed button is gone. */
  fallback(): HTMLElement | null | undefined;
  /** After Undo: the control that made the change, while it is there. */
  back?(): HTMLElement | null | undefined;
}) {
  return props.actions.map((action) => (
    <Btn
      key={action}
      variant={BUTTONS[action].variant}
      accent={BUTTONS[action].accent}
      aria-keyshortcuts={
        action === 'save' ? 'Control+Enter Meta+Enter' : undefined
      }
      onClick={(event) => {
        const pressed = event.currentTarget;
        const group = pressed.parentElement;
        const after = [...(group?.children ?? [])].indexOf(pressed);
        flushSync(() => props.act(action));
        // After Undo or Try again: the control that made the change.
        const back = action === 'undo' || action === 'retry' ? props.back?.() : null;
        if (back?.isConnected) {
          back.focus();
          return;
        }
        // Most actions remove the button that was pressed. Focus must not
        // fall to the document: the button now in its place (or the last
        // one) of the same group takes it, else the fallback.
        const active = document.activeElement;
        if (pressed.isConnected || (active && active !== document.body)) {
          return;
        }
        const left = group?.isConnected
          ? group.querySelectorAll<HTMLElement>(':scope > button')
          : [];
        (left[Math.min(after, left.length - 1)] ?? props.fallback())?.focus();
      }}
    >
      {props.labels?.[action as FooterAction] ?? BUTTONS[action].label}
    </Btn>
  ));
}

/** Notes that explain a scope the user can read and not change, or why there is no page. */
function useNotes(): string[] {
  const { state } = useApp();
  const server = state.server!;
  return [
    state.scope === 'site' && !server.target
      ? // The Full template route of a type that has none; another template.
        state.ctx.kind === 'template'
        ? 'This content type has no Full content template yet. Add one to set its SEO.'
        : state.ctx.kind === 'none' && state.ctx.template
          ? 'SEO for a content type is set in its Full content template.'
          : 'Open a page or a content template to edit its SEO.'
      : null,
    state.scope === 'target' && state.readonly === 'empty' && server.target
      ? `No ${inSentence(server.target.label)} yet. Add one to preview and edit these settings.`
      : null,
    state.scope === 'site' && !server.can.site
      ? 'Only people who administer SEO site settings can change these. You are viewing them.'
      : null,
    state.scope === 'target' && state.readonly === 'access'
      ? 'You can view these settings but not change them.'
      : null,
  ].filter((line) => line !== null);
}

function Ready(props: {
  strips: Strip[];
  act: Act;
  /** While the editor's next context loads: what replaces the views. */
  loading?: ReactNode;
}) {
  const { state, dispatch, sheet, closeSheet } = useApp();
  const server = state.server!;
  // An Undo stays in the bar until the next change: no time limit, so
  // that it can be reached with a keyboard or a screen reader.
  const shown = footer(state);
  const bar = barOf(state, shown);
  // The scope menu says what the target is now, the bar's Undo aside: a
  // template's draft names its entry as soon as it is stored.
  const resting = state.undo ? footer({ ...state, undo: null }) : shown;
  const status = (state.undo ? barOf(state, resting) : bar) ? null : resting;
  const notes = useNotes();
  const frame = useRef<HTMLDivElement>(null);
  const [scrolled, setScrolled] = useState(false);
  const tab = TARGET_TABS.includes(state.tabs.target)
    ? state.tabs.target
    : 'search';
  // The view behind a sheet is out of reach.
  useLayoutEffect(() => {
    frame.current?.toggleAttribute('inert', sheet !== null);
  }, [sheet]);
  // Every view opens at its preview, also for another page or previewed
  // node. A jump scrolls after this, to its field.
  const body = useRef<HTMLDivElement>(null);
  const where = keyOf(state.ctx);
  useLayoutEffect(() => {
    body.current?.scrollTo(0, 0);
  }, [tab, state.scope, where]);
  // The bar floats over the body's end: the body makes room for its real
  // height, and what was in view (the end, or the control just used) stays.
  const barRef = useRef<HTMLDivElement>(null);
  const room = useRef(NaN);
  /** The body was scrolled to its end, as of the last render or scroll. */
  const atEnd = useRef<boolean | null>(null);
  const endOf = (scroller: HTMLElement, less = 0) =>
    scroller.scrollTop >=
    scroller.scrollHeight - less - scroller.clientHeight - 2;
  // Every render: the bar's words, and so its height, follow the state.
  useLayoutEffect(() => {
    const element = barRef.current;
    const scroller = body.current;
    if (!scroller) {
      return;
    }
    element?.parentElement?.style.setProperty(
      '--seo-bar-h',
      `${element.offsetHeight}px`,
    );
    // In a sheet: the control in use is never left under the bar.
    const used = document.activeElement;
    if (element && used instanceof HTMLElement && used.closest('.seo-sheet .seo-body') && used.getBoundingClientRect().bottom > element.getBoundingClientRect().top - 8) {
      used.scrollIntoView({ block: 'nearest' });
    }
    const pad = parseFloat(getComputedStyle(scroller).paddingBottom);
    // Before the first measure: the body's own end padding, 32.
    const grew = pad - (Number.isNaN(room.current) ? 32 : room.current);
    room.current = pad;
    // Scrolled to the end before the bar came or grew: still at the end.
    // (A view at its top stays there: another page has just opened.) Else
    // the control just used stays clear of it, with its message.
    if (element && grew > 0) {
      const active = document.activeElement;
      if (scroller.scrollTop > 0 && (atEnd.current ?? endOf(scroller, grew))) {
        scroller.scrollTop = scroller.scrollHeight;
      } else if (active && scroller.contains(active)) {
        reveal(active.closest('.seo-field') ?? active);
      }
    }
    atEnd.current = endOf(scroller);
  });
  const firstField = () =>
    document.querySelector<HTMLElement>(
      '.seo-body [data-path] :is(textarea, input, button[role], button)',
    );
  // Over a sheet, its title: the view behind it is inert.
  const trigger = () => document.querySelector<HTMLElement>('.seo-sheet h2[tabindex="-1"]') ?? document.querySelector<HTMLElement>('.seo-scope');
  // The control focused before the bar: where Undo returns.
  const beforeBar = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const note = (event: FocusEvent) => {
      if (event.target instanceof HTMLElement && !event.target.closest('.seo-bar')) {
        beforeBar.current = event.target;
      }
    };
    document.addEventListener('focusin', note);
    return () => document.removeEventListener('focusin', note);
  }, []);
  // "Discarded" offers Undo until the next edit, or for ten seconds while
  // the focus is not on it: the bar does not stay over a short frame. The
  // focus leaving the bar starts the ten seconds again.
  useEffect(() => {
    if (state.undo?.text !== 'Discarded') {
      return;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const arm = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!barRef.current?.contains(document.activeElement)) {
          dispatch({ type: 'forgetUndo', text: 'Discarded' });
        }
      }, 10000);
    };
    const left = (event: FocusEvent) => {
      const bar = barRef.current;
      if (bar?.contains(event.target as Node) && !bar.contains(event.relatedTarget as Node | null)) {
        arm();
      }
    };
    arm();
    document.addEventListener('focusout', left);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('focusout', left);
    };
  }, [state.undo, dispatch]);
  const actions = shown.actions.filter((action) => BAR.includes(action));

  return (
    <>
      <Tabs.Root
        ref={frame}
        className="seo-frame"
        data-bar={bar || undefined}
        data-scope={state.scope}
        value={tab}
        onValueChange={(value) => dispatch({ type: 'tab', tab: value as typeof state.tab })}
      >
        <Header
          footer={shown}
          bar={bar}
          status={status}
          loading={!!props.loading}
          scrolled={scrolled}
          tab={tab}
        />
        <div
          className="seo-body"
          ref={body}
          onScroll={(event) => {
            setScrolled(event.currentTarget.scrollTop > 0);
            atEnd.current = endOf(event.currentTarget);
          }}
        >
          {(props.strips.length > 0 || notes.length > 0) && !props.loading && (
            <div className="seo-notices">
              {props.strips.map((strip) => (
                <Notice
                  key={strip.id}
                  tone={
                    strip.tone === 'amber' && strip.id !== 'hidden'
                      ? 'amber'
                      : 'neutral'
                  }
                  icon={strip.id === 'hidden' ? 'hidden' : undefined}
                  role={strip.role}
                  actions={
                    strip.actions.length > 0 && (
                      <Buttons
                        actions={strip.actions}
                        act={props.act}
                        fallback={firstField}
                      />
                    )
                  }
                >
                  {strip.text}
                </Notice>
              ))}
              {notes.map((note) => (
                <Notice key={note}>{note}</Notice>
              ))}
            </div>
          )}
          {props.loading}
          {!props.loading && server.target && (
            <>
              <Tabs.Content
                value="search"
                forceMount
                tabIndex={-1}
                className="seo-panel"
              >
                <SearchTab />
              </Tabs.Content>
              <Tabs.Content
                value="social"
                forceMount
                tabIndex={-1}
                className="seo-panel"
              >
                <SocialTab />
              </Tabs.Content>
              <Tabs.Content
                value="schema"
                forceMount
                tabIndex={-1}
                className="seo-panel"
              >
                <SchemaTab />
              </Tabs.Content>
            </>
          )}
          {!props.loading && (
            <div
              className="seo-panel seo-site"
              role="region"
              aria-label="Site"
            >
              <SiteView />
            </div>
          )}
        </div>
      </Tabs.Root>
      {sheet && <SheetHost sheet={sheet} onClose={() => closeSheet()} />}
      {/* Over a sheet too: a fix made there is undone here. */}
      {bar && (
          <div className="seo-bar" ref={barRef}>
            {shown.actions.includes('hide') ? (
              <ExclamationTriangleIcon aria-hidden />
            ) : (
              <span className="seo-dot" data-tone={shown.dot} />
            )}
            {/* The live region already says it. */}
            <span className="seo-bar-text" aria-hidden>
              {shown.text}
            </span>
            {actions.length > 0 && (
              <span className="seo-bar-actions">
                <Buttons
                  actions={actions as (keyof typeof BUTTONS)[]}
                  act={props.act}
                  fallback={trigger}
                  back={() => beforeBar.current}
                  labels={shown.labels}
                />
              </span>
            )}
          </div>
        )}
    </>
  );
}

/**
 * Output's "Updating…": a polite status region that is there, empty, from
 * the start, and gets its words only after 400 ms, so that a quick save stays
 * quiet and a slow one is announced.
 */
function Updating({ busy }: { busy: boolean }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!busy) {
      setShown(false);
      return;
    }
    const timer = setTimeout(() => setShown(true), 400);
    return () => clearTimeout(timer);
  }, [busy]);
  return (
    <span role="status" className="seo-updating-live">
      {busy && shown && (
        <span className="seo-updating">
          <span className="seo-spinner" aria-hidden />
          Updating…
        </span>
      )}
    </span>
  );
}

/**
 * The hand-added JSON-LD sheets: their own chunk, loaded the first time one
 * opens, never with every opening of the dialog.
 */
let customModule: typeof import('./custom/CustomSheet') | null = null;
let customLoad: Promise<typeof import('./custom/CustomSheet')> | null = null;
/**
 * The sheets' chunk, fetched once. A failed fetch (the network, or a chunk
 * an update removed while the dialog stayed open) is forgotten, so the next
 * opening calls import() again; a browser may still answer it from the
 * failure it kept.
 */
const loadCustom = () =>
  (customLoad ??= import('./custom/CustomSheet').then(
    (module) => {
      customModule = module;
      return module;
    },
    (error: unknown) => {
      customLoad = null;
      throw error;
    },
  ));

/**
 * "Add your own JSON-LD" or "Add details". Until its chunk is there, nothing
 * for 150 ms, then the sheet's header with Back and "Loading…", or what to do
 * when it couldn't load.
 */
function CustomSheetHost(props: { sheet: Extract<SheetState, { kind: 'custom' }>; onClose(): void }) {
  const { sheet, onClose } = props;
  const { state, dispatch, openSheet } = useApp();
  const [shown, setShown] = useState<'none' | 'loading' | 'failed' | 'ready'>(customModule ? 'ready' : 'none');
  // A status that arrives holding its words is not read: it arrives empty
  // and is filled a moment later.
  const [said, setSaid] = useState(false);
  const open = shown === 'loading' || shown === 'failed';
  useEffect(() => {
    if (customModule) return;
    const slow = setTimeout(() => setShown((now) => (now === 'none' ? 'loading' : now)), 150);
    loadCustom().then(
      () => setShown('ready'),
      () => setShown('failed'),
    );
    return () => clearTimeout(slow);
  }, []);
  useEffect(() => {
    if (!open) return;
    const later = setTimeout(() => setSaid(true), 100);
    return () => clearTimeout(later);
  }, [open]);
  if (customModule) {
    const { CustomSheet } = customModule;
    // One sheet per text: another node is a new sheet, never this one with old state.
    return <CustomSheet key={sheet.node ?? 'own'} node={sheet.node} start={sheet.start} from={sheet.from} at={sheet.at} entry={sheet.entry} onClose={onClose} />;
  }
  if (!open) return null;
  // Back and Escape go where the loaded sheet's would (CustomSheet's close()):
  // to the view it was opened from, to Output, or to Site while its change
  // waits.
  const site = sheet.node === '#identity';
  const toOutput = !!sheet.from && !(site && state.siteDirty);
  return (
    <Sheet
      title={sheet.from ?? (sheet.node ? 'Add details' : 'Add your own JSON-LD')}
      focusBack
      backLabel={sheet.entry ? `Back to ${sheet.entry}` : sheet.from ? (toOutput ? 'Back to Output' : 'Back to Site settings') : undefined}
      onClose={() => {
        if (sheet.entry) {
          openSheet({ kind: 'kinds', focus: 'else' });
        } else if (toOutput) {
          if (site) dispatch({ type: 'scope', scope: 'target' });
          openSheet({ kind: 'output', section: 'schema', focus: sheet.from });
        } else {
          onClose();
        }
      }}
    >
      <p className="seo-sheet-intro" role="status">
        {!said ? '' : shown === 'failed' ? "This sheet couldn't load. Reload the editor." : 'Loading…'}
      </p>
    </Sheet>
  );
}

function SheetHost(props: { sheet: SheetState; onClose(): void }) {
  const { sheet, onClose } = props;
  const { state, closeSheet } = useApp();
  const server = state.server!;
  if (sheet.kind === 'checks') {
    return (
      <Sheet
        title="Checks"
        end={<InfoTip label="About checks" text={CHECKS_NOTE} size={28} />}
        onClose={onClose}
      >
        <ChecksSheet />
      </Sheet>
    );
  }
  if (sheet.kind === 'output') {
    return (
      <Sheet
        title="Output"
        // Back from a sheet it opened, the button that opened it has focus.
        focusBack={!sheet.focus}
        end={
          <>
            {/* The view behind the sheet, with the save status, is inert. */}
            <Updating busy={catchingUp(state)} />
            <InfoTip
              label="About addresses"
              text={originNote(server)}
              size={28}
            />
          </>
        }
        onClose={onClose}
      >
        <OutputSheet section={sheet.section} focus={sheet.focus} />
      </Sheet>
    );
  }
  if (sheet.kind === 'group') {
    return <GroupSheet type={sheet.type} group={sheet.group} focus={sheet.focus} link={sheet.link} onClose={onClose} />;
  }
  if (sheet.kind === 'hours') {
    return <HoursSheet path={sheet.path} label={sheet.label} site={sheet.scope === 'site'} onClose={onClose} />;
  }
  if (sheet.kind === 'kinds') {
    return (
      // The sheet is the kinds' own: its confirm is its foot.
      <KindSheet focus={sheet.focus} onDone={() => closeSheet()} onClose={onClose} />
    );
  }
  if (sheet.kind === 'colour') {
    return <ColourSheet onClose={onClose} />;
  }
  if (sheet.kind === 'tags') {
    return <OtherTagsSheet scope={sheet.scope} onClose={onClose} />;
  }
  if (sheet.kind === 'home') {
    return <HomePageSheet onClose={onClose} />;
  }
  if (sheet.kind === 'custom') {
    return <CustomSheetHost sheet={sheet} onClose={onClose} />;
  }
  return (
    <Sheet title="Choose image" onClose={onClose}>
      <ImageSheet request={sheet.request} onDone={() => closeSheet()} />
    </Sheet>
  );
}
