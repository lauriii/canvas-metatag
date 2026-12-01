import {
  EyeNoneIcon,
  ExclamationTriangleIcon,
  ExternalLinkIcon,
  InfoCircledIcon,
} from '@radix-ui/react-icons';
import { Tooltip } from '@radix-ui/themes';
import {
  type ButtonHTMLAttributes,
  type ReactNode,
  type SVGProps,
  Fragment,
  forwardRef,
  useEffect,
  useRef,
  useState,
} from 'react';

// One button family: solid (the one primary), danger, soft, outline, ghost.

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'solid' | 'danger' | 'soft' | 'outline' | 'ghost';
  size?: 24 | 28 | 32;
  /** Ghost text in the accent: Undo, Show, Try again, inline fixes. */
  accent?: boolean;
};

export const Btn = forwardRef<HTMLButtonElement, BtnProps>(
  ({ variant = 'soft', size = 28, accent, ...props }, ref) => (
    <button
      ref={ref}
      type="button"
      className="seo-btn"
      data-variant={variant}
      data-size={size}
      data-accent={accent || undefined}
      {...props}
    />
  ),
);
Btn.displayName = 'Btn';

type IconBtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string;
  /** Defaults to the label. */
  tip?: string;
  size?: 24 | 28;
  ai?: boolean;
  /** In a field: below, so the label row stays readable. */
  side?: 'top' | 'bottom';
};

/** Icon-only: its name is its tooltip's first phrase. */
export const IconBtn = forwardRef<HTMLButtonElement, IconBtnProps>(
  ({ label, tip, size = 24, ai, side, children, ...props }, ref) => {
    const button = (
      <button
        ref={ref}
        type="button"
        className="seo-icon-btn"
        aria-label={label}
        data-size={size}
        data-ai={ai || undefined}
        {...props}
      >
        {children}
      </button>
    );
    // A tip that starts with the name ("Change the link for Title · Follows
    // the default: …") describes the button by the rest: the name is said
    // once.
    const rest = tip?.startsWith(`${label} · `) ? tip.slice(label.length + 3) : undefined;
    // tip="": a name that says it all ("Back") needs no tooltip.
    return tip === '' ? button : (
      // A long tip wraps inside the frame, at 200 % zoom too.
      <Tooltip content={tip ?? label} aria-label={rest} side={side} maxWidth="min(360px, var(--radix-tooltip-content-available-width, calc(100vw - 16px)))" collisionPadding={8}>
        {button}
      </Tooltip>
    );
  },
);
IconBtn.displayName = 'IconBtn';

/**
 * ⓘ: a sentence that is useful once, kept out of the way. Hover and focus
 * show it, as any tooltip; a click or tap pins it, or unpins and hides it,
 * and a pinned tip stays until Escape, a click elsewhere or a scroll.
 */
export function InfoTip(props: { label: string; text: string; size?: 24 | 28 }) {
  const [open, setOpen] = useState(false);
  const pinned = useRef(false);
  // From pointer down to click on the button: Radix's close on pointer down
  // is the click's to decide, or a tip shown by hover would blink.
  const pressing = useRef(false);
  const button = useRef<HTMLButtonElement>(null);
  // Radix announces every opening, this tip's own too (its hover delay may
  // run out after a click has pinned it): set while that one is announced.
  const own = useRef(false);
  const unpin = () => {
    pinned.current = false;
  };
  // A pinned tip ignores Radix's closes, so two cases are handled here: a
  // scroll (it would follow its button under the header) and another
  // tooltip opening (Radix's own event for it), which takes its place.
  useEffect(() => {
    if (!open) {
      return;
    }
    const close = () => {
      unpin();
      setOpen(false);
    };
    const scrolled = (event: Event) => {
      if (pinned.current && (event.target as Node).contains?.(button.current)) {
        close();
      }
    };
    // Radix calls onOpenChange right after its announcement: only then is
    // it known whose it was.
    const other = () =>
      queueMicrotask(() => !own.current && pinned.current && close());
    window.addEventListener('scroll', scrolled, { capture: true });
    document.addEventListener('tooltip.open', other);
    return () => {
      window.removeEventListener('scroll', scrolled, { capture: true });
      document.removeEventListener('tooltip.open', other);
    };
  }, [open]);
  return (
    <Tooltip
      content={props.text}
      // Below its button, never over the header: every ⓘ opens one way.
      side="bottom"
      open={open}
      onOpenChange={(next) => {
        if (next) {
          own.current = true;
          queueMicrotask(() => {
            own.current = false;
          });
        }
        if (next || !(pinned.current || pressing.current)) {
          setOpen(next);
        }
      }}
      onEscapeKeyDown={unpin}
      onPointerDownOutside={(event) => {
        // The button is outside the tip, but its press is its click's.
        if (button.current?.contains(event.target as Node)) {
          event.preventDefault();
        } else {
          unpin();
        }
      }}
    >
      <IconBtn
        ref={button}
        label={props.label}
        tip=""
        size={props.size}
        aria-description={props.text}
        onPointerDown={() => {
          pressing.current = true;
        }}
        onPointerLeave={() => {
          pressing.current = false;
        }}
        onClick={(event) => {
          // Not Radix's own close on click. A tip shown by hover or focus
          // is pinned by the click, not hidden.
          event.preventDefault();
          pressing.current = false;
          pinned.current = !pinned.current;
          setOpen(pinned.current);
        }}
        onBlur={unpin}
      >
        <InfoCircledIcon aria-hidden />
      </IconBtn>
    </Tooltip>
  );
}

export const SparkleIcon = (props: SVGProps<SVGSVGElement>) => (
  <svg
    width="15"
    height="15"
    viewBox="0 0 15 15"
    fill="currentColor"
    aria-hidden
    data-ai=""
    {...props}
  >
    <path d="M6.5 2.5l1.05 3.2a1.5 1.5 0 0 0 .95.95l3.2 1.05-3.2 1.05a1.5 1.5 0 0 0-.95.95L6.5 12.9 5.45 9.7a1.5 1.5 0 0 0-.95-.95L1.3 7.7l3.2-1.05a1.5 1.5 0 0 0 .95-.95z" />
    <path d="M11.75 1l.45 1.3 1.3.45-1.3.45-.45 1.3-.45-1.3-1.3-.45 1.3-.45z" />
  </svg>
);

export const BracesIcon = (props: SVGProps<SVGSVGElement>) => (
  <svg
    width="15"
    height="15"
    viewBox="0 0 15 15"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
    {...props}
  >
    <path d="M5 2.5c-1.1 0-1.6.5-1.6 1.6v1.5c0 .8-.4 1.3-1.2 1.6.8.3 1.2.8 1.2 1.6v1.5c0 1.1.5 1.6 1.6 1.6M10 2.5c1.1 0 1.6.5 1.6 1.6v1.5c0 .8.4 1.3 1.2 1.6-.8.3-1.2.8-1.2 1.6v1.5c0 1.1-.5 1.6-1.6 1.6" />
  </svg>
);

/** One sentence in a tinted box, with at most two buttons under it. */
export function Notice(props: {
  tone?: 'amber' | 'neutral';
  role?: 'alert' | 'status';
  icon?: 'info' | 'warn' | 'hidden';
  children: ReactNode;
  actions?: ReactNode;
}) {
  const Icon =
    props.icon === 'hidden'
      ? EyeNoneIcon
      : props.icon === 'warn' || props.tone === 'amber'
        ? ExclamationTriangleIcon
        : InfoCircledIcon;
  return (
    <div className="seo-notice" data-tone={props.tone} role={props.role}>
      <Icon aria-hidden />
      <div className="seo-notice-text">
        <p>{props.children}</p>
        {props.actions && (
          <div className="seo-notice-actions">{props.actions}</div>
        )}
      </div>
    </div>
  );
}

/**
 * Scrolls an element into sight within the dialog's own scroller. Never
 * scrollIntoView(): that also scrolls the editor's page around the frame.
 */
export function reveal(
  element: Element | null | undefined,
  block: 'start' | 'center' | 'nearest' = 'nearest',
) {
  const scroller = element?.parentElement?.closest<HTMLElement>(
    '.seo-body, .seo-menu-list',
  );
  if (!element || !scroller) {
    return;
  }
  const view = scroller.getBoundingClientRect();
  const rect = element.getBoundingClientRect();
  const style = getComputedStyle(scroller);
  const top = view.top + (parseFloat(style.scrollPaddingTop) || 0);
  const bottom = view.bottom - (parseFloat(style.scrollPaddingBottom) || 0);
  const delta =
    block === 'start'
      ? rect.top - top
      : block === 'center'
        ? rect.top + rect.height / 2 - (top + bottom) / 2
        : rect.top < top
          ? rect.top - top
          : rect.bottom > bottom
            ? Math.min(rect.bottom - bottom, rect.top - top)
            : 0;
  scroller.scrollTop += delta;
}

/**
 * Shows `to` with as much as fits above it: from the first of `from` (in
 * order of preference) whose span down to `to` fits in the scroller, else
 * `to` alone. 'start' puts that element at the top; 'nearest' scrolls only
 * as far as the span needs. True when one of `from` was shown with it.
 */
export function revealSpan(
  from: (Element | null | undefined)[],
  to: Element,
  block: 'start' | 'nearest' = 'start',
): boolean {
  const scroller = to.parentElement?.closest<HTMLElement>('.seo-body');
  if (!scroller) {
    return false;
  }
  const view = scroller.getBoundingClientRect();
  const style = getComputedStyle(scroller);
  const top = view.top + (parseFloat(style.scrollPaddingTop) || 0);
  const bottom = view.bottom - (parseFloat(style.scrollPaddingBottom) || 0);
  const end = to.getBoundingClientRect().bottom;
  const first = from.find((element) => element && end - element.getBoundingClientRect().top <= bottom - top);
  if (!first) {
    reveal(to, 'nearest');
    return false;
  }
  const start = first.getBoundingClientRect().top;
  scroller.scrollTop += block === 'start' ? start - top : start < top ? start - top : end > bottom ? end - bottom : 0;
  return true;
}

/**
 * A select's list that opens scrolled to its checked item starts on a whole
 * row: the nearest group heading below the cut, else the nearest option.
 * For a `Select.Content` ref; Radix scrolls the item in after positioning.
 */
export function settleList(content: HTMLElement | null) {
  if (!content) {
    return;
  }
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const list = content.querySelector<HTMLElement>('.rt-SelectViewport');
      const checked = list?.querySelector<HTMLElement>(
        '[role="option"][data-state="checked"]',
      );
      if (!list || !checked || list.scrollTop === 0) {
        return;
      }
      const rows = [
        ...list.querySelectorAll('[role="option"], .rt-SelectLabel'),
      ];
      // The strip above the row shows the row before it: only as much as
      // is padding, never the foot of its text.
      const inset = Math.min(
        parseFloat(getComputedStyle(list).paddingTop) || 0,
        ...rows.map(
          (row) => parseFloat(getComputedStyle(row).paddingBottom) || 0,
        ),
      );
      const at = (element: Element) =>
        element.getBoundingClientRect().top -
        list.getBoundingClientRect().top +
        list.scrollTop -
        inset;
      const fits = (y: number) =>
        y >= list.scrollTop &&
        y <= at(checked) &&
        y <= list.scrollHeight - list.clientHeight;
      const starts = (only?: string) =>
        rows
          .filter((row) => !only || row.matches(only))
          .map(at)
          .find(fits);
      const y = starts('.rt-SelectLabel') ?? starts();
      if (y !== undefined) {
        list.scrollTop = y;
      }
    }),
  );
}

/** A gray bar where text will be. */
export const Sk = (props: { w: string | number; h: number; mt?: number }) => (
  <span
    className="seo-sk"
    style={{ width: props.w, height: props.h, marginTop: props.mt }}
  />
);

/**
 * A trail, "example.com › Shop › Lamps": each part isolated, so a part
 * written right to left never reorders the parts next to it or the separators.
 */
export const Crumbs = (props: { parts: string[] }) => (
  <>
    {props.parts.map((part, at) => (
      <Fragment key={at}>
        {at > 0 && ' › '}
        <bdi>{part}</bdi>
      </Fragment>
    ))}
  </>
);

/** Said on a button that opens a new tab: an icon, and the words for who can't see it. */
export function NewTab() {
  return (
    <>
      <ExternalLinkIcon aria-hidden />
      <span className="seo-visually-hidden"> (opens in a new tab)</span>
    </>
  );
}
