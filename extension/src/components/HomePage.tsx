import { Fragment, useEffect, useRef, useState } from 'react';

import { useApp } from '../App';
import { SITE_INFORMATION } from '../checks';
import { homeRow } from '../model';
import { Sheet } from './Header';
import { List, NavRow } from './SettingsList';
import { Btn, NewTab } from './ui';

/** A sentence with its `addresses` set as code. */
function withCode(line: string) {
  return line.split('`').map((part, index) => (index % 2 ? <code key={index}>{part}</code> : <Fragment key={index}>{part}</Fragment>));
}

/** Site's "Home page" row: what the home page is, at rest. */
export function HomePageRow() {
  const { state, openSheet } = useApp();
  const row = homeRow(state.server!);
  return (
    <List>
      <NavRow label="Home page" value={row.value} onClick={() => openSheet({ kind: 'home' })} />
    </List>
  );
}

/** What this module does on the home page, and where it is changed. */
export function HomePageSheet(props: { onClose(): void }) {
  const { state, host } = useApp();
  const server = state.server!;
  const row = homeRow(server);
  const [copied, setCopied] = useState(false);
  const address = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!copied) {
      return;
    }
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);
  const open = (href: string) => host.openExternal(host.basePath() + href);
  // The page or template already open in this editor is not opened again.
  const target = server.target;
  const here =
    !!row.open &&
    !!target &&
    (row.open.href === `canvas/editor/canvas_page/${target.id}` ||
      (target.entity_type === 'content_template' && row.open.href.startsWith(`canvas/template/${target.id.replaceAll('.', '/')}/`)));
  const openPage = row.open && !here ? row.open : null;
  // Set by its alias, the fix is in Basic site settings: that leads.
  const settingsFirst = row.settings && !!server.home?.alias;
  const copy = () => {
    const done = () => setCopied(true);
    // Without a clipboard (a sandboxed frame), select the address to copy by hand.
    const select = () => {
      const node = address.current;
      const selection = node ? window.getSelection() : null;
      if (node && selection) {
        const range = document.createRange();
        range.selectNodeContents(node);
        selection.removeAllRanges();
        selection.addRange(range);
      }
    };
    if (navigator.clipboard) {
      navigator.clipboard.writeText(row.permanent!).then(done, select);
    } else {
      select();
    }
  };
  const openButton = openPage && (
    <Btn variant={settingsFirst ? 'ghost' : 'soft'} onClick={() => open(openPage.href)}>
      {openPage.label}
      <NewTab />
    </Btn>
  );
  // The first action is soft: alone, a ghost button reads as stray text.
  const settingsSoft = settingsFirst || !openButton;
  return (
    <Sheet title="Home page" onClose={props.onClose} focusTitle>
      <div className="seo-home-text">
        <p className="seo-home-name">
          <b>{row.value}</b>
        </p>
        {row.lines.map((line) => (
          <p key={line}>{withCode(line)}</p>
        ))}
        {row.permanent && (
          <p>
            Its permanent address is <code ref={address}>{row.permanent}</code>: set the home page to it in Basic site settings, and it keeps working whatever the page's address.
          </p>
        )}
      </div>
      <div className="seo-notice-actions seo-home-actions">
        {!settingsFirst && openButton}
        {row.settings && (
          <Btn variant={settingsSoft ? 'soft' : 'ghost'} onClick={() => open(SITE_INFORMATION)}>
            Open Basic site settings
            <NewTab />
          </Btn>
        )}
        {row.permanent && (
          <Btn variant="ghost" onClick={copy}>
            {/* Both labels take the room: the button keeps its width. */}
            <span className="seo-swap">
              <span data-on={!copied || undefined}>{`Copy ${row.permanent}`}</span>
              <span data-on={copied || undefined}>Copied</span>
            </span>
          </Btn>
        )}
        {settingsFirst && openButton}
        <span role="status" className="seo-visually-hidden">
          {copied ? 'Copied' : ''}
        </span>
      </div>
    </Sheet>
  );
}
