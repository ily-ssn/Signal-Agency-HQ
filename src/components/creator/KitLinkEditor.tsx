import React from 'react';
import { Check, Copy, ExternalLink, Loader2 } from 'lucide-react';
import { claimUsername } from '../../lib/db';
import { checkHandle, slugifyHandle, mediaKitUrl } from '../../lib/handle';
import { patchCurrentUser } from '../../lib/userPatch';
import { t } from '../../lib/i18n';

/**
 * The creator's public address — shown, copyable, and theirs to change.
 *
 * THIS IS THE WHOLE POINT. The media kit has always lived at /kit/<username>,
 * but the username was invented at registration as the email's local part plus
 * four random digits (`luxenovastudios4821`) and was never once displayed. So
 * the link existed, worked, and nobody — least of all its owner — could say
 * what it was. Typing the obvious /kit/luxenovastudios gave "Creator not
 * found" for an account that plainly existed.
 *
 * The handle is now taken from the social handle they gave at sign-up, and
 * this row is where they see it. A public address its owner cannot read out
 * is not an address.
 *
 * WHY IT SAVES ON ITS OWN, and not with the rest of the profile: changing it
 * changes a URL that may already be in a brand's inbox, so it deserves its own
 * deliberate press. And it goes through `claim_username()`, which checks the
 * reserved list and takes the name in ONE statement — checking here and
 * writing there is a race two people registering in the same second would
 * lose, with a constraint violation neither could read.
 */
export default function KitLinkEditor({
  current, onSaved, last,
}: { current: string; onSaved: (handle: string) => void; last?: boolean }) {
  const [handle, setHandle] = React.useState(current);
  const [editing, setEditing] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [problem, setProblem] = React.useState('');
  const [copied, setCopied] = React.useState(false);

  const url = mediaKitUrl(current);
  const dirty = slugifyHandle(handle) !== current.toLowerCase();

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard is refused without a user gesture on some browsers, and in
      // http contexts. Selecting the text is the fallback that always works.
      setProblem(t('Copy it from the address above.'));
    }
  }

  async function save() {
    const check = checkHandle(handle);
    if (!check.ok) { setProblem((check as { reason: string }).reason); return; }

    setBusy(true);
    setProblem('');
    const res = await claimUsername(check.handle);
    setBusy(false);

    if (!res.ok) { setProblem(res.reason ?? t('That handle could not be saved.')); return; }
    const saved = res.handle ?? check.handle;
    patchCurrentUser({ username: saved }); // every page shows the new link at once
    onSaved(saved);
    setEditing(false);
  }

  return (
    <div
      className="flex flex-col gap-2 py-3 px-4"
      style={{
        borderBottom: last ? 'none' : '1px solid var(--border)',
        background: 'var(--bg-surface)',
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>
          {t('Your media kit link')}
        </span>
        {!editing && (
          <button
            type="button"
            onClick={() => { setHandle(current); setProblem(''); setEditing(true); }}
            aria-label={t('Change your media kit link')}
            className="text-xs font-semibold"
            style={{ color: 'var(--accent-ink, var(--text-primary))' }}
          >
            {t('Change')}
          </button>
        )}
      </div>

      {editing ? (
        <>
          <div
            className="flex items-center gap-1 rounded-xl px-3 py-2"
            style={{ border: '1px solid var(--border)', background: 'var(--bg-elevated)' }}
          >
            <span className="text-sm shrink-0" style={{ color: 'var(--text-faint)' }}>
              /kit/
            </span>
            <input
              autoFocus
              value={handle}
              onChange={e => { setHandle(e.target.value); setProblem(''); }}
              onKeyDown={e => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setEditing(false); }}
              placeholder={t('yourname')}
              spellCheck={false}
              autoCapitalize="none"
              className="flex-1 bg-transparent text-sm outline-none min-w-0"
              style={{ color: 'var(--text-primary)', caretColor: 'var(--accent)' }}
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={save}
              disabled={busy || !dirty}
              className="text-xs font-bold rounded-lg px-3 py-1.5 inline-flex items-center gap-1.5"
              style={{
                background: dirty ? 'var(--primary)' : 'var(--bg-elevated)',
                color: dirty ? 'var(--on-primary)' : 'var(--text-faint)',
                opacity: busy ? 0.7 : 1,
              }}
            >
              {busy && <Loader2 size={12} className="animate-spin" aria-hidden />}
              {t('Save link')}
            </button>
            <button
              type="button"
              onClick={() => { setEditing(false); setHandle(current); setProblem(''); }}
              className="text-xs font-semibold px-2 py-1.5"
              style={{ color: 'var(--text-faint)' }}
            >
              {t('Cancel')}
            </button>
          </div>
          {/* What they typed is not what they get: "Lux Nova Studios" becomes
              lux-nova-studios. Showing the result as they type means nobody
              presses save and then discovers the link they were given is not
              the one they wrote. */}
          <p className="text-[11px]" style={{ color: 'var(--text-faint)' }}>
            {slugifyHandle(handle) && slugifyHandle(handle) !== handle ? (
              <>
                {t('Your link will be')}{' '}
                <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>
                  /kit/{slugifyHandle(handle)}
                </span>
                {' · '}
              </>
            ) : null}
            {t('Letters, numbers and hyphens. Anyone you send this to can open it — changing it stops the old link working.')}
          </p>
        </>
      ) : (
        <div className="flex items-center gap-2">
          <span
            className="text-sm truncate flex-1"
            style={{ color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums' }}
          >
            {url.replace(/^https?:\/\//, '')}
          </span>
          <button
            type="button"
            onClick={copy}
            aria-label={t('Copy your media kit link')}
            className="rounded-lg p-1.5"
            style={{ border: '1px solid var(--border)', color: 'var(--text-secondary)' }}
          >
            {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
          </button>
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            aria-label={t('Open your media kit')}
            className="rounded-lg p-1.5"
            style={{ border: '1px solid var(--border)', color: 'var(--text-secondary)' }}
          >
            <ExternalLink size={14} aria-hidden />
          </a>
        </div>
      )}

      {problem && (
        <p className="text-[11px]" style={{ color: 'var(--danger, #d55181)' }}>{problem}</p>
      )}
    </div>
  );
}
