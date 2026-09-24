/**
 * Signal — Profile: the working record the media kit is made from.
 *
 * WHY THIS IS NOT THE MEDIA KIT. The kit is the outward-facing version — a
 * polished page a brand opens. This is the whole record Signal works from,
 * and most of it is deliberately private: which categories a creator will
 * not touch, the brands they actually want, what they are trying to do this
 * year, whether they are taking paid work at all.
 *
 * Putting those on the kit would be wrong twice over. A brand reading "I
 * will not work with gambling or fast fashion" is being shown a boundary
 * that exists for Signal's benefit, not theirs; and "dream brands" printed
 * on a public page is a negotiating position handed to the other side.
 *
 * So: everything here, a subset on the kit. The schema was already there —
 * dream_brands, excluded_categories, creator_goal, available_for_paid and
 * the audience columns have been on `profiles` since 023. What was missing
 * was anywhere for a creator to see or change them.
 *
 * SAVING is allowlisted in db.ts. A PATCH that merely NAMES a column the
 * caller cannot write is refused whole by Postgres, so one stray field would
 * fail the entire save with an error pointing at the wrong thing.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Check, Loader2, Lock, ExternalLink } from 'lucide-react';
import type { Profile } from '../../types';
import type { CreatorPage } from '../../lib/permissions';
import {
  saveCreatorProfile, MEMBERSHIP_LABEL, MEMBERSHIP_BLURB, type Membership,
} from '../../lib/db';
import { mediaKitUrl } from '../../lib/handle';
import { SIGNAL_EMAIL } from '../../lib/contacts';
import {
  D, S, R, Card, Grid, Pill, SectionTitle, Page, PageHead, rise,
} from '../shared/dashKit';

interface Props { user: Profile; onNavigate?: (p: CreatorPage) => void }

// ── Field primitives ──────────────────────────────────────────

function Label({ children, privateField }: { children: React.ReactNode; privateField?: boolean }) {
  return (
    <span style={{
      display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700,
      letterSpacing: '0.04em', textTransform: 'uppercase', color: D.faint, marginBottom: 7,
    }}>
      {children}
      {privateField && (
        <span title="Only Signal sees this — it is never on your media kit"
              style={{ display: 'inline-flex', color: D.faint }}>
          <Lock size={10} strokeWidth={2.4} aria-label="Private to Signal" />
        </span>
      )}
    </span>
  );
}

const fieldStyle: React.CSSProperties = {
  width: '100%', background: D.inset, border: `1px solid ${D.line}`,
  borderRadius: R.card, padding: '11px 13px', color: D.text,
  fontSize: 14.5, fontFamily: 'inherit', outline: 'none', boxSizing: 'border-box',
};

function Field({ label, value, onChange, placeholder, privateField, type = 'text', hint }: {
  key?: React.Key;
  label: string; value: string; onChange: (v: string) => void;
  placeholder?: string; privateField?: boolean; type?: string; hint?: string;
}) {
  return (
    <div>
      <Label privateField={privateField}>{label}</Label>
      <input
        type={type} value={value} placeholder={placeholder}
        onChange={e => onChange(e.target.value)}
        style={fieldStyle}
        onFocus={e => (e.currentTarget.style.borderColor = D.accent)}
        onBlur={e => (e.currentTarget.style.borderColor = D.line)}
      />
      {hint && <p style={{ fontSize: 12, color: D.faint, margin: '6px 0 0', lineHeight: 1.5 }}>{hint}</p>}
    </div>
  );
}

function AreaField({ label, value, onChange, placeholder, privateField, hint, rows = 3 }: {
  label: string; value: string; onChange: (v: string) => void;
  placeholder?: string; privateField?: boolean; hint?: string; rows?: number;
}) {
  return (
    <div>
      <Label privateField={privateField}>{label}</Label>
      <textarea
        value={value} placeholder={placeholder} rows={rows}
        onChange={e => onChange(e.target.value)}
        style={{ ...fieldStyle, resize: 'vertical', lineHeight: 1.6 }}
        onFocus={e => (e.currentTarget.style.borderColor = D.accent)}
        onBlur={e => (e.currentTarget.style.borderColor = D.line)}
      />
      {hint && <p style={{ fontSize: 12, color: D.faint, margin: '6px 0 0', lineHeight: 1.5 }}>{hint}</p>}
    </div>
  );
}

/** A list a creator edits as comma-separated text, stored as TEXT[]. */
function ListField({ label, value, onChange, placeholder, privateField, hint }: {
  label: string; value: string[]; onChange: (v: string[]) => void;
  placeholder?: string; privateField?: boolean; hint?: string;
}) {
  // Kept as a string while editing: splitting on every keystroke means you
  // cannot type a comma without the item jumping out from under the cursor.
  const [text, setText] = useState(value.join(', '));
  useEffect(() => { setText(value.join(', ')); }, [value.join('\u0000')]);

  return (
    <div>
      <Label privateField={privateField}>{label}</Label>
      <input
        value={text} placeholder={placeholder}
        onChange={e => setText(e.target.value)}
        onBlur={e => {
          e.currentTarget.style.borderColor = D.line;
          onChange(e.target.value.split(',').map(s => s.trim()).filter(Boolean));
        }}
        onFocus={e => (e.currentTarget.style.borderColor = D.accent)}
        style={fieldStyle}
      />
      {hint && <p style={{ fontSize: 12, color: D.faint, margin: '6px 0 0', lineHeight: 1.5 }}>{hint}</p>}
      {value.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 9 }}>
          {value.map(v => <span key={v}><Pill>{v}</Pill></span>)}
        </div>
      )}
    </div>
  );
}

function Section({ title, children, lede }: {
  title: string; children: React.ReactNode; lede?: string;
}) {
  return (
    <motion.div variants={rise}>
      <Card>
        <SectionTitle>{title}</SectionTitle>
        {lede && (
          <p style={{ fontSize: 13.5, color: D.faint, margin: `-${S[2]}px 0 ${S[4]}px`, lineHeight: 1.6 }}>
            {lede}
          </p>
        )}
        <div style={{ display: 'grid', gap: S[4] }}>{children}</div>
      </Card>
    </motion.div>
  );
}

// ── The page ──────────────────────────────────────────────────

type Draft = {
  full_name: string; bio: string; location: string; timezone: string;
  niches: string[]; languages: string[]; content_formats: string[];
  instagram_handle: string; tiktok_handle: string; youtube_handle: string;
  website_url: string; portfolio_url: string;
  instagram_followers: string; tiktok_followers: string; youtube_subscribers: string;
  engagement_rate: string; average_views: string;
  audience_age_range: string; audience_gender_split: string; audience_countries: string[];
  rate_card: string; min_rate_pence: string;
  previous_brands: string; dream_brands: string;
  excluded_categories: string[];
  creator_goal: string; available_for_paid: boolean;
};

function toDraft(u: Profile): Draft {
  const p = u as unknown as Record<string, unknown>;
  const str = (k: string) => String(p[k] ?? '');
  const arr = (k: string) => Array.isArray(p[k]) ? (p[k] as string[]) : [];
  const num = (k: string) => (p[k] == null ? '' : String(p[k]));
  return {
    full_name: str('full_name'), bio: str('bio'), location: str('location'), timezone: str('timezone'),
    niches: arr('niches'), languages: arr('languages'), content_formats: arr('content_formats'),
    instagram_handle: str('instagram_handle'), tiktok_handle: str('tiktok_handle'),
    youtube_handle: str('youtube_handle'), website_url: str('website_url'),
    portfolio_url: str('portfolio_url'),
    instagram_followers: num('instagram_followers'), tiktok_followers: num('tiktok_followers'),
    youtube_subscribers: num('youtube_subscribers'), engagement_rate: num('engagement_rate'),
    average_views: num('average_views'),
    audience_age_range: str('audience_age_range'), audience_gender_split: str('audience_gender_split'),
    audience_countries: arr('audience_countries'),
    rate_card: str('rate_card'), min_rate_pence: p.min_rate_pence == null ? '' : String(Number(p.min_rate_pence) / 100),
    previous_brands: str('previous_brands'), dream_brands: str('dream_brands'),
    excluded_categories: arr('excluded_categories'),
    creator_goal: str('creator_goal'),
    available_for_paid: p.available_for_paid !== false,
  };
}

/** Digits only: "45,000" and "45k" are both things people type. */
function toInt(v: string): number | null {
  const d = v.replace(/[^\d]/g, '');
  return d ? Number(d) : null;
}

export default function CreatorProfile({ user, onNavigate }: Props) {
  const [draft, setDraft] = useState<Draft>(() => toDraft(user));
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    setDraft(d => ({ ...d, [k]: v }));
    setSaved(false);
    setError('');
  };

  const membership = ((user as unknown as Record<string, unknown>).membership as Membership) ?? 'network';

  const dirty = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(toDraft(user)),
    [draft, user],
  );

  async function save() {
    if (saving) return;
    setSaving(true);
    setError('');

    const ok = await saveCreatorProfile(user.id, {
      full_name: draft.full_name.trim() || user.full_name,
      bio: draft.bio.trim() || null,
      location: draft.location.trim() || null,
      timezone: draft.timezone.trim() || null,
      niches: draft.niches.length ? draft.niches : null,
      niche: draft.niches[0] ?? null,
      languages: draft.languages.length ? draft.languages : null,
      content_formats: draft.content_formats.length ? draft.content_formats : null,
      instagram_handle: draft.instagram_handle.trim().replace(/^@+/, '') || null,
      tiktok_handle: draft.tiktok_handle.trim().replace(/^@+/, '') || null,
      youtube_handle: draft.youtube_handle.trim().replace(/^@+/, '') || null,
      website_url: draft.website_url.trim() || null,
      portfolio_url: draft.portfolio_url.trim() || null,
      instagram_followers: toInt(draft.instagram_followers),
      tiktok_followers: toInt(draft.tiktok_followers),
      youtube_subscribers: toInt(draft.youtube_subscribers),
      average_views: toInt(draft.average_views),
      engagement_rate: draft.engagement_rate ? Number(draft.engagement_rate.replace(/[^\d.]/g, '')) : null,
      audience_age_range: draft.audience_age_range.trim() || null,
      audience_gender_split: draft.audience_gender_split.trim() || null,
      audience_countries: draft.audience_countries.length ? draft.audience_countries : null,
      rate_card: draft.rate_card.trim() || null,
      // Pounds in the field, pence in the column. Storing what was typed
      // would be a hundredfold error on somebody's floor price.
      min_rate_pence: draft.min_rate_pence ? Math.round(Number(draft.min_rate_pence.replace(/[^\d.]/g, '')) * 100) : null,
      previous_brands: draft.previous_brands.trim() || null,
      dream_brands: draft.dream_brands.trim() || null,
      excluded_categories: draft.excluded_categories.length ? draft.excluded_categories : null,
      creator_goal: draft.creator_goal.trim() || null,
      available_for_paid: draft.available_for_paid,
    });

    setSaving(false);
    if (!ok) {
      setError(`Signal couldn't save that. Try again, or contact ${SIGNAL_EMAIL}.`);
      return;
    }
    setSaved(true);
    setTimeout(() => setSaved(false), 2400);
  }

  return (
    <Page>
      <PageHead
        eyebrow="Profile"
        title="Everything Signal knows about you"
        lede="This is the working record we match you from. Some of it becomes your media kit; the rest stays between you and Signal."
        action={
          <button
            onClick={save}
            disabled={saving || !dirty}
            style={{
              height: 44, padding: `0 ${S[5]}px`, borderRadius: R.pill, border: 'none',
              background: saved ? 'rgba(62,207,142,0.18)' : dirty ? D.accent : D.inset,
              color: saved ? D.ok : dirty ? D.onAccent : D.faint,
              fontSize: 14.5, fontWeight: 700, fontFamily: 'inherit',
              cursor: dirty && !saving ? 'pointer' : 'default',
              display: 'inline-flex', alignItems: 'center', gap: S[2],
            }}
          >
            {saving && <Loader2 size={14} className="animate-spin" aria-hidden />}
            {saved && <Check size={15} strokeWidth={2.6} aria-hidden />}
            {saved ? 'Saved' : saving ? 'Saving' : 'Save changes'}
          </button>
        }
      />

      {error && (
        <motion.p variants={rise} role="alert"
          style={{ fontSize: 13.5, color: D.bad, margin: 0 }}>
          {error}
        </motion.p>
      )}

      {/* ── Where you stand with Signal ── */}
      <motion.div variants={rise}>
        <Card tone="hero">
          <p style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.08em',
                      textTransform: 'uppercase', color: 'rgba(20,20,10,0.62)', margin: 0 }}>
            Your status
          </p>
          <h2 className="syne" style={{ fontSize: 'clamp(20px, 2.4vw, 26px)', fontWeight: 800,
                                        color: D.onAccent, margin: `${S[2]}px 0 0`, letterSpacing: '-0.02em' }}>
            {MEMBERSHIP_LABEL[membership]}
          </h2>
          <p style={{ fontSize: 14.5, color: 'rgba(20,20,10,0.72)', margin: `${S[2]}px 0 0`,
                      lineHeight: 1.6, maxWidth: '52ch' }}>
            {MEMBERSHIP_BLURB[membership]}
          </p>
          {membership !== 'managed' && (
            <button
              onClick={() => onNavigate?.('growth')}
              style={{
                marginTop: S[4], height: 42, padding: `0 ${S[4]}px`, borderRadius: R.pill,
                background: 'rgba(20,20,10,0.12)', border: '1px solid rgba(20,20,10,0.22)',
                color: D.onAccent, fontSize: 14, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer',
              }}
            >
              What Managed Creators get
            </button>
          )}
        </Card>
      </motion.div>

      <Grid min={340}>
        <Section title="You" lede="The parts a brand sees first.">
          <Field label="Name" value={draft.full_name} onChange={v => set('full_name', v)}
                 placeholder="Your full name" />
          <AreaField label="Bio" value={draft.bio} onChange={v => set('bio', v)}
                     placeholder="What you make, and who for."
                     hint="This goes on your media kit. Two sentences beats ten." />
          <Field label="Based in" value={draft.location} onChange={v => set('location', v)}
                 placeholder="London, United Kingdom" />
          <Field label="Timezone" value={draft.timezone} onChange={v => set('timezone', v)}
                 placeholder="Europe/London"
                 hint="So a brand does not schedule a call at 3am your time." />
          <ListField label="Niches" value={draft.niches} onChange={v => set('niches', v)}
                     placeholder="Beauty, Lifestyle" hint="Comma separated. These drive what gets sent to you." />
          <ListField label="Languages" value={draft.languages} onChange={v => set('languages', v)}
                     placeholder="English, Shona" />
          <ListField label="Formats you make" value={draft.content_formats}
                     onChange={v => set('content_formats', v)}
                     placeholder="Reels, Shorts, UGC, Livestream" />
        </Section>

        <Section title="Where you post" lede="Handles without the @ — Signal adds it.">
          <Field label="Instagram" value={draft.instagram_handle}
                 onChange={v => set('instagram_handle', v)} placeholder="yourhandle" />
          <Field label="TikTok" value={draft.tiktok_handle}
                 onChange={v => set('tiktok_handle', v)} placeholder="yourhandle" />
          <Field label="YouTube" value={draft.youtube_handle}
                 onChange={v => set('youtube_handle', v)} placeholder="yourchannel" />
          <Field label="Website" value={draft.website_url}
                 onChange={v => set('website_url', v)} placeholder="https://" />
          <Field label="Portfolio" value={draft.portfolio_url}
                 onChange={v => set('portfolio_url', v)} placeholder="https://"
                 hint="A reel, a Drive folder, anything that shows the work." />
        </Section>

        <Section title="Your audience" lede="Keep these current — they are what a brand is buying.">
          <Field label="Instagram followers" value={draft.instagram_followers}
                 onChange={v => set('instagram_followers', v)} placeholder="24,800" />
          <Field label="TikTok followers" value={draft.tiktok_followers}
                 onChange={v => set('tiktok_followers', v)} placeholder="51,200" />
          <Field label="YouTube subscribers" value={draft.youtube_subscribers}
                 onChange={v => set('youtube_subscribers', v)} placeholder="8,900" />
          <Field label="Average views" value={draft.average_views}
                 onChange={v => set('average_views', v)} placeholder="18,000"
                 hint="Per post, roughly. Brands trust this more than follower count." />
          <Field label="Engagement rate %" value={draft.engagement_rate}
                 onChange={v => set('engagement_rate', v)} placeholder="4.8" />
          <Field label="Age range" value={draft.audience_age_range}
                 onChange={v => set('audience_age_range', v)} placeholder="18–34" />
          <Field label="Gender split" value={draft.audience_gender_split}
                 onChange={v => set('audience_gender_split', v)} placeholder="72% women" />
          <ListField label="Top countries" value={draft.audience_countries}
                     onChange={v => set('audience_countries', v)}
                     placeholder="United Kingdom, Nigeria, United States" />
        </Section>

        <Section title="What you charge"
                 lede="Your floor stays private. The rate card is what goes on the kit.">
          <Field label="Lowest fee you will take (£)" value={draft.min_rate_pence}
                 onChange={v => set('min_rate_pence', v)} placeholder="450" privateField
                 hint="Signal will not put you forward below this. Never shown to a brand." />
          <AreaField label="Rate card" value={draft.rate_card} onChange={v => set('rate_card', v)}
                     placeholder={'IG Reel — £1,200\nTikTok video — £900\nStory set — £400'}
                     rows={4} hint="One per line. Edit how it looks on the Media Kit page." />
          <div>
            <Label privateField>Taking paid work right now</Label>
            <button
              onClick={() => set('available_for_paid', !draft.available_for_paid)}
              role="switch" aria-checked={draft.available_for_paid}
              style={{
                display: 'flex', alignItems: 'center', gap: S[3], width: '100%',
                background: D.inset, border: `1px solid ${D.line}`, borderRadius: R.card,
                padding: '11px 13px', cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left',
              }}
            >
              <span style={{
                width: 42, height: 24, borderRadius: R.pill, flexShrink: 0, padding: 3,
                background: draft.available_for_paid ? D.accent : 'rgba(255,255,255,0.12)',
                display: 'flex', justifyContent: draft.available_for_paid ? 'flex-end' : 'flex-start',
                transition: 'background 160ms ease',
              }}>
                <span style={{ width: 18, height: 18, borderRadius: '50%', background: '#fff' }} />
              </span>
              <span style={{ fontSize: 14, color: D.text }}>
                {draft.available_for_paid
                  ? 'Yes — send me opportunities'
                  : 'Paused — hold opportunities for now'}
              </span>
            </button>
          </div>
        </Section>

        <Section title="Brands"
                 lede="Who you have worked with, who you want, and who you will not.">
          <AreaField label="Worked with" value={draft.previous_brands}
                     onChange={v => set('previous_brands', v)}
                     placeholder="Gymshark, MyProtein, Glossier"
                     hint="This one does go on your media kit." />
          <AreaField label="Brands you actually want" value={draft.dream_brands}
                     onChange={v => set('dream_brands', v)} privateField
                     placeholder="Nike, Aesop, Rhode"
                     hint="Signal goes after these for you. A brand never sees this list." />
          <ListField label="Will not work with" value={draft.excluded_categories}
                     onChange={v => set('excluded_categories', v)} privateField
                     placeholder="Gambling, Fast fashion, Vaping"
                     hint="Anything in here is filtered out before it reaches you." />
        </Section>

        <Section title="Where you are heading"
                 lede="What you tell us here shapes what we bring you.">
          <AreaField label="Your goal" value={draft.creator_goal}
                     onChange={v => set('creator_goal', v)} privateField rows={4}
                     placeholder="Go full time by next summer. Two retainers rather than ten one-offs."
                     hint="Your manager reads this. Be specific — it is more useful than ambitious." />
        </Section>
      </Grid>

      {/* ── The outward-facing half ── */}
      <motion.div variants={rise}>
        <Card>
          <SectionTitle action="Media Kit" onAction={() => onNavigate?.('media-kit')}>
            What a brand sees
          </SectionTitle>
          <p style={{ fontSize: 14, color: D.dim, margin: 0, lineHeight: 1.65, maxWidth: '62ch' }}>
            Your name, bio, following, rate card and the brands you have worked with become your
            media kit. Your floor price, your dream brands, the categories you have ruled out and
            your goal never leave Signal.
          </p>
          {user.username && (
            <a
              href={mediaKitUrl(user.username)} target="_blank" rel="noreferrer"
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 7, marginTop: S[4],
                fontSize: 13.5, fontWeight: 600, color: D.accent, textDecoration: 'none',
              }}
            >
              <ExternalLink size={14} strokeWidth={2} aria-hidden />
              {mediaKitUrl(user.username).replace(/^https?:\/\//, '')}
            </a>
          )}
        </Card>
      </motion.div>
    </Page>
  );
}
