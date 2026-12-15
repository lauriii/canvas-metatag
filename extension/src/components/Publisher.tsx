import { ChevronRightIcon } from '@radix-ui/react-icons';
import { Popover, Select } from '@radix-ui/themes';
import { type ReactNode, useId, useRef, useState } from 'react';

import { useApp } from '../App';
import { QUIET, lineName, verdictText } from '../checks';
import { choicesOf, hoursLine, parseHours } from '../controls';
import { featureLabel } from '../model';
import {
  addressComplete,
  addressLine,
  businessKinds,
  isBusiness,
  kindName,
  legalProposal,
  linksSentence,
  profilesOffer,
  publisherSentence,
  publisherVerdicts,
  shortUrl,
  siteEmail,
} from '../publisher';
import type { Address, Verdict } from '../types';
import { Picker } from './Controls';
import { Field, useHeld } from './Field';
import { PICKED } from './MediaPicker';
import { Disclosure, List } from './SettingsList';
import { Btn } from './ui';

const EMPTY_ADDRESS: Address = {
  street: '',
  postal_code: '',
  locality: '',
  region: '',
  country: '',
};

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

/** The site's links, for Site's suggestions: none for who can't change Site, as in Checks. */
export function useSiteLinks() {
  const server = useApp().state.server!;
  return server.can.site ? (server.publisher ?? []) : [];
}

/**
 * Profiles: typed, one per line. While it holds no text, it names the
 * profiles the site links and offers to type them in (site-seo "Empty
 * Profiles and Email offer what the site links").
 */
export function ProfilesField() {
  const { state, dispatch } = useApp();
  const identity = state.edits.site.identity;
  const links = useSiteLinks();
  const set = (value: string[]) => dispatch({ type: 'edit', scope: 'site', path: 'identity.same_as', value });
  const saved = identity.same_as.join('\n');
  const profiles = useHeld(
    saved,
    (text) =>
      set(
        text
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean),
      ),
    true,
  );
  // The textarea's own text, held first: an address half typed is text.
  const offer = profiles.value.trim() === '' ? profilesOffer(links) : null;
  const fix = offer?.fix;
  return (
    <Field
      scope="site"
      path="identity.same_as"
      label="Profiles"
      note={offer?.sentence}
      // Text being typed: what Checks say of the saved profiles waits.
      holding={profiles.value !== saved}
      use={
        fix
          ? {
              label: fix.label,
              onUse: () => {
                // Erased text is committed first, then replaced.
                profiles.onBlur();
                set(fix.value);
              },
            }
          : undefined
      }
    >
      {(field) => (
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
    </Field>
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
  const links = useSiteLinks();
  const edit = (path: string, value: unknown) => dispatch({ type: 'edit', scope: 'site', path, value });
  const business = isBusiness(identity, server.registry);
  const address = { ...EMPTY_ADDRESS, ...identity.address };
  const proposal = legalProposal(identity, links);
  const week = identity.opening_hours ? parseHours(identity.opening_hours) : null;
  const email = identity.email ? null : siteEmail(links);
  const hoursId = useId();
  const countries = choicesOf({ codes: 'country' }, server.codes?.country ?? [], server.ui);
  // What is set, most telling first: "Store · Tampere · Mon–Fri"; past
  // three, the first two and a count.
  const set = [
    business && kindLabel(server.registry, identity.subtype!),
    address.locality || (Object.values(address).some(Boolean) && 'Address'),
    business && week && hoursLine(week).replace(/,? .*$/, ''),
    identity.legal_name && 'Legal name',
    identity.email && 'Email',
    identity.telephone && 'Phone',
  ].filter((one): one is string => !!one);
  // Each part isolated for text direction: a city in a right-to-left
  // script never carries the count across it.
  const parts = set.map((one) => `\u2068${one}\u2069`);
  const summary = !set.length ? 'Not set' : set.length <= 3 ? parts.join(' · ') : `${parts.slice(0, 2).join(' · ')} · ${set.length - 2} more`;
  // A text field; with `suggest`, a note says what the site has, with "Use it".
  const text = (path: string, label: string, value: string, options: { type?: string; autoComplete?: string; suggest?: { sentence: ReactNode; value: string } | null } = {}) => (
    <Field
      scope="site"
      path={path}
      label={label}
      note={options.suggest?.sentence}
      use={options.suggest ? { label: 'Use it', onUse: () => edit(path, options.suggest!.value) } : undefined}
    >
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
          {text('identity.legal_name', 'Legal name', identity.legal_name ?? '', {
            suggest: proposal && {
              sentence: (
                <>
                  A line on {proposal.where} says “<bdi>{proposal.name}</bdi>”.
                </>
              ),
              value: proposal.name,
            },
          })}
          {text('identity.email', 'Email', identity.email ?? '', {
            type: 'email',
            suggest: email && { sentence: `${linksSentence([email])}.`, value: email.url },
          })}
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
