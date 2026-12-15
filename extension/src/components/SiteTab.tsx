import { SegmentedControl, Select } from '@radix-ui/themes';
import { Fragment, useEffect, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { useApp } from '../App';
import { codesAddedWords, newCodes, readCode } from '../paste';
import { MAX_CODES } from '../tags';
import { List, NavRow } from './SettingsList';
import { Btn } from './ui';
import { identityGaps } from '../checks';
import { siteProfiles } from '../publisher';
import { aiOffText, andList, currencyChoices, originNote, ownEndingNote, placesText, siteTexts, writtenRows } from '../model';
import { detailLabel } from '../custom/project';
import type { SearchFeatures } from '../types';
import { Field, useHeld } from './Field';
import { Thumb } from './MediaPicker';
import { HomePageRow } from './HomePage';
import { ProfilesField, PublisherAbout, PublisherContact, PublisherReadback,
  PublisherVerdicts, PublisherSiteName, useShippedLogo, useSiteLinks } from './Publisher';
import { Sharing } from './Sharing';
import { Stage } from './Previews';
import { Visibility } from './SearchTab';
import { TitleField } from './Value';
import { InfoTip, reveal } from './ui';

const SEPARATORS = ['|', '·', '–', '—'];
/** What a screen reader says for each: punctuation is often skipped. */
const SEPARATOR_NAMES: Record<string, string> = {
  '|': 'Vertical bar',
  '·': 'Middle dot',
  '–': 'En dash',
  '—': 'Em dash',
};

const GAPS: Record<string, string> = {
  'identity.name': 'Add a name',
  'identity.logo': 'Add a logo',
  'identity.same_as': 'Add a profile link',
};

const host = (url: string) => {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
};

/** An address that wraps only after a dot or a slash, never at its hyphen. */
const breakable = (text: string) =>
  text.split(/(?<=[./ ])/).map((part, index) => (
    <Fragment key={index}>
      {index > 0 && <wbr />}
      <span className="seo-nowrap">{part}</span>
    </Fragment>
  ));

/**
 * Verification codes, then the site's other tags (site-seo "Verification
 * codes are part of the identity"). Codes save with Site's Save.
 */
function Services() {
  const { state, dispatch, openSheet, locked } = useApp();
  const server = state.server!;
  const policy = server.tag_policy;
  const codes = state.edits.site.identity.verification ?? [];
  const [text, setText] = useState('');
  const [bare, setBare] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // What a paste added besides, in a quiet line: never a red error.
  const [note, setNote] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const picker = useRef<HTMLDivElement>(null);
  const pickId = useId();
  const set = (next: { name: string; code: string }[]) => dispatch({ type: 'edit', scope: 'site', path: 'identity.verification', value: next });
  // A code removed by keyboard: focus goes to the next code's Remove, or to
  // the input when none is left.
  const remove = (index: number) => {
    flushSync(() => set(codes.filter((_, at) => at !== index)));
    (list.current?.querySelectorAll<HTMLElement>('button')[index] ?? input.current)?.focus();
  };
  // "Which tag is this code for?" in sight, clear of the save bar.
  useEffect(() => {
    if (bare !== null) reveal(picker.current);
  }, [bare]);
  // A note or an error is about the last paste: saved or discarded, it goes.
  useEffect(() => {
    if (!state.siteDirty) {
      setNote(null);
      setError(null);
    }
  }, [state.siteDirty]);
  // Every new code that fits is added; what was not is said, never dropped
  // without a word. A code already listed is not added twice.
  const add = (found: { name: string; code: string }[], other = 0) => {
    const { fresh, already } = newCodes(codes, found);
    const fit = fresh.slice(0, MAX_CODES - codes.length);
    if (fit.length) set([...codes, ...fit]);
    setText('');
    setBare(null);
    setError(fit.length < fresh.length ? `Use at most ${MAX_CODES} codes.` : null);
    setNote(codesAddedWords(fit.length, already, other));
    requestAnimationFrame(() => input.current?.focus());
  };
  const read = (pasted: string) => {
    if (!policy || !pasted.trim()) return;
    setNote(null);
    if (codes.length >= MAX_CODES) {
      setError(`Use at most ${MAX_CODES} codes.`);
      return;
    }
    const found = readCode(pasted, policy);
    if (found.kind === 'error') {
      setError(found.error);
    } else if (found.kind === 'tags') {
      add(found.codes, found.other);
    } else {
      setError(null);
      setBare(found.code);
    }
  };
  const tags = writtenRows(state.edits.site.values).length;
  const more = policy?.verification_more ?? [];
  return (
    <>
      {codes.length > 0 && (
        <ul className="seo-codes" aria-label="Verification codes" ref={list}>
          {codes.map((row, index) => (
            <li key={`${row.name}-${index}`} className="seo-code-row">
              <span>
                <code>{row.name}</code>
                <span className="seo-code-value">{row.code}</span>
              </span>
              {!locked.site && (
                <Btn variant="ghost" aria-label={`Remove ${row.name} code ${row.code}`} onClick={() => remove(index)}>
                  Remove
                </Btn>
              )}
            </li>
          ))}
        </ul>
      )}
      {locked.site ? (
        <p className="seo-quiet">Only people who administer SEO site settings can add codes.</p>
      ) : (
        <Field scope="site" path="identity.verification" label="Paste a verification tag or code" error={error ?? undefined} note={note ?? undefined} noReset>
          {(field) => (
            <input
              ref={input}
              id={field.id}
              className="seo-input"
              spellCheck={false}
              autoComplete="off"
              placeholder={'<meta name="…" content="…">'}
              value={text}
              aria-invalid={field.invalid || undefined}
              aria-describedby={field.describedBy}
              onChange={(event) => {
                setText(event.target.value);
                setError(null);
                setNote(null);
                // The question was about the code that was there: changed or
                // cleared, it goes until the new text is read.
                setBare(null);
              }}
              // A paste is read at once, a tag or a bare code alike; typed
              // text when Enter is pressed or focus leaves.
              onPaste={(event) => {
                const pasted = event.clipboardData.getData('text');
                event.preventDefault();
                setText(pasted);
                read(pasted);
              }}
              onBlur={(event) => {
                if (bare === null && !event.relatedTarget?.closest('[data-radix-popper-content-wrapper]')) read(text);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  read(text);
                }
              }}
            />
          )}
        </Field>
      )}
      {bare !== null && policy && (
        <div className="seo-field" role="group" aria-labelledby={pickId} ref={picker}>
          <div className="seo-label-row">
            <span id={pickId} className="seo-label">Which tag is this code for?</span>
          </div>
          <Select.Root onValueChange={(name) => add([{ name, code: bare }])}>
            <Select.Trigger className="seo-select-box" aria-labelledby={pickId} placeholder="Choose a tag" />
            <Select.Content position="popper" className="seo-select-content seo-select-fit">
              {policy.verification.filter((name) => !more.includes(name)).map((name) => (
                <Select.Item key={name} value={name}>
                  {name}
                </Select.Item>
              ))}
              {more.length > 0 && (
                <Select.Group>
                  <Select.Separator />
                  <Select.Label>More</Select.Label>
                  {more.map((name) => (
                    <Select.Item key={name} value={name}>
                      {name}
                    </Select.Item>
                  ))}
                </Select.Group>
              )}
            </Select.Content>
          </Select.Root>
        </div>
      )}
      <List>
        <NavRow label="Other tags" value={tags ? String(tags) : 'None'} onClick={() => openSheet({ kind: 'tags', scope: 'site' })} />
      </List>
    </>
  );
}

/** Who runs the site, and what every page starts from. One calm scroll. */
export function SiteView() {
  const { state, dispatch, view, openSheet } = useApp();
  const server = state.server!;
  const { identity } = state.edits.site;
  // Details added to the organization by hand (Output › Add details): found here too.
  const added = (() => {
    try {
      const data: unknown = JSON.parse(state.edits.site.values.schema?.extend?.['#identity'] ?? '');
      return data !== null && typeof data === 'object' && !Array.isArray(data) ? Object.keys(data).filter((key) => !key.startsWith('@')) : [];
    } catch {
      return [];
    }
  })();
  const edit = (path: string, value: unknown) =>
    dispatch({ type: 'edit', scope: 'site', path, value });
  // A missing profile is Profiles' to say while it offers the site's.
  const offered = siteProfiles(useSiteLinks()).length > 0;
  const gaps = identityGaps(state.edits.site, view?.facts.identity?.value ?? '', !!server.share?.theme_logo).filter((gap) => !(offered && gap.field === 'identity.same_as'));
  const ai = server.capabilities.ai;
  const currencies = currencyChoices(server.ui, [state.edits.site.currency, server.site.currency]);
  const name = identity.name.trim() || view?.facts.identity?.value || '';
  const otherNames = useHeld(
    (identity.alternate_names ?? []).join('\n'),
    (text) =>
      edit(
        'identity.alternate_names',
        text
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean),
      ),
    true,
  );
  const logo = useShippedLogo();
  const separators = SEPARATORS.includes(identity.separator)
    ? SEPARATORS
    : [...SEPARATORS, identity.separator].filter(Boolean);
  // A home page titled by the site shows no ending: the example is another page's.
  const exampleName = view?.texts.home ? 'About us' : view?.facts.title?.value || 'About us';
  const example = view ? siteTexts(state, view, exampleName).title : '';
  const ownEnding = view ? ownEndingNote(server.target, view.source('title_end')) : '';

  return (
    <>
      <Stage
        caption={
          <>
            <span>Publisher</span>
            {server.can.site && gaps.length > 0 && (
              <span data-warn="">· {GAPS[gaps[0].field]}</span>
            )}
          </>
        }
        buttons={
          <InfoTip
            label="About the publisher"
            text="Who publishes this site. Every page's structured data names it, and search engines use it to connect your pages, logo and profiles."
          />
        }
      >
        <div className="seo-publisher">
          <Thumb src={logo.src} />
          <div>
            <PublisherReadback
              name={name}
              host={
                <>
                  {breakable(host(server.origin.url))}
                  {/* Said where the address shows, while it is the one asked. */}
                  {server.origin.source === 'request' && <InfoTip label="About the public address" text={originNote(server.origin.source)} size={24} />}
                </>
              }
            />
          </div>
        </div>
        <PublisherVerdicts name={name} logo={logo.size} />
      </Stage>

      <HomePageRow />

      <h3 className="seo-group-title">Identity</h3>
      <Field scope="site" path="identity.kind" label="Represents" group inline>
        {(field) => (
          <SegmentedControl.Root
            size="2"
            className="seo-segmented"
            role="radiogroup"
            aria-labelledby={field.labelId}
            value={identity.kind}
            disabled={field.disabled}
            onValueChange={(kind) => kind && edit('identity.kind', kind)}
          >
            <SegmentedControl.Item value="organization">
              Organization
            </SegmentedControl.Item>
            <SegmentedControl.Item value="person">Person</SegmentedControl.Item>
          </SegmentedControl.Root>
        )}
      </Field>
      <Field
        scope="site"
        path="identity.name"
        label="Name"
        source={identity.name === '' ? 'From the site name' : undefined}
      >
        {(field) => (
          <input
            id={field.id}
            className="seo-input"
            dir="auto"
            value={identity.name}
            placeholder={view?.facts.identity?.value}
            disabled={field.disabled}
            aria-invalid={field.invalid || undefined}
            aria-describedby={field.describedBy}
            onChange={(event) => edit('identity.name', event.target.value)}
          />
        )}
      </Field>
      <PublisherAbout />
      <ProfilesField />
      <Field scope="site" path="identity.alternate_names" label="Other names" note="Shorter or older names people search for, best first.">
        {(field) => (
          <textarea
            id={field.id}
            rows={1}
            className="seo-input"
            dir="auto"
            placeholder="One name per line"
            disabled={field.disabled}
            aria-invalid={field.invalid || undefined}
            aria-describedby={field.describedBy}
            {...otherNames}
          />
        )}
      </Field>
      <PublisherSiteName name={name} />
      {identity.kind === 'organization' && <PublisherContact />}
      {added.length > 0 && (
        <p className="seo-site-added">
          <button type="button" className="seo-link-btn" onClick={() => openSheet({ kind: 'custom', node: '#identity' })}>
            Added details
          </button>
          : {andList(added.map((key) => detailLabel(key, server.search_features as SearchFeatures)))}
        </p>
      )}

      <h3 className="seo-group-title">Titles</h3>
      <TitleField
        scope="site"
        note={
          view && (
            <>
              {/* An item that sets its own ending shows another: the
                  example is what the site's ending would give. */}
              {ownEnding && !view.texts.home ? "With the site's ending" : `For ${exampleName}`}:{' '}
              <span className="seo-guide-example">{example}</span>
              {ownEnding && ` · ${ownEnding}`}
            </>
          )
        }
      />
      <Field
        scope="site"
        path="identity.separator"
        label="Separator"
        group
        inline
      >
        {(field) => (
          <SegmentedControl.Root
            size="2"
            className="seo-segmented"
            data-glyphs=""
            role="radiogroup"
            aria-labelledby={field.labelId}
            value={identity.separator}
            disabled={field.disabled}
            onValueChange={(value) =>
              value && edit('identity.separator', value)
            }
          >
            {separators.map((separator) => (
              <SegmentedControl.Item
                key={separator}
                value={separator}
                aria-label={SEPARATOR_NAMES[separator] ?? separator}
              >
                {separator}
              </SegmentedControl.Item>
            ))}
          </SegmentedControl.Root>
        )}
      </Field>

      <Sharing />

      <h3 className="seo-group-title">Prices</h3>
      <Field
        scope="site"
        path="currency"
        label="Currency"
        fallback="Not set"
        note={
          state.effect?.count
            ? `Goes live on ${placesText(state.effect)}. ${state.effect.count === 1 ? 'Its merchant listing' : 'Their merchant listings'} may change.`
            : "Used for every price that doesn't name its own."
        }
      >
        {(field) => (
          <Select.Root
            value={state.edits.site.currency || 'none'}
            disabled={field.disabled}
            onValueChange={(value) => {
              edit('currency', value === 'none' ? '' : value);
              // The bar comes with the change: the field stays in sight above it.
              requestAnimationFrame(() => reveal(document.getElementById(field.id)?.closest<HTMLElement>('.seo-field') ?? null));
            }}
          >
            <Select.Trigger id={field.id} className="seo-select-box" aria-describedby={field.describedBy} />
            <Select.Content position="popper" className="seo-select-content seo-select-fit">
              <Select.Item value="none">Not set</Select.Item>
              {currencies.common.map(([code, name]) => (
                <Select.Item key={code} value={code}>
                  {name}
                </Select.Item>
              ))}
              <Select.Separator />
              {currencies.rest.map(([code, name]) => (
                <Select.Item key={code} value={code}>
                  {name}
                </Select.Item>
              ))}
            </Select.Content>
          </Select.Root>
        )}
      </Field>

      <h3 className="seo-group-title">Visibility</h3>
      <Visibility scope="site" />

      <h3 className="seo-group-title">Services</h3>
      <Services />

      {server.can.site && ai && !ai.available && (
        <p className="seo-quiet">{aiOffText(ai.reason)}</p>
      )}
    </>
  );
}
