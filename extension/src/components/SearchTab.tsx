import { Select, Switch } from '@radix-ui/themes';
import { useEffect, useId, useRef, useState } from 'react';

import { useApp } from '../App';
import { counted, descriptionSource, foreignForm, homeNameSentence, leavingNameSentence, meter, setPath, wellFormed, writtenRows } from '../model';
import { AI_USE, AI_USE_FROM, aiUseNotYet, dayWords, isStopDate, today } from '../tags';
import type { Robots, Scope, SuggestField } from '../types';
import { Field, useHeld } from './Field';
import { SearchPreview } from './Previews';
import { Disclosure, List, NavRow, Row } from './SettingsList';
import { SuggestIcon, TextSuggest } from './Suggest';
import { InfoTip } from './ui';
import { TitleField, ValueField } from './Value';

const ADVANCED = [
  'robots.nofollow',
  'robots.nosnippet',
  'robots.max_snippet',
  'robots.max_image_preview',
  'robots.max_video_preview',
  'robots.noimageindex',
  'expires',
  'canonical',
  'robots.ai_answers',
  'robots.ai_training',
  'tags',
];

/** The AI use note, before and after the day it is read from (seo-dialog): what shows, and its ⓘ. */
export const aiUseNote = (day: string): { text: string; more: string } => ({
  text: aiUseNotYet(day) ? `One search engine reads these, from ${dayWords(AI_USE_FROM)}.` : 'One search engine reads these.',
  more: 'Turning text previews off also keeps a page out of AI answers in search. Opting out of AI training for every crawler belongs in robots.txt.',
});

/** AI answers' middle choice: in the search results of the engine the note names, nowhere else. */
export const OWN_ANSWERS = 'Search results only';

/** Video previews' seconds as stored: a whole number from 1 to 3600. */
export const videoSeconds = (typed: number): number => Math.min(3600, Math.max(1, Math.round(typed)));

/** What the dialog says when the seconds typed are not what is stored. */
export const videoSecondsSaid = (typed: number, seconds: number): string =>
  typed > 3600 ? 'Video previews: 3600 seconds, the most' : typed < 1 ? 'Video previews: 1 second, the least' : `Video previews: ${seconds} seconds`;

/** A summary in words: two parts, then how many more ("Availability, image, 5 more"). */
export const summaryWords = (parts: string[]): string =>
  parts.length === 0 ? 'Defaults' : parts.length > 2 ? `${parts.slice(0, 2).join(', ')}, ${parts.length - 2} more` : parts.join(', ');

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** What Advanced says is set, in its rows' order. */
export function advancedSummary(robots: Robots, extra: { canonical?: boolean; stop?: string | null; tags?: number } = {}): string[] {
  const limit = robots.max_snippet ?? -1;
  const previews = robots.nosnippet === true || limit === 0 ? 'off' : limit > 0 ? 'limited' : 'allowed';
  const image = robots.max_image_preview ?? 'standard';
  const video = robots.max_video_preview ?? -1;
  return [
    extra.canonical && 'Canonical set',
    robots.nofollow === true && 'Not following links',
    previews === 'off' && 'Text previews off',
    previews === 'limited' && `Up to ${limit} characters`,
    image === 'standard' && 'Standard image previews',
    image === 'none' && 'No image previews',
    video === 0 && 'Video: still image',
    video > 0 && `Video up to ${video} s`,
    robots.noimageindex === true && 'Hidden from image search',
    !!extra.stop && (extra.stop === 'linked' ? 'Stop date linked' : 'Stop date set'),
    robots.ai_answers === 'own' && 'AI answers in search results only',
    robots.ai_answers === 'deny' && 'No AI answers',
    robots.ai_training === 'deny' && 'No AI training',
    !!extra.tags && plural(extra.tags, 'other tag', 'other tags'),
  ].filter((part): part is string => typeof part === 'string');
}

/** "Stop showing after": a date and an optional time of day, typed. */
function StopInput(props: { id: string; describedBy?: string; invalid: boolean; disabled: boolean; value: string; set(text: string | undefined): void }) {
  const [date, time] = props.value.split('T');
  const commit = (nextDate: string, nextTime: string) =>
    props.set(nextDate ? (nextTime ? `${nextDate}T${nextTime}` : nextDate) : undefined);
  // Not a controlled input: a date being retyped (one part cleared) reads
  // as empty, and writing that back would clear every part. The stop date
  // and its time stay until the date is whole again, or all of it is
  // cleared; a change from elsewhere (Reset) is shown once focus is away.
  const dateInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const input = dateInput.current;
    if (input && input.value !== (date ?? '') && document.activeElement !== input) input.value = date ?? '';
  }, [date]);
  return (
    <span className="seo-stop">
      <input
        ref={dateInput}
        id={props.id}
        type="date"
        className="seo-input"
        defaultValue={date ?? ''}
        disabled={props.disabled}
        aria-invalid={props.invalid || undefined}
        aria-describedby={props.describedBy}
        onChange={(event) => {
          if (event.target.value === '' && event.target.validity.badInput) return;
          commit(event.target.value, time ?? '');
        }}
        onBlur={(event) => {
          // Left half typed: back to the stored date.
          if (event.target.validity.badInput) event.target.value = date ?? '';
        }}
      />
      {/* A time of day once there is a day: no empty box at rest. */}
      {date && (
        <input
          type="time"
          className="seo-input"
          aria-label="Stop showing after, time"
          value={time ?? ''}
          disabled={props.disabled}
          onChange={(event) => commit(date, event.target.value)}
        />
      )}
    </span>
  );
}

/** The robots directives in plain words: one switch, the rest behind "Advanced". */
export function Visibility(props: { scope: Scope }) {
  const { scope } = props;
  const { state, dispatch, view, issues, openSheet } = useApp();
  const server = state.server!;
  const target = server.target;
  const page = scope === 'target' && target?.scope === 'page';
  const template = scope === 'target' && target?.scope === 'template';
  const prefix = scope === 'site' ? 'values.' : '';
  const robots: Robots =
    (scope === 'site'
      ? state.edits.site.values.robots
      : view?.effective.robots) ?? {};
  const edit = (key: keyof Robots, value: unknown) =>
    dispatch({ type: 'edit', scope, path: `${prefix}robots.${key}`, value });

  const limit = robots.max_snippet ?? -1;
  const previews =
    robots.nosnippet === true || limit === 0
      ? 'off'
      : limit > 0
        ? 'limited'
        : 'allowed';
  const image = robots.max_image_preview ?? 'standard';
  const held = useHeld(limit > 0 ? String(limit) : '', (text) => {
    const number = Number(text);
    if (text.trim() !== '' && Number.isFinite(number)) {
      edit('max_snippet', Math.round(number));
    }
  });
  const canonical = useHeld(state.edits.target.canonical ?? '', (text) =>
    dispatch({ type: 'edit', scope: 'target', path: 'canonical', value: text }),
  );
  const canonicalSet = page && !!view?.effective.canonical?.trim();
  const video = robots.max_video_preview ?? -1;
  const videos = video === 0 ? 'still' : video > 0 ? 'limited' : 'allowed';
  const heldVideo = useHeld(video > 0 ? String(video) : '', (text) => {
    const number = Number(text);
    if (text.trim() !== '' && Number.isFinite(number)) {
      const seconds = videoSeconds(number);
      edit('max_video_preview', seconds);
      // A number out of range, or with a fraction, is said, never silent.
      if (seconds !== number) dispatch({ type: 'flash', flash: videoSecondsSaid(number, seconds) });
    }
  });
  const answers = robots.ai_answers ?? 'allow';
  const training = robots.ai_training ?? 'allow';
  const expires = scope === 'target' ? view?.effective.expires : undefined;
  const stop = expires && 'text' in expires && isStopDate(expires.text) ? expires.text : expires ? 'linked' : null;
  // A type's stop date links to a date field: none, no link button (a
  // stored link stays changeable).
  const stopLinkable = template && (stop === 'linked' || !!view?.lookup.sources.some((row) => row.kinds.includes('date')));
  // The site's other tags are in Services, not here.
  const tags = scope === 'target' ? writtenRows(state.edits.target).length : 0;
  const day = today(server.site.timezone);

  const summary = advancedSummary(robots, { canonical: canonicalSet, stop, tags });
  const flagged = issues.some(
    (issue) =>
      issue.severity !== 'info' &&
      ADVANCED.includes(issue.jump?.field.replace(/^values\./, '') ?? ''),
  );

  return (
    <List>
      <Row
        scope={scope}
        path={`${prefix}robots.noindex`}
        label="Show in search results"
        value={robots.noindex === true ? 'Off' : 'On'}
        second={
          robots.noindex === true && (
            <>
              Hidden · <code>noindex</code>
            </>
          )
        }
        control={(field) => (
          <Switch
            size="2"
            id={field.id}
            checked={robots.noindex !== true}
            disabled={field.disabled}
            aria-describedby={field.describedBy}
            onCheckedChange={(checked) => edit('noindex', !checked)}
          />
        )}
      />
      <Disclosure
        label="Advanced"
        summary={summaryWords(summary)}
        defaultOpen={summary.length > 0 || flagged}
      >
        <Row
          scope={scope}
          path={`${prefix}robots.nofollow`}
          label="Follow links"
          value={robots.nofollow === true ? 'Off' : 'On'}
          second={robots.nofollow === true && <code>nofollow</code>}
          control={(field) => (
            <Switch
              size="2"
              id={field.id}
              checked={robots.nofollow !== true}
              disabled={field.disabled}
              aria-describedby={field.describedBy}
              onCheckedChange={(checked) => edit('nofollow', !checked)}
            />
          )}
        />
        <Row
          scope={scope}
          path={`${prefix}robots.nosnippet`}
          also={[`${prefix}robots.max_snippet`]}
          label="Text previews"
          value={
            previews === 'limited'
              ? `Up to ${limit} characters`
              : previews[0].toUpperCase() + previews.slice(1)
          }
          second={
            previews === 'off' ? (
              <code>nosnippet</code>
            ) : previews === 'limited' ? (
              <code>max-snippet:{limit}</code>
            ) : undefined
          }
          onReset={() =>
            dispatch({
              type: 'apply',
              scope: 'target',
              values: setPath(
                setPath(state.edits.target, 'robots.nosnippet', undefined),
                'robots.max_snippet',
                undefined,
              ),
              undo: 'Reset',
              path: 'robots.nosnippet',
            })
          }
          control={(field) => (
            <>
              <Select.Root
                value={previews}
                disabled={field.disabled}
                onValueChange={(value) => {
                  edit('nosnippet', value === 'off');
                  if (value !== 'off') {
                    edit(
                      'max_snippet',
                      value === 'allowed' ? -1 : limit > 0 ? limit : 160,
                    );
                  }
                }}
              >
                <Select.Trigger
                  id={field.id}
                  className="seo-select-ghost"
                  aria-labelledby={field.labelId}
                  aria-describedby={field.describedBy}
                >
                  {/* The ellipsis belongs to the menu item only. */}
                  {previews[0].toUpperCase() + previews.slice(1)}
                </Select.Trigger>
                <Select.Content
                  position="popper"
                  align="end"
                  className="seo-select-content"
                >
                  <Select.Item value="allowed">Allowed</Select.Item>
                  <Select.Item value="limited">Limited…</Select.Item>
                  <Select.Item value="off">Off</Select.Item>
                </Select.Content>
              </Select.Root>
              {previews === 'limited' && (
                <input
                  className="seo-input"
                  data-size="sm"
                  type="number"
                  min={1}
                  max={1000}
                  aria-label="Characters"
                  aria-invalid={field.invalid || undefined}
                  disabled={field.disabled}
                  {...held}
                />
              )}
              {previews === 'limited' && (
                <span className="seo-unit" aria-hidden>
                  characters
                </span>
              )}
            </>
          )}
        />
        <Row
          scope={scope}
          path={`${prefix}robots.max_image_preview`}
          label="Image previews"
          value={image[0].toUpperCase() + image.slice(1)}
          second={
            image !== 'large' && <code>max-image-preview:{image}</code>
          }
          control={(field) => (
            <Select.Root
              value={image}
              disabled={field.disabled}
              onValueChange={(value) => edit('max_image_preview', value)}
            >
              <Select.Trigger
                id={field.id}
                className="seo-select-ghost"
                aria-labelledby={field.labelId}
                aria-describedby={field.describedBy}
              />
              <Select.Content
                position="popper"
                align="end"
                className="seo-select-content"
              >
                <Select.Item value="large">Large</Select.Item>
                <Select.Item value="standard">Standard</Select.Item>
                <Select.Item value="none">None</Select.Item>
              </Select.Content>
            </Select.Root>
          )}
        />
        <Row
          scope={scope}
          path={`${prefix}robots.max_video_preview`}
          label="Video previews"
          value={videos === 'limited' ? `Up to ${video} seconds` : videos === 'still' ? 'Still image' : 'Allowed'}
          second={videos !== 'allowed' && <code>max-video-preview:{video}</code>}
          control={(field) => (
            <>
              <Select.Root
                value={videos}
                disabled={field.disabled}
                onValueChange={(value) => edit('max_video_preview', value === 'allowed' ? -1 : value === 'still' ? 0 : video > 0 ? video : 30)}
              >
                <Select.Trigger
                  id={field.id}
                  className="seo-select-ghost"
                  aria-labelledby={field.labelId}
                  aria-describedby={field.describedBy}
                >
                  {videos === 'limited' ? 'Up to' : videos === 'still' ? 'Still image' : 'Allowed'}
                </Select.Trigger>
                <Select.Content position="popper" align="end" className="seo-select-content">
                  <Select.Item value="allowed">Allowed</Select.Item>
                  <Select.Item value="limited">Up to…</Select.Item>
                  <Select.Item value="still">Still image</Select.Item>
                </Select.Content>
              </Select.Root>
              {videos === 'limited' && (
                <input
                  className="seo-input"
                  data-size="sm"
                  type="number"
                  min={1}
                  max={3600}
                  aria-label="Seconds"
                  aria-invalid={field.invalid || undefined}
                  disabled={field.disabled}
                  {...heldVideo}
                />
              )}
              {videos === 'limited' && (
                <span className="seo-unit" aria-hidden>
                  s
                </span>
              )}
            </>
          )}
        />
        <Row
          scope={scope}
          path={`${prefix}robots.noimageindex`}
          label="Show images in image search"
          value={robots.noimageindex === true ? 'Off' : 'On'}
          second={robots.noimageindex === true && <code>noimageindex</code>}
          control={(field) => (
            <Switch
              size="2"
              id={field.id}
              checked={robots.noimageindex !== true}
              disabled={field.disabled}
              aria-describedby={field.describedBy}
              onCheckedChange={(checked) => edit('noimageindex', !checked)}
            />
          )}
        />
        {scope === 'target' && (
          <div className="seo-row-field">
            <ValueField
              path="expires"
              label="Stop showing after"
              kind="date"
              linkable={stopLinkable}
              instead="it keeps showing"
              oneLine
              input={(input) => <StopInput {...input} />}
            />
          </div>
        )}
        {page && (
          <div className="seo-row-field">
            <Field scope="target" path="canonical" label="Canonical address">
              {(field) => (
                <input
                  id={field.id}
                  className="seo-input"
                  inputMode="url"
                  placeholder={view?.facts.url?.value}
                  disabled={field.disabled}
                  aria-invalid={field.invalid || undefined}
                  aria-describedby={field.describedBy}
                  {...canonical}
                />
              )}
            </Field>
          </div>
        )}
        <div className="seo-row-group" id={`seo-ai-use-${scope}`}>
          AI use
        </div>
        {(['ai_answers', 'ai_training'] as const).map((key) => {
          const chosen = key === 'ai_answers' ? answers : training;
          const options: [string, string][] =
            key === 'ai_answers'
              ? [['allow', 'Allowed'], ['own', OWN_ANSWERS], ['deny', 'Not allowed']]
              : [['allow', 'Allowed'], ['deny', 'Not allowed']];
          const words = options.find(([value]) => value === chosen)?.[1] ?? 'Allowed';
          const emitted = AI_USE[key][chosen];
          return (
            <Row
              key={key}
              scope={scope}
              path={`${prefix}robots.${key}`}
              label={key === 'ai_answers' ? 'AI answers' : 'AI training'}
              value={words}
              second={emitted && <code title={emitted}>{emitted}</code>}
              control={(field) => (
                <Select.Root value={chosen} disabled={field.disabled} onValueChange={(value) => edit(key, value)}>
                  <Select.Trigger
                    id={field.id}
                    className="seo-select-ghost"
                    aria-labelledby={`seo-ai-use-${scope} ${field.labelId}`}
                    aria-describedby={field.describedBy}
                  >
                    {words}
                  </Select.Trigger>
                  <Select.Content position="popper" align="end" className="seo-select-content">
                    {options.map(([value, label]) => (
                      <Select.Item key={value} value={value}>
                        {label}
                      </Select.Item>
                    ))}
                  </Select.Content>
                </Select.Root>
              )}
            />
          );
        })}
        <p className="seo-row-note">
          {aiUseNote(day).text} <InfoTip label="About AI use" text={aiUseNote(day).more} size={24} />
        </p>
        {scope === 'target' && (
          <NavRow
            label="Other tags"
            value={tags ? String(tags) : 'None'}
            onClick={() => openSheet({ kind: 'tags', scope: 'target' })}
          />
        )}
      </Disclosure>
    </List>
  );
}

export function SearchTab() {
  const {
    state,
    dispatch,
    measurer,
    jump,
    holdDescription,
    commitDescription,
    ...app
  } = useApp();
  const view = app.view!;
  const server = state.server!;
  const target = server.target!;
  const page = target.scope === 'page';
  const edit = (path: string, value: unknown) =>
    dispatch({ type: 'edit', scope: 'target', path, value });
  const ids = { title: useId(), description: useId() };

  // One tray at a time; Checks and the fields' issues can open one.
  const [suggesting, setSuggesting] = useState<SuggestField | null>(null);
  const handled = useRef(jump?.seq ?? 0);
  useEffect(() => {
    if (jump && jump.seq !== handled.current) {
      handled.current = jump.seq;
      if (
        jump.suggest &&
        jump.scope === 'target' &&
        (jump.field === 'title' || jump.field === 'description')
      ) {
        setSuggesting(jump.field);
      }
    }
  }, [jump]);

  const source = (path: string) =>
    ({
      target: '',
      default: 'the default language',
      site: 'the site default',
      fallback: 'the default',
    })[view.source(path)];

  // Canvas's own Description: the field's text is its own while it has focus.
  const [typing, setTyping] = useState<string | null>(null);
  const live = state.live.description ?? view.facts.description?.value ?? '';
  // Nothing typed: the page's own text describes it.
  const derived = !!view.facts.description?.derived && !(typing ?? live).trim();
  const handOver = () => {
    if (typing !== null) {
      commitDescription(typing);
      setTyping(null);
    }
  };

  const sparkle = (field: 'title' | 'description') => (
    <SuggestIcon
      id={ids[field]}
      label={`Suggest a ${field}`}
      open={suggesting === field}
      onClick={() => setSuggesting(suggesting === field ? null : field)}
    />
  );
  // Canvas's Page data holds another translation: its description is not
  // this one's, and nothing is written into it.
  const foreign = page && foreignForm(state.live.langcode, server);
  const tray = (field: 'title' | 'description') =>
    suggesting === field && !(foreign && field === 'description') && (
      <TextSuggest
        fields={[field]}
        opener={ids[field]}
        onClose={() => setSuggesting(null)}
        onUse={(variant) => {
          if (field === 'description') {
            return commitDescription(variant.description ?? '');
          }
          // The main part, as typed text: the ending stays.
          edit('title', variant.title ? { text: variant.title } : undefined);
          return true;
        }}
      />
    );
  // A typed title the server refuses (too long) is counted as typed, not the
  // title still in use.
  // Why the site titles the home page; a page leaving it, what titles it then.
  const name = view.facts.title?.value ?? '';
  const homeNote = target.front === 'leaving' ? leavingNameSentence(name, page ? null : target.label) : homeNameSentence(name, true, page ? null : target.label);
  const titleMeter = meter('title', counted(state.edits.target.title, state.errors.target.title !== undefined, view.texts.title), measurer);
  // A typed description is counted as typed, also while the server refuses
  // it (too long) and the output still shows the default.
  const typedDescription = state.edits.target.description;
  const descriptionMeter = meter(
    'description',
    !page && typedDescription && 'text' in typedDescription
      ? typedDescription.text
      : view.texts.description,
    measurer,
  );

  return (
    <>
      {server.preview && <SearchPreview />}
      <TitleField
        scope="target"
        meter={titleMeter}
        onSuggest={() => setSuggesting('title')}
        after={tray('title')}
        // A vaguely named home page is titled by the site: the hint says
        // what is used, and the line why (design D10).
        placeholder={view.texts.home ? view.texts.title_main : view.facts.title?.value}
        note={view.texts.home ? homeNote : undefined}
        trailing={sparkle('title')}
      />

      {page ? (
        <Field
          scope="target"
          path="description"
          label="Description"
          source={derived ? descriptionSource(view.facts.description) : 'Also in Page data'}
          // Said before any issue: nothing here fixes it now.
          explain={foreign ? "Page data shows another language's version now, so this description can't be changed here." : undefined}
          meter={descriptionMeter}
          onSuggest={foreign ? undefined : () => setSuggesting('description')}
          after={tray('description')}
        >
          {(field) => (
            <div className="seo-template seo-has-trail">
              <textarea
                id={field.id}
                rows={2}
                lang={server.langcode}
                dir="auto"
                className="seo-input"
                disabled={field.disabled}
                readOnly={foreign}
                aria-describedby={field.describedBy}
                aria-description="The same field as Page data. Translated with the page."
                value={typing ?? live}
                placeholder={derived ? view.facts.description?.value : undefined}
                onFocus={() => setTyping(live)}
                onChange={(event) => {
                  // Canvas refuses its whole layout for half a character.
                  const text = wellFormed(event.target.value);
                  setTyping(text);
                  holdDescription(text);
                }}
                onBlur={handOver}
                onKeyDown={(event) => {
                  if (
                    event.key === 'Enter' &&
                    (event.ctrlKey || event.metaKey)
                  ) {
                    handOver();
                    // The field keeps its focus: the next key starts a new edit.
                    setTyping(typing);
                  }
                }}
              />
              {!foreign && <div className="seo-trail">{sparkle('description')}</div>}
            </div>
          )}
        </Field>
      ) : (
        <ValueField
          path="description"
          label="Description"
          kind="text"
          linkable
          byDefault={{ fact: 'description' }}
          instead={
            // The home page without a description of its own: the site's.
            view.facts.description?.site
              ? "the site's description is used"
              : view.facts.description?.via
                ? `its description, from ${view.facts.description.via}, is used`
                : 'its own description is used'
          }
          // The home page previewed: what follows the default is the
          // site's description, the default giving nothing there.
          note={view.facts.description?.site && view.source('description') === 'fallback' ? "This one is your home page: it uses the site's description." : undefined}
          meter={descriptionMeter}
          multiline
          lines={3}
          placeholder={source('description') ? view.facts.description?.value : undefined}
        />
      )}

      <Visibility scope="target" />
    </>
  );
}
