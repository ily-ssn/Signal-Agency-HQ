/**
 * Signal — add a creator who never applied (staff).
 *
 * WHY THIS EXISTS. Signal is demand-first: Shayne meets somebody, or a brand
 * asks for a creator by name, and they need to be on the roster today. Until
 * now the only route onto the roster was the application form, so the answer
 * to "put her on the list" was to ask a creator Signal had just courted to go
 * and fill in a five-step form — or to hand-edit rows, which is how two
 * accounts ended up half-created during testing.
 *
 * AN INVITE, NOT A PASSWORD. The server calls inviteUserByEmail, so they set
 * their own password and the email is also how they learn they were added.
 * Signal never holds a password it chose for somebody else.
 *
 * ONLY THE SERVER CAN DO THIS. Creating an auth account needs the service-role
 * key, which never reaches a browser — so this form posts to /api/creators/add
 * and that endpoint re-checks that the caller is staff.
 */

import React, { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { addCreator } from '../../lib/db';
import { Card, Button } from '../shared/ui';
import { t, tk } from '../../lib/i18n';

const NICHES = [
  tk('Lifestyle'), tk('Fashion'), tk('Beauty'), tk('Fitness'), tk('Food'), tk('Finance'), tk('Tech'),
  tk('Gaming'), tk('Travel'), tk('Comedy'), tk('Music'), tk('Education'), tk('Parenting'), tk('Sport'),
];

const FIELD: React.CSSProperties = {
  width: '100%', boxSizing: 'border-box', minHeight: 44,
  background: 'var(--bg-surface)', border: '1px solid var(--border)',
  borderRadius: 'var(--r-md)', padding: '10px 12px',
  fontSize: 14, color: 'var(--text-primary)', outline: 'none', fontFamily: 'inherit',
};

const LABEL: React.CSSProperties = {
  display: 'block', fontSize: 11, fontWeight: 700, letterSpacing: '0.06em',
  textTransform: 'uppercase', color: 'var(--text-faint)', marginBottom: 6,
};

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label style={{ display: 'block', minWidth: 0 }}>
      <span style={LABEL}>{label}</span>
      {children}
    </label>
  );
}

export default function AddCreator({ onAdded }: { onAdded: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [niche, setNiche] = useState('');
  const [country, setCountry] = useState('');
  const [instagram, setInstagram] = useState('');
  const [tiktok, setTiktok] = useState('');
  const [youtube, setYoutube] = useState('');
  const [approved, setApproved] = useState(true);

  const emailOk = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim());
  const ready = emailOk && name.trim().length >= 2;

  function reset() {
    setEmail(''); setName(''); setNiche(''); setCountry('');
    setInstagram(''); setTiktok(''); setYoutube('');
    setApproved(true); setError('');
  }

  async function submit() {
    setBusy(true); setError(''); setDone('');
    const res = await addCreator({
      email: email.trim().toLowerCase(),
      full_name: name.trim(),
      niche: niche || undefined,
      country: country.trim() || undefined,
      instagram_handle: instagram.trim() || undefined,
      tiktok_handle: tiktok.trim() || undefined,
      youtube_handle: youtube.trim() || undefined,
      approved,
    });
    setBusy(false);
    if (!res.ok) { setError(res.reason ?? t('That creator was not added.')); return { ok: false }; }
    setDone(t('{name} was added and sent an invite at {email}.', { name: name.trim(), email: email.trim().toLowerCase() }));
    reset();
    setOpen(false);
    onAdded();
    return { ok: true };
  }

  if (!open) {
    return (
      <div style={{ marginBottom: 'var(--s-4)' }}>
        <Button tone="secondary" onClick={() => { setDone(''); setOpen(true); }}>
          <UserPlus size={15} strokeWidth={2} aria-hidden /> {t('Add a creator')}
        </Button>
        {done && (
          <p role="status" style={{ fontSize: 13, color: 'var(--success)', margin: 'var(--s-3) 0 0', lineHeight: 1.6 }}>
            {done}
          </p>
        )}
      </div>
    );
  }

  return (
    <Card style={{ padding: 'var(--s-5)', marginBottom: 'var(--s-4)' }}>
      <h3 style={{
        fontSize: 11, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase',
        color: 'var(--text-faint)', margin: '0 0 var(--s-2)',
      }}>
        {t('Add a creator')}
      </h3>
      <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', margin: '0 0 var(--s-4)', lineHeight: 1.6 }}>
        {t('For somebody Signal sourced rather than somebody who applied. They get an email inviting them to set a password — that invite is also how they find out they are on the roster. Everything except the name and email can be filled in later, by them.')}
      </p>

      <div style={{ display: 'grid', gap: 'var(--s-3)', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))' }}>
        <Field label={t('Their name')}>
          <input value={name} onChange={e => setName(e.target.value)} style={FIELD}
            placeholder="Jamie Smith" autoComplete="off" />
        </Field>
        <Field label={t('Email')}>
          <input value={email} onChange={e => setEmail(e.target.value)} style={FIELD}
            type="email" placeholder="name@example.com" autoComplete="off" />
        </Field>
        <Field label={t('Main category')}>
          <select value={niche} onChange={e => setNiche(e.target.value)} style={FIELD}>
            {/* The popup is drawn by the operating system and inherits only
                the colour, not the background — so each option sets both, or
                it renders as pale text on white. */}
            <option value="" style={{ background: 'var(--lt-surface, #141414)', color: 'var(--lt-text-faint, #8a8a85)' }}>{t('Not set')}</option>
            {NICHES.map(n => (
              <option key={n} value={n} style={{ background: 'var(--lt-surface, #141414)', color: 'var(--lt-text, #f5f5f0)' }}>{t(n)}</option>
            ))}
          </select>
        </Field>
        <Field label={t('Country')}>
          <input value={country} onChange={e => setCountry(e.target.value)} style={FIELD}
            placeholder={t('United Kingdom')} autoComplete="off" />
        </Field>
        <Field label="Instagram">
          <input value={instagram} onChange={e => setInstagram(e.target.value)} style={FIELD}
            placeholder={t('@handle')} autoComplete="off" />
        </Field>
        <Field label="TikTok">
          <input value={tiktok} onChange={e => setTiktok(e.target.value)} style={FIELD}
            placeholder={t('@handle')} autoComplete="off" />
        </Field>
        <Field label="YouTube">
          <input value={youtube} onChange={e => setYoutube(e.target.value)} style={FIELD}
            placeholder={t('@handle')} autoComplete="off" />
        </Field>
      </div>

      <label style={{
        display: 'flex', alignItems: 'flex-start', gap: 10, marginTop: 'var(--s-4)',
        fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.55, cursor: 'pointer',
      }}>
        <input type="checkbox" checked={approved} onChange={e => setApproved(e.target.checked)}
          style={{ marginTop: 3, width: 16, height: 16, accentColor: 'var(--accent)' }} />
        <span>
          {t('Approve them straight away.')}
          {' '}
          <span style={{ color: 'var(--text-faint)' }}>
            {t('Untick to put them in the pending queue instead — useful if somebody else decides.')}
          </span>
        </span>
      </label>

      {error && (
        <p role="alert" style={{ fontSize: 13.5, color: 'var(--danger)', margin: 'var(--s-4) 0 0', lineHeight: 1.6 }}>
          {error}
        </p>
      )}

      <div style={{ display: 'flex', gap: 'var(--s-2)', marginTop: 'var(--s-4)', flexWrap: 'wrap' }}>
        <Button feedback onClick={() => submit()} disabled={!ready}>
          {t('Add and send the invite')}
        </Button>
        <Button tone="ghost" onClick={() => { reset(); setOpen(false); }} disabled={busy}>{t('Cancel')}</Button>
      </div>
      {!ready && (
        <p style={{ fontSize: 12.5, color: 'var(--text-faint)', margin: 'var(--s-3) 0 0' }}>
          {t('A name and a working email address are the two things needed.')}
        </p>
      )}
    </Card>
  );
}
