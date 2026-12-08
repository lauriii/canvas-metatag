import { ChevronRightIcon, Cross2Icon, Link2Icon } from '@radix-ui/react-icons';
import { Checkbox, Popover, Select, Text } from '@radix-ui/themes';
import { type ReactElement, type ReactNode, useEffect, useId, useRef, useState } from 'react';

import { useApp } from '../App';
import { QUIET, lineName, verdictText } from '../checks';
import { choicesOf, hoursLine, parseHours } from '../controls';
import { featureLabel } from '../model';
import { addressComplete, addressLine, businessKinds, followProfiles, followedSource, isBusiness, kindName, legalProposal, placeWords, profileChoices, publisherSentence, publisherVerdicts, shipped } from '../publisher';
import type { Address, IdentityLinks, PublisherComponent, Verdict } from '../types';
import { Picker } from './Controls';
import { Field, type FieldParts, useHeld } from './Field';
import { PICKED } from './MediaPicker';
import { Disclosure, List } from './SettingsList';
import { Btn, IconBtn, reveal } from './ui';

const EMPTY_ADDRESS: Address = {
  street: '',
  postal_code: '',
  locality: '',
  region: '',
  country: '',
};

const shortUrl = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');

/** Moves focus to a control once React has drawn it. */
const focusSoon = (id: string) => requestAnimationFrame(() => document.getElementById(id)?.focus());

/** Where each fact of the publisher's lines is set in Site. */
const SET_AT: Record<string, string> = {
  name: 'identity.name',
  logo: 'identity.logo',
  'logo.width': 'identity.logo',
  'logo.height': 'identity.logo',
  address: 'identity.address.street',
  telephone: 'identity.telephone',
  openingHoursSpecification: 'identity.opening_hours',
};

/**
 * The publisher's stage body: the name and who it is, then the host (and
 * whatever the caller adds after it: a note on the address).
 */
export function PublisherReadback(props: { name: string; host: ReactNode }) {
  const { state } = useApp();
  const server = state.server!;
  const sentence = publisherSentence({
    name: props.name,
    identity: state.edits.site.identity,
    registry: server.registry,
    components: server.publisher ?? [],
  });
  return (
    <>
      <p className="seo-publisher-says" lang={server.ui}>
        <b>{props.name}</b>
        {sentence.slice(props.name.length)}
      </p>
      <small>{props.host}</small>
    </>
  );
}

/**
 * The publisher's lines "In search results", as the home page's Schema
 * stage draws them: each opens what it needs and has, and a fact it misses
 * leads to its field.
 */
export function PublisherVerdicts(props: { name: string; logo: { width: number; height: number } | null }) {
  const { state } = useApp();
  const server = state.server!;
  const verdicts = publisherVerdicts({
    name: props.name,
    identity: state.edits.site.identity,
    registry: server.registry,
    rules: server.search_features,
    home: `${server.origin.url}/`,
    logo: props.logo,
  });
  return (
    <>
      {/* Site has no heading above the stage: a peer of "Identity". */}
      <h3 className="seo-stage-sub">In search results</h3>
      <ul className="seo-features">
        {verdicts.map((verdict) => {
          const label = featureLabel(server.search_features, verdict.feature);
          // The stage says what is missing in a word; the field says more.
          const words = verdict.missing?.[0]?.path === 'address' ? 'Needs an address' : verdictText(server, verdict);
          return (
            <li key={verdict.feature} className="seo-feature" data-verdict={verdict.verdict} data-quiet={QUIET.includes(verdict.verdict) || undefined}>
              <SiteProof verdict={verdict} label={label} words={words} name={props.name} logo={!!props.logo} />
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** A publisher line and its proof, as Schema's: what it needs and has, each missing fact a step to its field. */
function SiteProof(props: { verdict: Verdict; label: string; words: string; name: string; logo: boolean }) {
  const { state, goTo, host } = useApp();
  const server = state.server!;
  const identity = state.edits.site.identity;
  const rules = server.search_features;
  const feature = rules.features[props.verdict.feature!];
  const [open, setOpen] = useState(false);
  // Gone to a field: focus stays there, not back on the line.
  const moved = useRef(false);
  const title = useRef<HTMLHeadingElement>(null);
  const missing = props.verdict.missing ?? [];
  const week = identity.opening_hours ? parseHours(identity.opening_hours) : null;
  const values: Record<string, string> = {
    name: props.name,
    url: shortUrl(server.origin.url),
    logo: props.logo ? (identity.logo ? 'Set' : 'From your theme') : '',
    address: addressComplete(identity.address) ? addressLine(identity.address, server.ui) : '',
    telephone: identity.telephone ?? '',
    openingHoursSpecification: week ? hoursLine(week) : '',
  };
  const asked = [...(feature.required ?? []), ...(feature.complete ?? [])].map((entry) => (Array.isArray(entry) ? entry[0] : entry).split('|')[0]);
  const ruled = missing.filter((fact) => fact.rule !== undefined).map((fact) => rules.facts[fact.path]?.need ?? fact.path);
  const not = props.verdict.verdict === 'not_fit' ? feature.not_for?.find((one) => one.id === props.verdict.reason) : undefined;
  const label = (path: string) => rules.facts[path]?.label ?? path;
  const add = (path: string) => {
    if (!SET_AT[path] || !server.can.site) return null;
    const verb = path === 'logo' ? 'Choose' : 'Add';
    return (
      <Btn
        variant="soft"
        size={24}
        aria-label={`${verb} ${label(path).toLowerCase()}`}
        onClick={() => {
          moved.current = true;
          setOpen(false);
          goTo({ scope: 'site', tab: 'identity', field: SET_AT[path] });
        }}
      >
        {verb}
      </Btn>
    );
  };
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger>
        <button type="button" className="seo-feature-line" aria-label={lineName(props.label, props.words)}>
          <span className="seo-feature-name">{props.label}</span> <span className="seo-feature-words">{props.words}</span>
        </button>
      </Popover.Trigger>
      <Popover.Content
        className="seo-proof"
        aria-label={props.label}
        side="bottom"
        align="start"
        collisionPadding={8}
        // Open on what it says, not on an action Enter would run unseen.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          title.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          if (moved.current) {
            moved.current = false;
            event.preventDefault();
          }
        }}
      >
        <div className="seo-proof-scroll">
          <h3 className="seo-proof-title" ref={title} tabIndex={-1}>
            {props.label}
          </h3>
          <p className="seo-proof-where">{feature.where}</p>
          {not ? (
            <p>
              <b>Doesn't fit: {not.reason}.</b> {not.why}
            </p>
          ) : (
            <>
              <dl className="seo-proof-facts">
                {asked.map((path) => {
                  const needs = missing.some((fact) => fact.path === path && fact.rule === undefined);
                  return (
                    <div key={path}>
                      <dt>{label(path)}</dt>
                      <dd>
                        <bdi>{(!needs && values[path]) || 'Not set'}</bdi>
                        {needs && add(path)}
                      </dd>
                    </div>
                  );
                })}
              </dl>
              {(props.verdict.helps ?? []).length > 0 && (
                <>
                  <h4>Also helps</h4>
                  <ul className="seo-proof-helps">
                    {props.verdict.helps!.map((fact) => (
                      <li key={fact.path}>
                        {label(fact.path)}
                        {add(fact.path)}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </>
          )}
          <p className="seo-proof-foot">
            {ruled.length
              ? `With ${ruled.join(' and ')}, it can show in results.`
              : props.verdict.verdict === 'ready'
                ? 'It has what a result needs.'
                : 'Meeting these makes a result possible.'}{' '}
            Search engines decide whether to show it.
          </p>
          {feature.doc && (
            <p className="seo-proof-foot">
              <Btn variant="ghost" size={24} onClick={() => host.openExternal(feature.doc!)}>
                Documentation
              </Btn>
            </p>
          )}
        </div>
      </Popover.Content>
    </Popover.Root>
  );
}

/** The components a value may follow: none for who can't change Site, nor while none has such a link. */
function useFollowable(kind: 'same_as' | 'email'): PublisherComponent[] {
  const { state, locked } = useApp();
  const server = state.server!;
  const components = server.publisher ?? [];
  if (locked.site || !server.can.site) return [];
  return components.some((one) => one.links.some((link) => (kind === 'email' ? link.email : link.offered))) ? components : [];
}

/**
 * The follow menu: the links of the components that render with the front
 * page, grouped by where they are. Profiles: one tick per address, its
 * copies followed together, and one Follow; links on this site, a network's
 * own home page and mailto: links are never offered. Email: one Follow per
 * address. Each tick is a tab stop of its own.
 */
function FollowMenu(props: {
  kind: 'same_as' | 'email';
  components: PublisherComponent[];
  current: IdentityLinks['same_as'] | IdentityLinks['email'];
  /** Room kept free above and below: the dialog's header and save bar. */
  padding: { top: number; bottom: number };
  /** The Unlink button's name. */
  unlink: string;
  /** The links to follow, or null to unlink. */
  onFollow(value: NonNullable<IdentityLinks['same_as'] | IdentityLinks['email']> | null): void;
}) {
  const { state } = useApp();
  // Nothing read at all: the front page is unpublished, or links nothing.
  const unread = !state.server?.publisher?.length;
  const chose = useRef(false);
  const titleId = useId();
  const email = props.kind === 'email';
  const current = props.current && 'links' in props.current ? props.current : undefined;
  const choices = email ? [] : profileChoices(props.components, current);
  const emails = !email
    ? []
    : props.components
        .flatMap((one) => one.links.filter((link) => link.email).map((link) => ({ source: one.source, uuid: one.uuid, prop: link.prop, email: link.email! })))
        .filter((one, at, all) => all.findIndex((other) => other.source === one.source && other.email === one.email) === at);
  const [ticks, setTicks] = useState(() => choices.filter((one) => one.ticked).map((one) => one.key));
  const groups = [...new Set([...choices, ...emails].map((one) => one.source))];
  const follow = (value: Parameters<typeof props.onFollow>[0]) => {
    chose.current = true;
    props.onFollow(value);
  };
  return (
    <Popover.Content
      className="seo-follow"
      side="bottom"
      align="start"
      collisionPadding={{ top: props.padding.top, bottom: props.padding.bottom, left: 8, right: 8 }}
      aria-labelledby={titleId}
      onCloseAutoFocus={(event) => {
        // After a choice, the field focuses the value it gave once drawn;
        // else focus goes back to what opened the menu.
        if (chose.current) event.preventDefault();
      }}
    >
      {/* The ticks scroll in a short frame; Follow stays in sight under them.
          A control reached by keyboard scrolls in with its 4 px ring, once
          the browser's own focus scroll (flush to the edge) is done. */}
      <div
        className="seo-follow-body"
        onFocus={(event) => {
          const [body, control] = [event.currentTarget, event.target];
          requestAnimationFrame(() => {
            const [room, one] = [body.getBoundingClientRect(), control.getBoundingClientRect()];
            body.scrollTop += Math.min(0, one.top - 4 - room.top) || Math.max(0, one.bottom + 4 - room.bottom);
          });
        }}
      >
        <h4 id={titleId} className="seo-follow-title">
          {groups.length === 0 ? 'Nothing to follow on your site' : email ? 'Follow an email on your site' : 'Follow profiles on your site'}
        </h4>
        {groups.length === 0 && (
          // Followed, with nothing to follow now: why, and the way out.
          <section className="seo-follow-group">
            <p className="seo-follow-where">
              {email
                ? 'Your site has no email link now.'
                : unread
                  ? 'Visitors see no links on your site now: your home page may be unpublished.'
                  : `None of your site's links can be a profile now: links to this site, a network's home page and email links never are.`}
            </p>
            <Btn variant="soft" size={24} onClick={() => follow(null)}>
              {props.unlink}
            </Btn>
          </section>
        )}
        {groups.map((source) => (
          <section key={source} className="seo-follow-group">
            <p className="seo-follow-where" id={`${titleId}-${source}`}>
              On {placeWords([source]).toLowerCase()}
            </p>
            {email ? (
              <div className="seo-follow-emails" role="group" aria-labelledby={`${titleId}-${source}`}>
                {emails
                  .filter((one) => one.source === source)
                  .map((one) => (
                    <Btn key={`${one.uuid}:${one.prop}`} variant="soft" size={24} onClick={() => follow({ source: one.source, uuid: one.uuid, prop: one.prop })}>
                      Follow {one.email}
                    </Btn>
                  ))}
              </div>
            ) : (
              <div className="seo-check-rows" role="group" aria-labelledby={`${titleId}-${source}`}>
                {choices
                  .filter((one) => one.source === source)
                  .map((one) => (
                    <Text as="label" size="2" key={one.key} className="seo-check-row">
                      <Checkbox
                        checked={ticks.includes(one.key)}
                        onCheckedChange={(on) => setTicks(on === true ? [...ticks, one.key] : ticks.filter((key) => key !== one.key))}
                      />
                      <span dir="auto">{shortUrl(one.url)}</span>
                    </Text>
                  ))}
              </div>
            )}
          </section>
        ))}
      </div>
      {!email && groups.length > 0 && (
        <Btn variant="soft" size={24} disabled={!ticks.length} onClick={() => follow(followProfiles(props.components, ticks, current))}>
          {ticks.length ? `Follow ${ticks.length} ${ticks.length === 1 ? 'link' : 'links'}` : 'Follow the ticked links'}
        </Btn>
      )}
      {groups.length > 0 && <p className="seo-follow-note">{email ? 'The email follows the link when it changes.' : 'Only ticked links are your profiles. Links to this site and email links never are.'}</p>}
    </Popover.Content>
  );
}

/**
 * Profiles or email: typed, or following a component's links. A followed
 * value is drawn as any linked value: a box with its source and what it
 * gives now, which opens the follow menu again, and an Unlink button.
 * Unlinked, the link button beside the label opens the menu; linked, the
 * box alone does, and gets the focus back.
 */
function FollowField(props: {
  kind: 'same_as' | 'email';
  path: string;
  label: string;
  /** What a followed value that gives nothing says. */
  empty: string;
  /** Typed text not yet committed: the line about the saved value goes. */
  held?: boolean;
  typed(field: FieldParts & { describedBy?: string }): ReactElement;
}) {
  const { state, dispatch } = useApp();
  const server = state.server!;
  const identity = state.edits.site.identity;
  const components = server.publisher ?? [];
  const followable = useFollowable(props.kind);
  const linked = identity.links?.[props.kind];
  const [open, setOpen] = useState(false);
  const [padding, setPadding] = useState({ top: 8, bottom: 8 });
  const fieldId = useRef('');
  const tagId = useId();
  const valueId = useId();
  // Set by a follow or an unlink: the control drawn next takes the focus,
  // once React has drawn it (the typed control and the box swap places).
  const refocus = useRef(false);
  const anchor = useRef({
    getBoundingClientRect: () => {
      const control = document.getElementById(fieldId.current);
      return (control?.closest('.seo-linked') ?? control)?.getBoundingClientRect() ?? new DOMRect();
    },
  });
  useEffect(() => {
    if (refocus.current) {
      refocus.current = false;
      document.getElementById(fieldId.current)?.focus();
    }
  }, [linked]);
  const email = props.kind === 'email';
  const now = shipped(identity, components);
  const values = email ? [now.email].filter(Boolean) : now.same_as;
  const setLink = (value: unknown) => {
    const { [props.kind]: _gone, ...rest } = identity.links ?? {};
    refocus.current = true;
    dispatch({
      type: 'edit',
      scope: 'site',
      path: 'identity.links',
      value: value ? { ...rest, [props.kind]: value } : rest,
    });
  };
  const toggle = (next: boolean) => {
    if (next) {
      // The field at the top of the view, so the menu hangs below it, clear
      // of the dialog's header and of the save bar.
      // In a short frame there is no room between them: the menu may cover
      // the save bar and the header, never the field it hangs from, and
      // opens on the side of the field with more room.
      reveal(document.getElementById(fieldId.current)?.closest('.seo-field'), 'start');
      const header = document.querySelector('.seo-header')?.getBoundingClientRect().bottom ?? 0;
      const bar = document.querySelector('.seo-bar')?.getBoundingClientRect();
      const below = anchor.current.getBoundingClientRect().bottom;
      const clear = bar ? Math.max(8, window.innerHeight - bar.top + 8) : 8;
      const short = window.innerHeight - clear - below < 160;
      setPadding({ top: short ? 8 : header + 8, bottom: short ? 8 : clear });
    }
    setOpen(next);
  };
  return (
    <Popover.Root open={open} onOpenChange={toggle}>
      <Field
        scope="site"
        path={props.path}
        also={[`identity.links.${props.kind}`]}
        label={props.label}
        held={props.held}
        noReset={!!linked || undefined}
        link={
          followable.length && !linked ? (
            <Popover.Trigger>
              <IconBtn label={email ? 'Follow an email link' : 'Follow profile links'} tip="Follow links on your site">
                <Link2Icon aria-hidden />
              </IconBtn>
            </Popover.Trigger>
          ) : undefined
        }
      >
        {(field) => {
          fieldId.current = field.id;
          if (!linked) {
            return props.typed(field);
          }
          const box = (
            <button
              id={field.id}
              type="button"
              className="seo-linked-box"
              data-lines={values.length > 1 ? 3 : undefined}
              data-x={!field.disabled || undefined}
              aria-labelledby={field.labelId}
              // Where it comes from and what it gives now are heard too.
              aria-describedby={[tagId, valueId, field.describedBy].filter(Boolean).join(' ')}
              disabled={field.disabled}
            >
              <span className="seo-linked-tag">
                <Link2Icon aria-hidden />
                <span id={tagId} className="seo-linked-leaf">
                  {followedSource(linked)}
                </span>
              </span>
              <span id={valueId} className="seo-linked-value" data-state={values.length ? 'ok' : 'empty'} data-list={values.length > 1 || undefined}>
                {/* One per line, as typed ones; heard as one comma-joined list. */}
                {values.length
                  ? [
                      ...values.map((value) => (
                        <span key={value} dir="auto" aria-hidden="true">
                          {shortUrl(value)}
                        </span>
                      )),
                      <span key="heard" className="seo-visually-hidden">
                        {values.map(shortUrl).join(', ')}
                      </span>,
                    ]
                  : props.empty}
              </span>
            </button>
          );
          return (
            <div className="seo-linked" data-look={values.length ? 'linked' : 'broken'}>
              {field.disabled ? box : <Popover.Trigger>{box}</Popover.Trigger>}
              {!field.disabled && (
                <IconBtn label={`Unlink ${props.label}`} data-unlink="" onClick={() => setLink(undefined)}>
                  <Cross2Icon aria-hidden />
                </IconBtn>
              )}
            </div>
          );
        }}
      </Field>
      {/* The menu hangs from the field's control, at the column's start edge. */}
      <Popover.Anchor virtualRef={anchor} />
      {open && (
        <FollowMenu
          kind={props.kind}
          components={followable}
          current={linked}
          padding={padding}
          unlink={`Unlink ${props.label}`}
          onFollow={(value) => {
            setLink(value ?? undefined);
            setOpen(false);
          }}
        />
      )}
    </Popover.Root>
  );
}

/** Profiles: typed, one per line, or following a component's links. */
export function ProfilesField() {
  const { state, dispatch } = useApp();
  const identity = state.edits.site.identity;
  const profiles = useHeld(
    identity.same_as.join('\n'),
    (text) =>
      dispatch({
        type: 'edit',
        scope: 'site',
        path: 'identity.same_as',
        value: text
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean),
      }),
    true,
  );
  return (
    <FollowField
      kind="same_as"
      path="identity.same_as"
      label="Profiles"
      empty="No ticked link is there now"
      held={profiles.value !== identity.same_as.join('\n')}
      typed={(field) => (
        <textarea
          id={field.id}
          rows={2}
          spellCheck={false}
          className="seo-input"
          placeholder="One address per line"
          disabled={field.disabled}
          aria-invalid={field.invalid || undefined}
          aria-describedby={field.describedBy}
          {...profiles}
        />
      )}
    />
  );
}

/**
 * Business and contact: the kind of organization, its legal name, contact
 * details, address and hours, behind one row that summarises what is set.
 */
export function PublisherContact() {
  const { state, dispatch, openSheet } = useApp();
  const server = state.server!;
  const identity = state.edits.site.identity;
  const components = server.publisher ?? [];
  const edit = (path: string, value: unknown) => dispatch({ type: 'edit', scope: 'site', path, value });
  const business = isBusiness(identity, server.registry);
  const address = { ...EMPTY_ADDRESS, ...identity.address };
  const proposal = legalProposal(identity, components);
  const week = identity.opening_hours ? parseHours(identity.opening_hours) : null;
  const legalId = useRef('');
  const hoursId = useId();
  const countries = choicesOf({ codes: 'country' }, server.codes?.country ?? [], server.ui);
  // What is set, most telling first: "Store · Tampere · Mon–Fri"; past
  // three, the first two and a count.
  const set = [
    business && kindLabel(server.registry, identity.subtype!),
    address.locality || (Object.values(address).some(Boolean) && 'Address'),
    business && week && hoursLine(week).replace(/,? .*$/, ''),
    identity.legal_name && 'Legal name',
    (identity.email || identity.links?.email) && 'Email',
    identity.telephone && 'Phone',
  ].filter((one): one is string => !!one);
  // Each part isolated for text direction: a city in a right-to-left
  // script never carries the count across it.
  const parts = set.map((one) => `\u2068${one}\u2069`);
  const summary = !set.length ? 'Not set' : set.length <= 3 ? parts.join(' · ') : `${parts.slice(0, 2).join(' · ')} · ${set.length - 2} more`;
  const text = (path: string, label: string, value: string, options: { type?: string; autoComplete?: string } = {}) => (
    <Field scope="site" path={path} label={label}>
      {(field) => (
        <input
          id={field.id}
          className="seo-input"
          type={options.type ?? 'text'}
          dir="auto"
          autoComplete={options.autoComplete ?? 'off'}
          value={value}
          disabled={field.disabled}
          aria-invalid={field.invalid || undefined}
          aria-describedby={field.describedBy}
          onChange={(event) => edit(path, event.target.value)}
        />
      )}
    </Field>
  );
  const part = (key: keyof Address, label: string, autoComplete: string) => text(`identity.address.${key}`, label, address[key], { autoComplete });
  return (
    <List>
      <Disclosure label="Business and contact" summary={summary}>
        <div className="seo-row-field seo-publisher-details">
          <PublisherKind />
          <Field
            scope="site"
            path="identity.legal_name"
            label="Legal name"
            note={
              proposal ? (
                <>
                  A line on {proposal.where} says “<bdi>{proposal.name}</bdi>”{' '}
                  <Btn
                    variant="ghost"
                    size={24}
                    aria-label={`Use “${proposal.name}” as the legal name`}
                    onClick={() => {
                      edit('identity.legal_name', proposal.name);
                      // The button goes with the proposal: focus goes to the name it set.
                      focusSoon(legalId.current);
                    }}
                  >
                    Use it
                  </Btn>
                </>
              ) : undefined
            }
          >
            {(field) => {
              legalId.current = field.id;
              return (
                <input
                  id={field.id}
                  className="seo-input"
                  dir="auto"
                  value={identity.legal_name ?? ''}
                  disabled={field.disabled}
                  aria-invalid={field.invalid || undefined}
                  aria-describedby={field.describedBy}
                  onChange={(event) => edit('identity.legal_name', event.target.value)}
                />
              );
            }}
          </Field>
          <FollowField
            kind="email"
            path="identity.email"
            label="Email"
            empty="The email link is not there now"
            typed={(field) => (
              <input
                id={field.id}
                className="seo-input"
                type="email"
                autoComplete="off"
                value={identity.email ?? ''}
                disabled={field.disabled}
                aria-invalid={field.invalid || undefined}
                aria-describedby={field.describedBy}
                onChange={(event) => edit('identity.email', event.target.value)}
              />
            )}
          />
          {text('identity.telephone', 'Phone', identity.telephone ?? '', {
            type: 'tel',
          })}
          <fieldset className="seo-address" aria-describedby={business && !addressComplete(identity.address) ? 'seo-address-why' : undefined}>
            {/* The fields read as an address: the group is named for assistive technology. */}
            <legend className="seo-visually-hidden">Address</legend>
            {part('street', 'Street address', 'street-address')}
            <div className="seo-pair" data-even="">
              {part('postal_code', 'Postal code', 'postal-code')}
              {part('locality', 'City', 'address-level2')}
            </div>
            {part('region', 'Region', 'address-level1')}
            <Field scope="site" path="identity.address.country" label="Country">
              {(field) => (
                <Picker
                  id={field.id}
                  describedBy={field.describedBy}
                  invalid={field.invalid}
                  disabled={field.disabled}
                  value={address.country}
                  set={(value) => edit('identity.address.country', value ?? '')}
                  onKeyDown={() => {}}
                  label="Country"
                  noun="country"
                  choices={countries}
                  suggested={server.site.country ? [server.site.country] : undefined}
                />
              )}
            </Field>
            {business && !addressComplete(identity.address) && (
              <p id="seo-address-why" className="seo-quiet">
                A local business shows its details with the address customers visit. No such address? Choose “Not a local business” as the kind.
              </p>
            )}
          </fieldset>
          {business && (
            <Field scope="site" path="identity.opening_hours" label="Opening hours">
              {(field) => (
                <button
                  id={field.id}
                  type="button"
                  className="seo-group-box"
                  // Named by its label, then what it reads.
                  aria-labelledby={`${field.labelId} ${hoursId}`}
                  aria-describedby={field.describedBy}
                  disabled={field.disabled}
                  onClick={() =>
                    openSheet({
                      kind: 'hours',
                      path: 'identity.opening_hours',
                      label: 'Opening hours',
                      scope: 'site',
                    })
                  }
                >
                  <span id={hoursId} className={week ? undefined : 'seo-muted'}>
                    {week ? hoursLine(week) : 'Not set'}
                  </span>
                  <ChevronRightIcon aria-hidden />
                </button>
              )}
            </Field>
          )}
        </div>
      </Disclosure>
    </List>
  );
}

/** A kind of business, capitalised as a choice reads: "Store". */
const kindLabel = (registry: Parameters<typeof kindName>[0], kind: string) =>
  kind === 'LocalBusiness' ? 'Other local business' : `${kindName(registry, kind).charAt(0).toUpperCase()}${kindName(registry, kind).slice(1)}`;

/** What kind of organization: none in particular, or a kind of local business. */
function PublisherKind() {
  const { state, dispatch } = useApp();
  const server = state.server!;
  const identity = state.edits.site.identity;
  const kinds = businessKinds(server.registry);
  const business = isBusiness(identity, server.registry);
  return (
    <Field scope="site" path="identity.subtype" label="Kind">
      {(field) => (
        <Select.Root
          value={business ? identity.subtype : 'Organization'}
          disabled={field.disabled}
          onValueChange={(value) =>
            dispatch({
              type: 'edit',
              scope: 'site',
              path: 'identity.subtype',
              value,
            })
          }
        >
          <Select.Trigger id={field.id} className="seo-select-box" aria-describedby={field.describedBy} />
          <Select.Content position="popper" className="seo-select-content seo-select-fit">
            <Select.Item value="Organization">Not a local business</Select.Item>
            <Select.Separator />
            {kinds.map((kind) => (
              <Select.Item key={kind} value={kind}>
                {kindLabel(server.registry, kind)}
              </Select.Item>
            ))}
          </Select.Content>
        </Select.Root>
      )}
    </Field>
  );
}

/** What the publisher is about: one or two sentences. */
export function PublisherAbout() {
  const { state, dispatch } = useApp();
  const identity = state.edits.site.identity;
  return (
    <Field scope="site" path="identity.description" label="About" hint="One or two sentences on what the site offers and who it's for. The home page uses it when it has no description of its own.">
      {(field) => (
        <textarea
          id={field.id}
          rows={2}
          className="seo-input"
          dir="auto"
          value={identity.description ?? ''}
          disabled={field.disabled}
          aria-invalid={field.invalid || undefined}
          aria-describedby={field.describedBy}
          onChange={(event) =>
            dispatch({
              type: 'edit',
              scope: 'site',
              path: 'identity.description',
              value: event.target.value,
            })
          }
        />
      )}
    </Field>
  );
}

/** The website's own name, when it is not who runs it: beside its other names. */
export function PublisherSiteName(props: { name: string }) {
  const { state, dispatch } = useApp();
  const identity = state.edits.site.identity;
  return (
    <Field
      scope="site"
      path="identity.site_name"
      label="Site name"
      source={(identity.site_name ?? '') === '' ? 'Same as the name' : undefined}
      hint="The website's own name, when it differs from who runs it."
    >
      {(field) => (
        <input
          id={field.id}
          className="seo-input"
          dir="auto"
          value={identity.site_name ?? ''}
          placeholder={props.name}
          disabled={field.disabled}
          aria-invalid={field.invalid || undefined}
          aria-describedby={field.describedBy}
          onChange={(event) =>
            dispatch({
              type: 'edit',
              scope: 'site',
              path: 'identity.site_name',
              value: event.target.value,
            })
          }
        />
      )}
    </Field>
  );
}

/**
 * The logo the publisher ships, with its size: its own, else, for an
 * organization, the theme's. A person's image is never the theme's logo.
 */
export function useShippedLogo(): {
  src?: string;
  size: { width: number; height: number } | null;
} {
  const { state } = useApp();
  const server = state.server!;
  const identity = state.edits.site.identity;
  if (identity.logo) {
    const image = PICKED[identity.logo] ?? server.media[identity.logo];
    return {
      src: image?.thumb,
      size: image ? { width: image.width ?? 0, height: image.height ?? 0 } : null,
    };
  }
  const theme = identity.kind === 'person' ? undefined : server.share?.theme_logo;
  const size = server.share?.theme_logo_size;
  return theme ? { src: theme, size: { width: size?.[0] ?? 0, height: size?.[1] ?? 0 } } : { size: null };
}
