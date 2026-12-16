// The host adapter: the only file that touches the editor window around the
// dialog's iframe. Every access is inside try/catch, and an unreadable host
// means read-only, never a guessed write.

export type HostContext =
  | { kind: 'page'; id: string }
  /**
   * Only for a node template in the `full` view mode. `previewId` is null on
   * the route of a type with no content to preview: nothing to write under.
   */
  | { kind: 'template'; id: string; bundle: string; previewId: string | null }
  /** `template` is true on any other template route. */
  | { kind: 'none'; template: boolean };

export interface EditorToken {
  clientInstanceId: string;
  autoSaves: Record<
    string,
    { autoSaveStartingPoint: string | number; hash: string | null }
  >;
  /** Parsed from the page's auto-save key; null for templates. */
  langcode: string | null;
}

export interface PageFacts {
  h1: string[];
  /** File names of images that have no alt attribute (an empty alt is fine), at most 20. */
  imagesWithoutAlt: string[];
  /** Visible text, capped at 20000 characters. */
  text: string;
  /** The file names of the images it shows, at most 50. */
  images?: string[];
  /** The `datetime` of the `time` elements in the same text, at most 50. */
  times?: string[];
}

export interface HostChange {
  context: boolean;
  inputs: boolean;
  roundTrip: boolean;
  conflict: boolean;
  /** Canvas set another page as the homepage, without a round trip of ours. */
  homepage: boolean;
}

export interface Host {
  /** False when the editor store cannot be read. The target scope is then read-only. */
  readonly ok: boolean;
  basePath(): string;
  uid(): string | null;
  context(): HostContext;
  /** Entity route whose owner the editor has not set yet. */
  loading(): boolean;
  /** Fires only when one of the watched slices changed by reference. */
  subscribe(cb: (change: HostChange) => void): () => void;
  /** Canvas-owned live inputs; null off a page route. */
  inputs(): { title?: string; description?: string; alias?: string; langcode?: string } | null;
  /** The three store actions, in the verified order. False when it could not be done. */
  setDescription(pageId: string, value: string): boolean;
  /** What a draft write must carry. Null means: do not write. */
  editorToken(ctx: HostContext): EditorToken | null;
  conflict(): boolean;
  whenIdle(): Promise<void>;
  quiet(ms: number): Promise<void>;
  refreshPending(): void;
  /** Reads the hydrated, same-origin preview document. Null when it cannot be read. */
  readFacts(): PageFacts | null;
  /** The supported bridge subscription, used only as a "something re-rendered" trigger. */
  onPreviewChange(cb: () => void): () => void;
  /** Opens http(s) URLs only, through an anchor in the editor document. */
  openExternal(url: string): void;
  reloadEditor(): void;
  /**
   * 'site' once, when the configure page opened the dialog: js/open-seo.js
   * leaves a marker on the editor window, and this removes it.
   */
  opensOn(): 'site' | null;
  /**
   * Grows the dialog's frame to the height the editor's window allows, never
   * below Canvas's own, and follows the window. A dialog opened in a taller
   * window moves up to where Canvas opens it in this one. Undone when the
   * frame goes away; returns the undo.
   */
  fitFrame(): () => void;
}

// The part of the editor's store this file reads. Shapes verified in the
// browser; the host-contract e2e spec fails loudly when they drift.
interface EditorState {
  ui: { currentRoute: { pathname: string } };
  pageDataOwner: { entityType: string; entityId: string } | null;
  pageData: { present: Record<string, unknown> };
  publishReview: {
    clientInstanceId?: string;
    autoSavesHash: Record<string, EditorToken['autoSaves']>;
  };
  queryError?: { latestError?: { status?: string } };
  /** `homepagePath`: what "Set as homepage" changes in the store. */
  configuration?: { homepagePath?: string };
  /** Canvas's RTK Query cache of its content API: "Set as homepage" stores its update with `setStagedConfig`. */
  contentApi?: { mutations?: Record<string, { endpointName?: string; status?: string; fulfilledTimeStamp?: number } | undefined> };
}

/**
 * When Canvas last stored a staged configuration update ("Set as homepage"):
 * it changes the homepage in the store before the update is saved, so the
 * state is read again once it is.
 */
const stagedSaved = (state: EditorState): string =>
  Object.values(state.contentApi?.mutations ?? {})
    .filter((one) => one?.endpointName === 'setStagedConfig' && one.status === 'fulfilled')
    .map((one) => one?.fulfilledTimeStamp ?? '')
    .join();

interface EditorStore {
  getState(): EditorState;
  dispatch(action: { type: string; payload: unknown }): unknown;
  subscribe(listener: () => void): () => void;
}

interface EditorWindow {
  drupalSettings: {
    /** `pathPrefix`: the language prefix of the editor's address ("fr/"), or ''. */
    path: { baseUrl: string; pathPrefix?: string };
    user: { uid: string | number };
    canvas: { store: EditorStore; canvasLayoutRequestInProgress?: unknown[] };
  };
  document: Document;
  location: Location;
  postMessage(message: unknown, targetOrigin: string): void;
}

const DESCRIPTION = 'description[0][value]';
const PREVIEW_MESSAGE = 'canvas:data:subscribe:previewHtml';

/** Routes are relative to the editor's base: "/editor/…" or "/template/…". */
export function parseRoute(pathname: string): HostContext {
  const page = pathname.match(/^\/editor\/canvas_page\/(\d+)(?:\/|$)/);
  if (page) {
    return { kind: 'page', id: page[1] };
  }
  // A fourth segment equal to "component" is not a preview id.
  const template = pathname.match(
    /^\/template\/([^/]+)\/([^/]+)\/([^/]+)(?:\/(?!component(?:\/|$))([^/]+))?/,
  );
  if (!template) {
    return { kind: 'none', template: /^\/template(?:\/|$)/.test(pathname) };
  }
  const [whole, entityType, bundle, viewMode, previewId] = template;
  // Without a preview id only as the whole route: "/full/component/…" is not
  // a template with nothing to preview.
  return entityType === 'node' &&
    viewMode === 'full' &&
    (previewId || pathname.replace(/\/$/, '') === whole)
    ? {
        kind: 'template',
        id: `node.${bundle}.full`,
        bundle,
        previewId: previewId ?? null,
      }
    : { kind: 'none', template: true };
}

const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

export function createHost(win: Window = window): Host {
  const editor = () => win.parent as unknown as EditorWindow;
  const store = (): EditorStore | null => {
    try {
      const found = editor().drupalSettings.canvas.store;
      return typeof found?.getState === 'function' ? found : null;
    } catch {
      return null;
    }
  };
  /** Runs a read against the editor; any failure gives the fallback. */
  function read<T>(fn: (state: EditorState) => T, fallback: T): T {
    try {
      return fn(store()!.getState());
    } catch {
      return fallback;
    }
  }
  const inFlight = () => {
    try {
      return (
        editor().drupalSettings.canvas.canvasLayoutRequestInProgress ?? []
      ).length;
    } catch {
      return 0;
    }
  };

  try {
    // The host renders the iframe without a title.
    win.frameElement?.setAttribute('title', 'SEO');
  } catch {
    // Not in the editor.
  }

  const host: Host = {
    get ok() {
      return store() !== null;
    },

    basePath() {
      try {
        // With the editor's language prefix, as Canvas builds its own
        // requests: the dialog's words follow a language the address sets.
        // UPSTREAM(canvas): the editor's routes redirect to the path without
        // their prefix, so it is empty today; the dialog follows the user's
        // preferred language (ARCHITECTURE ask 10).
        const { baseUrl, pathPrefix } = editor().drupalSettings.path;
        return (baseUrl || '/') + (pathPrefix ?? '');
      } catch {
        return '/';
      }
    },

    uid() {
      try {
        const uid = editor().drupalSettings.user.uid;
        return uid === undefined || uid === null ? null : String(uid);
      } catch {
        return null;
      }
    },

    context() {
      const route = read<string | null>(
        (state) => state.ui.currentRoute.pathname,
        null,
      );
      if (typeof route === 'string') {
        return parseRoute(route);
      }
      try {
        // Without the store: the editor's address, after any base path and
        // language prefix.
        const match = editor().location.pathname.match(
          /\/canvas(\/(?:editor|template)(?:\/.*)?)$/,
        );
        return match ? parseRoute(match[1]) : { kind: 'none', template: false };
      } catch {
        return { kind: 'none', template: false };
      }
    },

    loading() {
      const ctx = host.context();
      return read((state) => {
        const owner = state.pageDataOwner;
        return (
          ctx.kind === 'page' &&
          !(owner?.entityType === 'canvas_page' && owner.entityId === ctx.id)
        );
      }, false);
    },

    subscribe(cb) {
      try {
        const editorStore = store()!;
        let last = editorStore.getState();
        return editorStore.subscribe(() => {
          try {
            const now = editorStore.getState();
            const change: HostChange = {
              context:
                now.ui.currentRoute !== last.ui.currentRoute ||
                now.pageDataOwner !== last.pageDataOwner,
              inputs: now.pageData.present !== last.pageData.present,
              roundTrip:
                now.publishReview.autoSavesHash !==
                last.publishReview.autoSavesHash,
              conflict:
                now.queryError?.latestError !== last.queryError?.latestError,
              // UPSTREAM(canvas): the store member Canvas updates when a page
              // is set as the homepage, and its staged update once stored
              // (ARCHITECTURE §11).
              homepage:
                now.configuration?.homepagePath !== last.configuration?.homepagePath ||
                (now.contentApi !== last.contentApi && stagedSaved(now) !== stagedSaved(last)),
            };
            last = now;
            // The store also fires for polls that change none of these.
            if (Object.values(change).some(Boolean)) {
              cb(change);
            }
          } catch {
            // A store that changed shape: stay silent.
          }
        });
      } catch {
        return () => {};
      }
    },

    inputs() {
      if (host.context().kind !== 'page') {
        return null;
      }
      return read((state) => {
        const present = state.pageData.present;
        const text = (key: string) =>
          typeof present[key] === 'string'
            ? (present[key] as string)
            : undefined;
        return {
          title: text('title[0][value]'),
          description: text(DESCRIPTION),
          alias: text('path[0][alias]'),
          // The translation the form holds: Canvas may show another
          // language's Page data than the one being edited. The entity's
          // language widget names it when the form has one; else the
          // stored alias's language (path widget), which is the
          // translation's unless the alias is language-neutral.
          langcode: text('langcode[0][value]') ?? text('path[0][langcode]'),
        };
      }, null);
    },

    setDescription(pageId, value) {
      try {
        const editorStore = store()!;
        const owner = editorStore.getState().pageDataOwner;
        if (owner?.entityType !== 'canvas_page' || owner.entityId !== pageId) {
          return false;
        }
        // All three, every time: without the second one a fresh editor shows
        // the value and sends no request.
        editorStore.dispatch({
          type: 'formState/setFieldValue',
          payload: { formId: 'page_data_form', fieldName: DESCRIPTION, value },
        });
        editorStore.dispatch({
          type: 'layoutModel/setUpdatePreview',
          payload: true,
        });
        editorStore.dispatch({
          type: 'pageData/updatePageDataExternally',
          payload: { [DESCRIPTION]: value },
        });
        return true;
      } catch {
        return false;
      }
    },

    editorToken(ctx) {
      // Canvas keeps no draft entry for a template without a preview node.
      if (ctx.kind === 'none' || (ctx.kind === 'template' && !ctx.previewId)) {
        return null;
      }
      return read((state) => {
        const clientInstanceId = state.publishReview.clientInstanceId;
        // The map holds one entry per page visited: pick this target's.
        const autoSaves =
          state.publishReview.autoSavesHash[
            ctx.kind === 'page'
              ? `canvas/api/v0/layout/canvas_page/${ctx.id}`
              : `canvas/api/v0/layout-content-template/${ctx.id}/${ctx.previewId}`
          ];
        const key = Object.keys(autoSaves ?? {}).find((name) =>
          ctx.kind === 'page'
            ? name.startsWith(`canvas_page:${ctx.id}:`)
            : name === `content_template:${ctx.id}`,
        );
        if (typeof clientInstanceId !== 'string' || !clientInstanceId || !key) {
          return null;
        }
        return {
          clientInstanceId,
          autoSaves,
          langcode: ctx.kind === 'page' ? key.split(':')[2] : null,
        };
      }, null);
    },

    conflict() {
      return read(
        (state) => state.queryError?.latestError?.status === '409',
        false,
      );
    },

    async whenIdle() {
      while (inFlight() > 0) {
        let done = () => {};
        const complete = new Promise<void>((resolve) => {
          done = resolve;
        });
        try {
          editor().document.addEventListener(
            'canvasLayoutRequestComplete',
            done,
            { once: true },
          );
        } catch {
          // The poll below still ends the wait.
        }
        // The event can be missed; the count is the truth.
        await Promise.race([complete, sleep(250)]);
        try {
          editor().document.removeEventListener(
            'canvasLayoutRequestComplete',
            done,
          );
        } catch {
          // Nothing to remove.
        }
      }
    },

    async quiet(ms) {
      let since = Date.now();
      while (Date.now() - since < ms) {
        if (inFlight() > 0) {
          await host.whenIdle();
          since = Date.now();
        }
        await sleep(20);
      }
    },

    refreshPending() {
      try {
        store()!.dispatch({
          type: 'pendingChangesApi/invalidateTags',
          payload: [{ type: 'PendingChanges', id: 'LIST' }],
        });
      } catch {
        // The editor's own poll catches up within ten seconds.
      }
    },

    readFacts() {
      try {
        const frame = editor().document.querySelector<HTMLIFrameElement>(
          'iframe[data-canvas-preview="true"][data-canvas-swap-active="true"]',
        );
        const doc = frame?.contentDocument;
        if (!doc?.body) {
          return null;
        }
        // The page's own text: the theme's skip link and status messages
        // around <main> are not part of it.
        const content = doc.querySelector<HTMLElement>('main') ?? doc.body;
        return {
          h1: Array.from(doc.querySelectorAll('h1'), (heading) =>
            (heading.textContent ?? '').replace(/\s+/g, ' ').trim(),
          ).filter(Boolean),
          imagesWithoutAlt: Array.from(doc.querySelectorAll('img:not([alt])'))
            .slice(0, 20)
            .map((image) => {
              const src = (image.getAttribute('src') ?? '').split(/[?#]/)[0];
              return src.slice(src.lastIndexOf('/') + 1) || 'image';
            }),
          text: (content.innerText ?? content.textContent ?? '').slice(
            0,
            20000,
          ),
          // The file each image shows, whatever size the theme asked for.
          images: Array.from(doc.querySelectorAll('img'))
            .slice(0, 50)
            .map((image) => image.currentSrc || image.getAttribute('src') || '')
            .filter(Boolean),
          // The machine-readable form of the dates it shows.
          times: Array.from(content.querySelectorAll('time'), (time) => time.getAttribute('datetime'))
            .filter((value): value is string => !!value)
            .slice(0, 50),
        };
      } catch {
        return null;
      }
    },

    onPreviewChange(cb) {
      const listener = (event: MessageEvent) => {
        try {
          // Bridge messages are accepted from the editor window only.
          if (
            event.source === win.parent &&
            event.data?.type === PREVIEW_MESSAGE
          ) {
            cb();
          }
        } catch {
          // Not ours.
        }
      };
      const post = (type: string) => {
        try {
          editor().postMessage({ type }, win.location.origin);
        } catch {
          // No bridge: content checks read once and are not refreshed.
        }
      };
      win.addEventListener('message', listener);
      post(PREVIEW_MESSAGE);
      return () => {
        win.removeEventListener('message', listener);
        post('canvas:data:unsubscribe:previewHtml');
      };
    },

    openExternal(url) {
      try {
        // The iframe is same-origin with the editor: a script URL opened
        // here would run in the editor.
        const target = new URL(url, editor().location.href);
        if (target.protocol !== 'http:' && target.protocol !== 'https:') {
          return;
        }
        const anchor = editor().document.createElement('a');
        anchor.href = target.href;
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
        editor().document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
      } catch {
        // Not an address, or no editor document.
      }
    },

    reloadEditor() {
      try {
        editor().location.reload();
      } catch {
        // Nothing to reload.
      }
    },

    opensOn() {
      try {
        const marked = editor() as EditorWindow & { canvasMetatagOpensOn?: unknown };
        const site = marked.canvasMetatagOpensOn === 'site';
        delete marked.canvasMetatagOpensOn;
        return site ? 'site' : null;
      } catch {
        return null;
      }
    },

    fitFrame() {
      try {
        // Canvas sizes the frame and its scroll container to the window less
        // a fixed 300 px, which leaves almost nothing in a short window.
        const top = win.parent;
        const frame = win.frameElement as HTMLElement | null;
        const panel = frame?.closest<HTMLElement>('[role="dialog"]');
        let found = frame?.parentElement ?? null;
        while (
          found &&
          found !== panel &&
          !/auto|scroll/.test(top.getComputedStyle(found).overflowY)
        ) {
          found = found.parentElement;
        }
        if (!frame || !panel || !found || found === panel) {
          return () => {};
        }
        const box = found;
        const own = [frame.style.height, box.style.maxHeight, panel.style.top];
        const reset = () => {
          frame.style.height = own[0];
          box.style.maxHeight = own[1];
          panel.style.top = own[2];
        };
        // Where Canvas placed the dialog, measured at open: later
        // measurements include the editor's drags.
        let opened: number | undefined;
        const fit = () => {
          // Canvas closes the dialog by removing the frame, without
          // unmounting this document.
          if (!frame.isConnected) {
            undo();
            return;
          }
          try {
            reset();
            // Canvas opens the dialog a fifth of the window from the top.
            // Opened in a taller window, it moves up to where it would open
            // in this one. The offset follows the window, never a drag,
            // which stays where the editor left it.
            opened ??= panel.getBoundingClientRect().top;
            const lift = opened - top.innerHeight * 0.2;
            if (lift >= 1) {
              const y = parseFloat(top.getComputedStyle(panel).top) || 0;
              panel.style.top = `${y - Math.floor(lift)}px`;
            }
            const { top: at, height } = frame.getBoundingClientRect();
            // The dialog ends 16 px above the window, within its own maximum
            // height, with its own padding below the frame.
            const style = top.getComputedStyle(panel);
            const bottom =
              Math.min(
                top.innerHeight - 16,
                panel.getBoundingClientRect().top +
                  (parseFloat(style.maxHeight) || Infinity),
              ) - (parseFloat(style.paddingBottom) || 0);
            if (bottom - at > height) {
              frame.style.height = `${Math.floor(bottom - at)}px`;
              box.style.maxHeight = frame.style.height;
            }
          } catch {
            // Canvas's own size stays.
          }
        };
        const undo = () => {
          top.removeEventListener('resize', fit);
          win.removeEventListener('pagehide', undo);
          reset();
        };
        fit();
        top.addEventListener('resize', fit);
        // Removing the frame unloads this document; React stays mounted.
        win.addEventListener('pagehide', undo);
        return undo;
      } catch {
        return () => {};
      }
    },
  };
  return host;
}
