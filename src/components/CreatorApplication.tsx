/**
 * Signal — the creator application.
 *
 * WHAT THIS REPLACES. Registration asked for a name, a handle and a niche,
 * and everything a manager actually needs to judge somebody — rates, audience,
 * who they will not work with, what they have already done — was either asked
 * again in onboarding AFTER approval, or never asked at all. A manager was
 * approving people on the strength of one Instagram handle.
 *
 * FIVE STEPS, NOT ONE PAGE. Forty fields in a single column is a form people
 * abandon. The steps are grouped by what the creator is thinking about rather
 * than by which table the data lands in: who you are, what you make, where to
 * find you, how you work, who is watching.
 *
 * SAVED AT EVERY STEP. A creator filling this in on a phone between takes
 * will lose signal, get a call, close the tab. The draft is written on each
 * step change, so returning resumes rather than restarts.
 *
 * WHAT IS OPTIONAL IS MARKED OPTIONAL. Only the first step is mandatory: a
 * name, a country and one place to find them. Everything else improves the
 * application without blocking it, and a manager can ask for the rest through
 * "needs more information" rather than a creator guessing.
 */

import LanguagePicker from './shared/LanguagePicker';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, ArrowRight, Check, ChevronDown, Loader2, Send, Upload } from 'lucide-react';
import type { PendingRegistration, CreatorType } from '../types';
import { CREATOR_TYPE_LABEL } from '../types';
import { getMyApplication, getSignupHandles, saveApplication, type ApplicationDraft } from '../lib/db';
import { uploadProfileImage } from '../lib/uploadImage';
import {
  F, S, R, Field as KitField, TextareaField, Picker, ChipGroup, Stepper,
  CountryField, CityField, PhoneField, PrimaryButton, QuietButton,
  FormKitStyles, RequiredLegend, dialIsoForCountry, SignalWordmark,
} from './shared/formKit';
import { splitPhone, joinPhone, isoForCountryName, citiesForCountryName, COUNTRIES } from '../lib/geo';
import { countryName } from '../lib/metrics';
import { findCountryByName } from '../lib/countries';
import { readPdf, extractKit, KIT_PDF_MAX_BYTES, type KitExtract } from '../lib/kitImport';
import { LANGUAGES } from '../lib/languages';
import { GenderInput, CountriesInput, LanguagesInput } from './shared/AudienceInputs';
import { withCommas } from '../lib/numberInput';
import { Button, EASE_OUT } from './shared/ui';
import { SUPPORT_INTERESTS, interestLabels, NEED_MIN, NEED_MAX, OTHER_MAX } from '../lib/creatorNeeds';
import AiPanel from './shared/AiPanel';
import { t, tk } from '../lib/i18n';
import { applicationCoach } from '../lib/creatorAi';

interface Props {
  userId: string;
  email: string;
  /** Called once the application has been submitted. */
  onSubmitted: () => void;
}

const NICHES = [
  tk('Lifestyle'), tk('Fashion'), tk('Beauty'), tk('Fitness'), tk('Food'), tk('Finance'), tk('Tech'),
  tk('Gaming'), tk('Travel'), tk('Comedy'), tk('Music'), tk('Education'), tk('Parenting'), tk('Sport'),
];

// What YouTube is known for, offered alongside the shared list to YouTube
// creators. Stored like any other niche (text), so matching reads them.
const YT_NICHES = [tk('Entertainment'), tk('Vlogs'), tk('Commentary'), tk('Reviews & unboxing'), tk('Podcasts')];

const FORMATS = [
  tk('Short-form video'), tk('Long-form video'), tk('Photo & carousels'),
  tk('Livestream'), tk('Written / blog'), tk('Podcast'),
];

const CAMPAIGN_TYPES = [
  tk('Paid partnership'), tk('UGC / content only'), tk('Affiliate'),
  tk('Gifting'), tk('Brand ambassador'), tk('Event / appearance'),
];

// YouTube creators get YouTube's own words. Stored in the same free-text
// lists as everything else (content_formats, preferred_campaign_types), so
// existing records, the profile and admin views read them unchanged.
const YT_FORMATS = [tk('YouTube long-form videos'), tk('YouTube Shorts')];
const GENERIC_VIDEO_FORMATS = ['Short-form video', 'Long-form video'];
/** Stored as the code, shown as the words. */
const UPLOAD_FREQUENCY: [string, string][] = [
  ['several_weekly', tk('Several times a week')], ['weekly', tk('About once a week')],
  ['fortnightly', tk('Every couple of weeks')], ['monthly', tk('About once a month')],
  ['less_than_monthly', tk('Less than once a month')],
];
const YT_CAMPAIGN_TYPES = [
  tk('Sponsored integration'), tk('Dedicated sponsored video'), tk('Sponsored Shorts'),
  tk('Product review'), tk('Product placement'),
];

const AGE_RANGES = ['13–17', '18–24', '25–34', '35–44', '45–54', '55+'];

const STEPS = [tk('You'), tk('Your work'), tk('Where to find you'), tk('How you work'), tk('Your audience'), tk('What you need')] as const;

/** Categories only ever refused, never offered. Stored in English, shown via t(). */
const EXCLUDED_ONLY = [tk('Gambling'), tk('Alcohol'), tk('Vaping'), tk('Dating'), tk('Crypto'), tk('Weight loss')];

// ── Field primitives ──────────────────────────────────────────
//
// Thin adapters over the shared form kit. The application used to own its
// own field, textarea, select and chip group, all slightly different from
// the ones on the registration popup a creator had seen thirty seconds
// earlier — different heights, different radii, different idea of where a
// label goes. These keep the local call signatures so the five steps read
// the same, and hand the actual rendering to the kit.

function Field({
  label, hint, value, onChange, placeholder, type = 'text', id, inputMode, required, invalid,
}: {
  label: string; hint?: string; value: string; onChange: (v: string) => void;
  placeholder?: string; type?: string; id?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode'];
  required?: boolean; invalid?: boolean;
}) {
  return (
    <div style={{ marginBottom: S[5] }}>
      <KitField
        label={label} hint={hint} value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder} type={type} inputMode={inputMode}
        required={required} invalid={invalid}
        data-field={id}
      />
    </div>
  );
}

function Area({
  label, hint, value, onChange, placeholder, id, required, invalid,
}: {
  label: string; hint?: string; value: string; onChange: (v: string) => void;
  placeholder?: string; id?: string; required?: boolean; invalid?: boolean;
}) {
  return (
    <div style={{ marginBottom: S[5] }}>
      <TextareaField
        label={label} hint={hint} value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder} required={required} invalid={invalid}
        data-field={id}
      />
    </div>
  );
}

function SelectField({
  label, hint, value, onChange, options, placeholder, id, required, invalid,
}: {
  label: string; hint?: string; value: string; onChange: (v: string) => void;
  options: { value: string; label: string }[]; placeholder?: string; id?: string;
  required?: boolean; invalid?: boolean;
}) {
  void id;
  return (
    <div style={{ marginBottom: S[5] }}>
      <Picker
        label={label} hint={hint} value={value} onChange={onChange}
        options={options} placeholder={placeholder}
        required={required} invalid={invalid}
      />
    </div>
  );
}

function Chips({
  label, hint, options, selected, onToggle, single, max, required, invalid,
}: {
  label: string; hint?: string; options: readonly string[];
  selected: string[]; onToggle: (v: string) => void;
  single?: boolean; max?: number; required?: boolean; invalid?: boolean;
}) {
  return (
    <div style={{ marginBottom: S[5] }}>
      <ChipGroup
        label={label} hint={hint} options={options}
        selected={selected} onToggle={onToggle}
        single={single} max={max} required={required} invalid={invalid}
      />
    </div>
  );
}

/** "rate_card" → "Rate card", for the coach's tips. */
function humanField(k: string): string {
  const t = k.replace(/_/g, ' ').trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
}

function toggle(list: string[], v: string): string[] {
  return list.includes(v) ? list.filter(x => x !== v) : [...list, v];
}

/** Digits only. Returns undefined for empty, so "not said" stays distinct from 0. */
/** "80% women, 20% men" ⇄ the Women / Men / Other inputs. Old free text is read where it can be. */
function genderToInput(text: string | null | undefined): string {
  const t = (text ?? '').trim();
  if (!t) return '';
  if (t.startsWith('{')) return t;
  const pick = (re: RegExp) => { const m = t.match(re); return m ? Number(m[1]) : null; };
  const g = {
    women: pick(/(\d+(?:\.\d+)?)\s*%?\s*(?:women|female|f\b)/i) ?? pick(/(?:women|female)\D{0,3}(\d+(?:\.\d+)?)/i),
    men: pick(/(\d+(?:\.\d+)?)\s*%?\s*(?:men|male|m\b)/i) ?? pick(/(?:\bmen|\bmale)\D{0,3}(\d+(?:\.\d+)?)/i),
    other: pick(/(\d+(?:\.\d+)?)\s*%?\s*other/i),
  };
  return g.women == null && g.men == null && g.other == null ? t : JSON.stringify(g);
}
function genderFromInput(json: string): string | null {
  if (!json) return null;
  try {
    const g = JSON.parse(json) as { women: number | null; men: number | null; other: number | null };
    const parts = [g.women != null && `${g.women}% women`, g.men != null && `${g.men}% men`, g.other != null && `${g.other}% other`].filter(Boolean);
    return parts.length ? parts.join(', ') : null;
  } catch { return null; }
}
/** Country names ⇄ the country picker (names are what the application stores). */
function countriesToInput(names: string[] | null | undefined): string {
  const list = (names ?? []).map(n => findCountryByName(n)?.code ?? isoForCountryName(n)).filter((c): c is string => Boolean(c)).map(c => ({ c, p: null }));
  return list.length ? JSON.stringify(list) : '';
}
function countriesFromInput(json: string): string[] {
  if (!json) return [];
  try { return (JSON.parse(json) as { c: string }[]).map(x => countryName(x.c)).filter(Boolean); } catch { return []; }
}

/**
 * What a creator's own media kit can fill on this form — BLANK fields only;
 * anything they've typed stands. Values are mapped onto the form's own
 * options (a category the chips don't offer, or a country or language that
 * isn't on the list, is left for them to pick).
 */
function applicationFromKit(x: KitExtract, a: ApplicationDraft, categories: string[]): { patch: Partial<ApplicationDraft>; filled: string[] } {
  const patch: Partial<ApplicationDraft> = {};
  const filled: string[] = [];
  const blank = (v: unknown) => v == null || v === '' || (Array.isArray(v) && v.length === 0);
  const put = <K extends keyof ApplicationDraft>(k: K, v: ApplicationDraft[K] | null | undefined, label: string) => {
    if (blank(v) || !blank(a[k])) return;
    patch[k] = v as ApplicationDraft[K]; filled.push(label);
  };
  const pick = (list: string[], v: string) => list.find(o => o.toLowerCase() === v.trim().toLowerCase());

  put('bio', x.bio, t('Bio'));
  // "London, UK" → country (the form stores names) and, if it's on that country's list, the city.
  const parts = (x.location ?? '').split(',').map(p => p.trim()).filter(Boolean);
  const country = parts.map(p => findCountryByName(p)?.name).find(Boolean) ?? null;
  if (country && blank(a.country)) {
    put('country', country, t('Country'));
    const city = parts[0] && citiesForCountryName(country).find(c => c.toLowerCase() === parts[0].toLowerCase());
    if (city) put('city', city, t('City'));
  }
  const niches = x.niches.map(n => pick(categories, n)).filter((n): n is string => !!n);
  put('primary_niche', niches[0] ?? null, t('Main category'));
  put('niches', niches.slice(1), t('Other categories'));
  put('languages', x.languages.map(l => LANGUAGES.find(o => o.name.toLowerCase() === l.toLowerCase())?.name).filter((l): l is string => !!l), t('Languages'));
  put('portfolio_url', x.website, t('Website'));
  put('instagram_handle', x.instagram.handle, 'Instagram');
  put('tiktok_handle', x.tiktok.handle, 'TikTok');
  put('youtube_handle', x.youtube.handle, 'YouTube');
  put('instagram_followers', x.instagram.followers, t('Instagram followers'));
  put('tiktok_followers', x.tiktok.followers, t('TikTok followers'));
  put('youtube_subscribers', x.youtube.followers, t('YouTube subscribers'));
  put('average_views', x.youtube.avg_views ?? x.tiktok.avg_views ?? x.instagram.avg_views, t('Views'));
  put('shorts_average_views', x.youtube.avg_shorts_views, t('Shorts views'));
  const g = [x.audience.women != null && `${x.audience.women}% women`, x.audience.men != null && `${x.audience.men}% men`].filter(Boolean).join(', ');
  put('audience_gender_split', g || null, t('Audience gender'));
  const age = x.audience.age_range && AGE_RANGES.find(r => r.replace(/[–-]/g, '-') === x.audience.age_range!.replace(/[–—-]/g, '-').replace(/\s/g, ''));
  put('audience_age_range', age ?? null, t('Audience age'));
  put('audience_countries', x.audience.countries.map(c => findCountryByName(c.country)?.name).filter((c): c is string => !!c).slice(0, 5), t('Audience countries'));
  const sym = x.currency === 'USD' ? '$' : x.currency === 'EUR' ? '€' : x.currency && x.currency !== 'GBP' ? `${x.currency} ` : '£';
  const money = (n: number | null) => (n != null ? `${sym}${n.toLocaleString('en-GB')}` : null);
  const rates = [
    x.rates.instagram_reel != null && `Reel ${money(x.rates.instagram_reel)}`,
    x.rates.instagram_story != null && `Story set ${money(x.rates.instagram_story)}`,
    x.rates.tiktok_video != null && `TikTok video ${money(x.rates.tiktok_video)}`,
    x.rates.youtube_video != null && `YouTube video ${money(x.rates.youtube_video)}`,
    x.rates.notes,
  ].filter(Boolean).join(' · ');
  put('rate_card', rates || null, t('Rates'));
  put('previous_brands', x.past_brands.join(', ') || null, t('Brands worked with'));
  return { patch, filled };
}

function toCount(v: string): number | undefined {
  const d = v.replace(/[^0-9]/g, '');
  return d ? Math.min(Number(d), 2_000_000_000) : undefined;
}

/** Store handles bare; accept a pasted URL or an @name. */
function bareHandle(v: string): string {
  const t = v.trim();
  if (!t) return '';
  // youtube.com/channel/UC…, /c/name and /user/name carry the id one segment on.
  const m = t.match(/(?:instagram\.com|tiktok\.com|youtube\.com)\/(?:(?:channel|c|user)\/)?(?:@)?([^/?#]+)/i);
  return (m ? m[1] : t).replace(/^@+/, '');
}

export default function CreatorApplication({ userId, email, onSubmitted }: Props) {
  const reduce = useReducedMotion();
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);

  /**
   * The one field that stopped a step, so it can shake and say why.
   *
   * A name rather than a boolean, because "something on this step is
   * missing" is not useful on a step with seven fields. Cleared as soon as
   * anything is typed, so the shake happens once and does not follow the
   * person around.
   */
  const [invalid, setInvalid] = useState<string | null>(null);

  // The phone, split. Stored as one string because that is what anyone
  // ringing it needs; shown as two because that is how people type it.
  const [phoneIso, setPhoneIso] = useState('');
  const [phoneRest, setPhoneRest] = useState('');

  // One state object rather than forty useStates: this is a form, and the
  // draft that gets written is exactly this shape.
  const [a, setA] = useState<ApplicationDraft>({ email });
  const set = useCallback(<K extends keyof ApplicationDraft>(k: K, v: ApplicationDraft[K]) => {
    setA(prev => ({ ...prev, [k]: v }));
    setInvalid(null);
    setError('');
  }, []);

  useEffect(() => {
    let live = true;
    void Promise.all([getMyApplication(), getSignupHandles(userId)]).then(([existing, signup]) => {
      if (!live) return;
      // What sign-up asked lives on the profile too. Anyone whose sign-up
      // didn't reach this row (see createPendingRegistration) gets their
      // platform and handles filled in here instead of starting blank.
      // Only when the row has NO platform and NO handle — if the creator
      // already told the application something, that stands.
      const fromSignup = (row: Partial<PendingRegistration>) => (
        row.primary_platform || row.instagram_handle || row.tiktok_handle || row.youtube_handle ? {} : {
          instagram_handle: signup.instagram_handle || null,
          tiktok_handle: signup.tiktok_handle || null,
          youtube_handle: signup.youtube_handle || null,
          primary_platform: signup.primary_platform || null,
        });
      if (!existing) setA(prev => ({ ...prev, ...fromSignup({}), full_name: signup.full_name ?? prev.full_name, display_name: signup.full_name ?? prev.display_name }));
      if (existing) {
        const { id, created_at, reviewed_at, reviewed_by, ...rest } = existing as PendingRegistration;
        setA({
          ...rest,
          email: existing.email || email,
          // NOTHING GETS TYPED TWICE. Registration already asked what to call
          // them and where they post, and wrote both onto this row — so the
          // creator name starts as the name they just gave, and the handles
          // are already here. An empty box beside a question they answered a
          // minute ago reads as the product having forgotten.
          display_name: existing.display_name || existing.full_name || '',
          ...fromSignup(existing),
        });
        const split = splitPhone(existing.phone);
        setPhoneIso(split.iso || dialIsoForCountry(existing.country ?? ''));
        setPhoneRest(split.rest);
      }
      setLoading(false);
    });
    return () => { live = false; };
  }, [email, userId]);

  const persist = useCallback(async (submit: boolean) => {
    setSaving(true); setError('');
    const res = await saveApplication(userId, a, submit);
    setSaving(false);
    if (!res.ok) { setError(res.error ?? t('That did not save.')); return false; }
    return true;
  }, [userId, a]);

  const step0Complete = useMemo(() => Boolean(
    (a.display_name ?? a.full_name ?? '').trim() && (a.country ?? '').trim(),
  ), [a.display_name, a.full_name, a.country]);

  const hasSomewhereToLook = useMemo(() => Boolean(
    (a.instagram_handle ?? '').trim() || (a.tiktok_handle ?? '').trim() ||
    (a.youtube_handle ?? '').trim() || (a.portfolio_url ?? '').trim(),
  ), [a.instagram_handle, a.tiktok_handle, a.youtube_handle, a.portfolio_url]);

  // YouTube wording: shown when YouTube is the main platform or a channel is
  // given. "YouTube only" swaps shared wording for YouTube's; alongside
  // Instagram/TikTok the shared questions stay shared and YouTube's options
  // are added, never duplicated. Instagram/TikTok-only flows are untouched.
  const yt = a.primary_platform === 'YouTube' || Boolean((a.youtube_handle ?? '').trim());
  const others = Boolean((a.instagram_handle ?? '').trim() || (a.tiktok_handle ?? '').trim())
    || Boolean(a.primary_platform && a.primary_platform !== 'YouTube');
  const ytOnly = yt && !others;
  const makesShorts = yt && (a.content_formats ?? []).includes('YouTube Shorts');

  // ── Fill from their own media kit ──────────────────────────────────────────
  const [kitStage, setKitStage] = useState<'idle' | 'reading' | 'asking'>('idle');
  const [kitFilled, setKitFilled] = useState<string[] | null>(null);
  const [kitError, setKitError] = useState('');
  const kitInput = useRef<HTMLInputElement>(null);
  async function fillFromKit(file: File | undefined) {
    if (!file) return;
    setKitError(''); setKitFilled(null);
    if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) { setKitError(t('Choose a PDF of your media kit.')); return; }
    if (file.size > KIT_PDF_MAX_BYTES) { setKitError(t('That PDF is over 20 MB — try a smaller export.')); return; }
    try {
      setKitStage('reading');
      const { text, pages } = await readPdf(file);
      setKitStage('asking');
      const r = await extractKit(text, pages, 'applicant');
      setKitStage('idle');
      if (!r.ok || !r.data) { setKitError(r.error ?? t('Couldn’t read your kit — you can fill the form in yourself.')); return; }
      const x = r.data;
      const isYt = yt || !!x.youtube.handle;
      const { patch, filled } = applicationFromKit(x, a, isYt ? [...NICHES, ...YT_NICHES] : NICHES);
      if (!a.primary_platform) {
        const found = ([['Instagram', x.instagram.handle], ['TikTok', x.tiktok.handle], ['YouTube', x.youtube.handle]] as const).filter(([, h]) => h);
        if (found.length === 1) patch.primary_platform = found[0][0];
      }
      setA(prev => ({ ...prev, ...patch }));
      setKitFilled(filled);
    } catch (e) {
      console.error('[application] kit:', (e as Error).message);
      setKitStage('idle');
      setKitError(t('That PDF couldn’t be opened. Is it password-protected?'));
    }
  }

  /** The country's ISO code, which the phone's dialling code must match. */
  const countryIso = useMemo(() => dialIsoForCountry(a.country ?? ''), [a.country]);

  const emailLooksReal = useMemo(
    () => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test((a.email ?? '').trim()),
    [a.email],
  );

  const canSubmit = step0Complete && emailLooksReal && hasSomewhereToLook
    && Boolean(a.terms_accepted_at) && Boolean(a.review_consent_at) && Boolean(a.adult_confirmed_at);

  /**
   * What each step insists on, in the order the eye reads it.
   *
   * A list rather than a chain of ifs, because the FIELD is the answer: the
   * form shakes that field and says what belongs in it. "Something is
   * missing" on a step with seven boxes is not help.
   */
  const REQUIRED: Record<number, { field: string; ok: () => boolean; say: string }[]> = {
    0: [
      { field: 'display_name', ok: () => Boolean((a.display_name ?? '').trim()),
        say: t('What should brands call you? A first name is plenty.') },
      { field: 'email', ok: () => emailLooksReal,
        say: t('That email address does not look right — every decision is sent to it.') },
      { field: 'country', ok: () => Boolean((a.country ?? '').trim()),
        say: t('Pick your country. Brands filter by where you are.') },
      // Optional to give, but if given it has to be reachable: a number with
      // another country's code is either a typo or unringable, and finding
      // that out on the day of a shoot is the expensive way.
      { field: 'phone', ok: () => !phoneRest.trim() || Boolean(countryIso),
        say: t('Pick your country first — the dialling code comes from it.') },
    ],
    1: [
      { field: 'bio', ok: () => (a.bio ?? '').trim().length >= 10,
        say: t('A line or two about what you make — this is the first thing a brand reads.') },
      { field: 'primary_niche', ok: () => Boolean(a.primary_niche),
        say: t('Pick the one category you would lead with.') },
    ],
    2: [
      { field: 'handles', ok: () => hasSomewhereToLook,
        say: t('Signal needs somewhere to see your work — a handle, or a link to your portfolio.') },
    ],
    3: [],
    4: [],
    5: [
      { field: 'signal_need', ok: () => (a.signal_need ?? '').trim().length >= NEED_MIN,
        say: t('Tell us, in a sentence, the one thing you need most from Signal.') },
      { field: 'support_other', ok: () => !(a.support_interests ?? []).includes('other') || Boolean((a.support_other ?? '').trim()),
        say: t('You ticked Other — tell us briefly what it is.') },
    ],
  };

  /** Stops on the FIRST thing missing, so one fix at a time. */
  function firstMissing(onStep: number) {
    return (REQUIRED[onStep] ?? []).find(r => !r.ok());
  }

  async function next() {
    const missing = firstMissing(step);
    if (missing) {
      setInvalid(missing.field);
      setError(missing.say);
      return;
    }
    if (await persist(false)) { setInvalid(null); setStep(s => Math.min(s + 1, STEPS.length - 1)); }
  }

  async function submit() {
    // Every step, not just this one — somebody can reach the end with an
    // earlier step half-done by coming back to a saved draft.
    for (let i = 0; i < STEPS.length; i++) {
      const missing = firstMissing(i);
      if (missing) {
        setStep(i);
        setInvalid(missing.field);
        setError(missing.say);
        return;
      }
    }
    if (!a.adult_confirmed_at) {
      setInvalid('consent');
      setError(t('Signal is for people aged 18 or over. Tick the box just above to confirm you are.'));
      return;
    }
    if (!a.terms_accepted_at || !a.review_consent_at) {
      setInvalid('consent');
      setError(t('Tick both boxes just above to say you are happy for Signal to review this.'));
      return;
    }
    if (await persist(true)) onSubmitted();
  }

  /**
   * What the application coach reads. Only the answers it judges — never the
   * email or phone, which say nothing about the application's strength.
   */
  function coachFields(): Record<string, unknown> {
    const niches = [a.primary_niche, ...(a.niches ?? [])].filter((x): x is string => Boolean(x));
    return {
      display_name: a.display_name ?? '', bio: a.bio ?? '', primary_platform: a.primary_platform ?? '',
      instagram_handle: a.instagram_handle ?? '', tiktok_handle: a.tiktok_handle ?? '', youtube_handle: a.youtube_handle ?? '',
      niches: niches.join(', '), creator_type: a.creator_type ?? '',
      rate_card: a.rate_card ?? '', previous_brands: a.previous_brands ?? '', dream_brands: a.dream_brands ?? '',
      excluded_categories: (a.excluded_categories ?? []).join(', '), city: a.city ?? '', country: a.country ?? '',
      available_for_paid: a.available_for_paid ? 'yes' : 'no',
    };
  }

  async function pickAvatar(file: File) {
    setAvatarBusy(true); setError('');
    const res = await uploadProfileImage(userId, file, 'avatar');
    setAvatarBusy(false);
    if (!res.ok) { setError(res.error ?? t('That image did not upload.')); return; }
    set('avatar_url', res.url ?? null);
  }

  if (loading) {
    return <div style={{ background: F.page, minHeight: '100svh' }} />;
  }

  return (
    // F.page, not --bg-base. This screen and the registration popup are
    // thirty seconds apart in a creator's life and were two different shades
    // of dark with two different accents.
    <div style={{ background: F.page, minHeight: '100svh', padding: `${S[7]}px ${S[4]}px 96px` }}>
      <FormKitStyles />
      <div style={{ maxWidth: 640, margin: '0 auto' }}>

        <header style={{ marginBottom: S[6] }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
            <SignalWordmark />
            <LanguagePicker compact id="application-language" />
          </div>
          <h1 style={{
            fontSize: 'clamp(28px, 4vw, 34px)', fontWeight: 800, letterSpacing: '-0.025em',
            color: F.text, margin: `${S[4]}px 0 ${S[2]}px`, lineHeight: 1.1,
          }}>
            {t('Apply to Signal')}
          </h1>
          <p style={{ fontSize: 15, lineHeight: 1.65, color: F.dim, margin: 0, maxWidth: '52ch' }}>
            {t('We read every application ourselves. It takes about five minutes, it saves as you go, and applying does not commit you to anything.')}
          </p>

          <div style={{ marginTop: S[6], overflowX: 'auto', paddingBottom: S[2] }}>
            <Stepper
              steps={STEPS.map(s => t(s))}
              current={step}
              // Only backwards. Jumping forward past a step that has not been
              // filled in is how people arrive at the end with holes behind
              // them.
              onJump={i => { if (i < step) { setInvalid(null); setError(''); setStep(i); } }}
            />
          </div>
        </header>

        {error && (
          <p role="alert" style={{
            fontSize: 14, color: F.danger, lineHeight: 1.55,
            margin: `0 0 ${S[5]}px`, padding: `${S[3]}px ${S[4]}px`,
            background: 'rgba(240,104,94,0.10)', border: '1px solid rgba(240,104,94,0.28)',
            borderRadius: R.panel,
          }}>
            {error}
          </p>
        )}

        <motion.div
          key={step}
          initial={reduce ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: EASE_OUT }}
        >
          {step === 0 && (
            <>
              {/* A creator with a media kit shouldn't type it all out again. */}
              <div style={{ marginBottom: 'var(--s-5)', padding: 16, borderRadius: 'var(--r-inner)', border: '1px dashed var(--border-hi)', display: 'grid', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                  <div style={{ flex: 1, minWidth: 200 }}>
                    <p style={{ margin: 0, fontSize: 14.5, fontWeight: 700, color: 'var(--text-primary)' }}>{t('Have a media kit? Let it fill this in.')}</p>
                    <p style={{ margin: '3px 0 0', fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                      {t('Upload your media kit PDF and Signal fills in what it can — only the boxes you haven’t answered. You check everything before you submit.')}
                    </p>
                  </div>
                  <input ref={kitInput} type="file" accept="application/pdf,.pdf" hidden onChange={e => { void fillFromKit(e.target.files?.[0]); e.target.value = ''; }} />
                  <button type="button" onClick={() => kitInput.current?.click()} disabled={kitStage !== 'idle'}
                    style={{ minHeight: 42, padding: '0 16px', borderRadius: 'var(--r-pill)', border: 'none', cursor: 'pointer', fontFamily: 'inherit', fontWeight: 700, fontSize: 14,
                             display: 'inline-flex', alignItems: 'center', gap: 8, background: 'var(--primary)', color: 'var(--on-primary)' }}>
                    {kitStage !== 'idle' ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <Upload size={15} aria-hidden />}
                    {kitStage === 'reading' ? t('Opening your kit…') : kitStage === 'asking' ? t('Reading your kit…') : t('Upload media kit')}
                  </button>
                </div>
                {kitError && <p role="alert" style={{ margin: 0, fontSize: 13, color: 'var(--danger)' }}>{kitError}</p>}
                {kitFilled && (
                  <p role="status" style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55, display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                    {kitFilled.length > 0 && <Check size={15} aria-hidden style={{ color: 'var(--success)', flexShrink: 0, marginTop: 2 }} />}
                    <span>{kitFilled.length
                      ? t('Filled in {n} answers from your kit: {list}. Check each step as you go.', { n: kitFilled.length, list: kitFilled.join(', ') })
                      : t('Your kit didn’t add anything new — the boxes it covers are already answered.')}</span>
                  </p>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--s-3)', marginBottom: 'var(--s-4)' }}>
                <div aria-hidden style={{
                  width: 64, height: 64, borderRadius: 'var(--r-lg)', overflow: 'hidden', flexShrink: 0,
                  background: 'var(--bg-elevated)', border: '1px solid var(--border)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  {a.avatar_url
                    ? <img src={a.avatar_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    : <Upload size={18} strokeWidth={1.8} style={{ color: 'var(--text-faint)' }} />}
                </div>
                <div>
                  <Button tone="secondary" onClick={() => fileRef.current?.click()} disabled={avatarBusy}>
                    {avatarBusy ? t('Uploading…') : a.avatar_url ? t('Change photo') : t('Add a photo')}
                  </Button>
                  <p style={{ fontSize: 12, color: 'var(--text-faint)', margin: '6px 0 0' }}>
                    {t('Optional, but it is the first thing a brand sees.')}
                  </p>
                </div>
                <input
                  ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={e => { const f = e.target.files?.[0]; if (f) void pickAvatar(f); e.target.value = ''; }}
                  style={{ display: 'none' }}
                />
              </div>

              <Field id="display_name" label={t('Creator name')} hint={t('What people know you as.')}
                value={a.display_name ?? ''} onChange={v => set('display_name', v)}
                placeholder="Jamie Smith" required invalid={invalid === 'display_name'} />
              <Field id="legal_name" label={t('Full legal name')} hint={t('For contracts and payments. Optional now.')}
                value={a.legal_name ?? ''} onChange={v => set('legal_name', v)} placeholder="Jamie Anne Smith" />
              <Field id="email" label={t('Email')} type="email" inputMode="email"
                hint={t('Every decision about this application is sent here.')}
                value={a.email ?? ''} onChange={v => set('email', v)} placeholder="you@example.com"
                required invalid={invalid === 'email'} />

              {/* The dialling code and the rest, not one free-text box. A
                  number typed as "0773537511" cannot be rung from outside the
                  country, and nobody finds out until somebody tries. */}
              <div style={{ marginBottom: S[5] }}>
                <PhoneField
                  label={t('Phone')}
                  hint={t('Optional. Useful when a shoot date moves.')}
                  iso={countryIso || phoneIso}
                  lockedTo={countryIso || undefined}
                  rest={phoneRest}
                  onIso={v => {
                    setPhoneIso(v); set('phone', joinPhone(v, phoneRest));
                    // Picking the dialling code first fills in the country
                    // (and its capital as the city) — both still editable.
                    const name = COUNTRIES.find(c => c.code === v)?.name;
                    if (name && !a.country) {
                      set('country', name);
                      if (!a.city) set('city', citiesForCountryName(name)[0] ?? null);
                    }
                  }}
                  onRest={v => { setPhoneRest(v); set('phone', joinPhone(countryIso || phoneIso, v)); }}
                  invalid={invalid === 'phone'}
                />
              </div>

              <div style={{ marginBottom: S[5] }}>
                <CountryField
                  value={a.country ?? ''}
                  onChange={v => {
                    set('country', v);
                    // The city list belongs to the country: start them on its
                    // capital (they can pick another), rather than leaving a
                    // city from the previous country.
                    set('city', citiesForCountryName(v)[0] ?? null);
                    // The dialling code is the country's, full stop. A number
                    // kept from a previous country is rewritten to the new
                    // one rather than left contradicting the field above it.
                    const nextIso = dialIsoForCountry(v);
                    setPhoneIso(nextIso);
                    if (phoneRest) set('phone', joinPhone(nextIso, phoneRest));
                  }}
                  required
                  invalid={invalid === 'country'}
                />
              </div>

              <div style={{ marginBottom: S[5] }}>
                <CityField
                  country={a.country ?? ''}
                  value={a.city ?? ''}
                  onChange={v => set('city', v || null)}
                />
              </div>

            </>
          )}

          {step === 1 && (
            <>
              <Area id="bio" label={t('Short bio')} required invalid={invalid === 'bio'}
                hint={t('Two or three lines. What you make, and who it is for.')}
                value={a.bio ?? ''} onChange={v => set('bio', v)}
                placeholder={t('I post strength training for people who train at home…')} />

              <Chips label={t('Main category')} hint={t('The one you would lead with.')} options={yt ? [...NICHES, ...YT_NICHES] : NICHES} single
                required invalid={invalid === 'primary_niche'}
                selected={a.primary_niche ? [a.primary_niche] : []}
                onToggle={v => set('primary_niche', a.primary_niche === v ? null : v)} />

              <Chips label={t('Anything else you cover')} options={yt ? [...NICHES, ...YT_NICHES] : NICHES}
                selected={a.niches ?? []} onToggle={v => set('niches', toggle(a.niches ?? [], v))} />

              <Chips
                label={t('What kind of creator are you')}
                options={(['ugc', 'influencer', 'both'] as CreatorType[]).map(k => CREATOR_TYPE_LABEL[k])}
                single
                selected={a.creator_type ? [CREATOR_TYPE_LABEL[a.creator_type]] : []}
                onToggle={v => {
                  const key = (Object.keys(CREATOR_TYPE_LABEL) as CreatorType[])
                    .find(k => CREATOR_TYPE_LABEL[k] === v) ?? null;
                  set('creator_type', a.creator_type === key ? null : key);
                }}
              />

              <Chips label={t('Formats you make')}
                hint={yt ? t('On YouTube, pick long-form videos, Shorts, or both — brands plan campaigns very differently for each.') : undefined}
                options={ytOnly
                  // YouTube-only: YouTube's own words in place of the generic video
                  // formats (still shown if an earlier draft picked one).
                  ? [...YT_FORMATS, ...FORMATS.filter(f => !GENERIC_VIDEO_FORMATS.includes(f) || (a.content_formats ?? []).includes(f))]
                  : yt ? [...FORMATS, ...YT_FORMATS] : FORMATS}
                selected={a.content_formats ?? []}
                onToggle={v => set('content_formats', toggle(a.content_formats ?? [], v))} />

              <div style={{ marginBottom: S[5], display: 'grid', gap: 8 }}>
                <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>{t('Languages you create in')}</span>
                <LanguagesInput idPrefix="app-languages" value={a.languages ?? []} onChange={v => set('languages', v)} />
              </div>
            </>
          )}

          {step === 2 && (
            <div className={invalid === 'handles' ? 'signal-shake' : undefined}>
              <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', margin: '0 0 var(--s-4)', lineHeight: 1.6 }}>
                {t('Give us at least one place to see your work. Paste a link or a handle — either is fine.')}
              </p>
              <Field id="ig" label="Instagram" value={a.instagram_handle ?? ''}
                onChange={v => { set('instagram_handle', bareHandle(v)); if (/^https?:/i.test(v)) set('instagram_url', v.trim()); }}
                placeholder="@yourname" />
              <Field id="tt" label="TikTok" value={a.tiktok_handle ?? ''}
                onChange={v => { set('tiktok_handle', bareHandle(v)); if (/^https?:/i.test(v)) set('tiktok_url', v.trim()); }}
                placeholder="@yourname" />
              <Field id="yt" label={t('YouTube channel')} value={a.youtube_handle ?? ''}
                onChange={v => { set('youtube_handle', bareHandle(v)); if (/^https?:/i.test(v)) set('youtube_url', v.trim()); }}
                placeholder="youtube.com/@yourchannel" />
              <Field id="portfolio" label={t('Portfolio or website (optional)')} type="url" inputMode="url"
                value={a.portfolio_url ?? ''} onChange={v => set('portfolio_url', v)}
                placeholder="https://yourwebsite.com" />
              <Field id="mediakit" label={t('Media kit link (optional)')} type="url" inputMode="url"
                value={a.media_kit_url ?? ''} onChange={v => set('media_kit_url', v)}
                placeholder="https://yourwebsite.com" />
            </div>
          )}

          {step === 3 && (
            <>
              <Area id="rate_card" label={t('Your rates (optional)')}
                hint={t('However you normally quote. A range is fine — this is not binding.')}
                value={a.rate_card ?? ''} onChange={v => set('rate_card', v)}
                placeholder={ytOnly ? t('Integration £600 · Dedicated video £1,500 · Shorts £300')
                  : yt ? t('Reel £800 · YouTube integration £600 · Shorts £300')
                  : t('Reel £800 · Story set £250 · UGC from £400')} />

              <Chips label={ytOnly ? t('What types of YouTube brand partnerships are you open to?') : t('Work you want')}
                hint={yt && !ytOnly ? t('Includes YouTube integrations, dedicated videos and Shorts.') : undefined}
                options={yt ? [...CAMPAIGN_TYPES, ...YT_CAMPAIGN_TYPES] : CAMPAIGN_TYPES}
                selected={a.preferred_campaign_types ?? []}
                onToggle={v => set('preferred_campaign_types', toggle(a.preferred_campaign_types ?? [], v))} />

              <Chips label={t('Categories you like working with')} options={NICHES}
                selected={a.preferred_brand_categories ?? []}
                onToggle={v => set('preferred_brand_categories', toggle(a.preferred_brand_categories ?? [], v))} />

              {/*
                The single most commercially important answer on this form.
                Putting a creator in front of a brand they have refused costs
                Signal both relationships at once, so it is asked plainly and
                given its own prominence rather than buried as a text note.
              */}
              <Chips
                label={t('Categories you will NOT promote')}
                hint={t('We will never put you forward for these.')}
                options={[...NICHES, ...EXCLUDED_ONLY]}
                selected={a.excluded_categories ?? []}
                onToggle={v => set('excluded_categories', toggle(a.excluded_categories ?? [], v))}
              />

              <Area id="previous" label={ytOnly ? t('Have you worked with brands on YouTube before? Which ones? (optional)') : t('Brands you have worked with (optional)')}
                value={a.previous_brands ?? ''} onChange={v => set('previous_brands', v)}
                placeholder="Gymshark, MyProtein" />
              <Area id="dream" label={t('Brands you would love us to approach (optional)')}
                value={a.dream_brands ?? ''} onChange={v => set('dream_brands', v)}
                placeholder="Nike, Glossier, Sky Sports" />

              <label style={{
                display: 'flex', alignItems: 'center', gap: 10, minHeight: 44,
                fontSize: 14, color: 'var(--text-secondary)', cursor: 'pointer',
              }}>
                <input type="checkbox" checked={a.available_for_paid ?? false}
                  onChange={e => set('available_for_paid', e.target.checked)}
                  style={{ width: 18, height: 18, accentColor: 'var(--accent)' }} />
                {t('I am available for paid campaigns right now')}
              </label>
            </>
          )}

          {step === 5 && (
            <>
              <h3 style={{ fontSize: 17, fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 6px', letterSpacing: '-0.01em' }}>
                {t('Before you finish — tell us what would genuinely make Signal useful to you.')}
              </h3>
              <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', margin: '0 0 var(--s-4)', lineHeight: 1.6 }}>
                {t('Not your stats — what you actually want help with. There are no right answers; it’s how we work out where to start with you.')}
              </p>

              <Area id="signal_need" label={t('What is the one thing you need most from Signal right now?')} required
                invalid={invalid === 'signal_need'}
                hint={t('In your own words. For example: more brand opportunities, help with editing, making sense of your analytics, better engagement, or someone to talk to brands for you.')}
                value={a.signal_need ?? ''} onChange={v => set('signal_need', v.slice(0, NEED_MAX))}
                placeholder={t('e.g. I get views but not much engagement, and I\'d love my first proper fashion brand deal.')} />

              <Chips label={t('What would you most like Signal to help you with?')} hint={t('Pick as many as you like.')}
                options={SUPPORT_INTERESTS.map(i => i.label)}
                selected={interestLabels(a.support_interests).map(l => l.replace(/^Other: .*/, 'Other'))}
                onToggle={label => {
                  const key = SUPPORT_INTERESTS.find(i => i.label === label)?.key;
                  if (!key) return;
                  const cur = a.support_interests ?? [];
                  set('support_interests', cur.includes(key) ? cur.filter(k => k !== key) : [...cur, key]);
                }} />
              {(a.support_interests ?? []).includes('other') && (
                <Field id="support_other" label={t('Other — what is it?')} required invalid={invalid === 'support_other'}
                  value={a.support_other ?? ''} onChange={v => set('support_other', v.slice(0, OTHER_MAX))}
                  placeholder={t('e.g. Help starting a podcast')} />
              )}
              {(a.support_interests ?? []).includes('production_support') && (
                <p style={{ fontSize: 12.5, color: 'var(--text-faint)', margin: '-8px 0 var(--s-4)', lineHeight: 1.55 }}>
                  {t('Signal sometimes supports production or costs for specific projects, where we think it’s right for both of us. It isn’t guaranteed and isn’t a fund, salary or loan.')}
                </p>
              )}
              <div style={{
                marginTop: 'var(--s-5)', paddingTop: 'var(--s-4)',
                borderTop: '1px solid var(--border)', display: 'grid', gap: 'var(--s-3)',
              }}>
                {/* Recorded as timestamps, not booleans: when somebody agreed
                    matters as much as that they did. */}
                <label style={{ display: 'flex', gap: 10, fontSize: 13.5, color: 'var(--text-secondary)', cursor: 'pointer', lineHeight: 1.55 }}>
                  <input type="checkbox" checked={Boolean(a.adult_confirmed_at)}
                    onChange={e => set('adult_confirmed_at', e.target.checked ? new Date().toISOString() : null)}
                    style={{ width: 18, height: 18, accentColor: 'var(--accent)', flexShrink: 0, marginTop: 2 }} />
                  <span>{t('I confirm I am 18 or over.')}</span>
                </label>
                <label style={{ display: 'flex', gap: 10, fontSize: 13.5, color: 'var(--text-secondary)', cursor: 'pointer', lineHeight: 1.55 }}>
                  <input type="checkbox" checked={Boolean(a.review_consent_at)}
                    onChange={e => set('review_consent_at', e.target.checked ? new Date().toISOString() : null)}
                    style={{ width: 18, height: 18, accentColor: 'var(--accent)', flexShrink: 0, marginTop: 2 }} />
                  <span>
                    {t('I am happy for Signal to review this application and look at my public accounts. I understand applying does not guarantee acceptance, and acceptance does not guarantee campaigns.')}
                  </span>
                </label>
                <label style={{ display: 'flex', gap: 10, fontSize: 13.5, color: 'var(--text-secondary)', cursor: 'pointer', lineHeight: 1.55 }}>
                  <input type="checkbox" checked={Boolean(a.terms_accepted_at)}
                    onChange={e => set('terms_accepted_at', e.target.checked ? new Date().toISOString() : null)}
                    style={{ width: 18, height: 18, accentColor: 'var(--accent)', flexShrink: 0, marginTop: 2 }} />
                  <span>
                    {t('I accept Signal’s')}{' '}
                    <a href="/terms" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent-text)' }}>{t('Terms')}</a>
                    {' '}{t('and')}{' '}
                    <a href="/privacy" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent-text)' }}>{t('Privacy Policy')}</a>.
                  </span>
                </label>
                <p style={{ fontSize: 11.5, color: 'var(--text-faint)', margin: 0, lineHeight: 1.55 }}>
                  {t('The creator agreement is separate and comes later, if we work together. Nothing here signs it.')}
                </p>
              </div>
            </>
          )}

          {step === 4 && (
            <>
              <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', margin: '0 0 var(--s-4)', lineHeight: 1.6 }}>
                {t('Your own figures are fine here. We check them against your accounts before putting you forward, so approximate is better than blank and better than flattering.')}
              </p>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 'var(--s-3)' }}>
                <Field id="igf" label={t('Instagram followers')} inputMode="numeric"
                  value={withCommas(a.instagram_followers)}
                  onChange={v => set('instagram_followers', toCount(v) ?? null)} placeholder="24,800" />
                <Field id="ttf" label={t('TikTok followers')} inputMode="numeric"
                  value={withCommas(a.tiktok_followers)}
                  onChange={v => set('tiktok_followers', toCount(v) ?? null)} placeholder="51,200" />
                <Field id="yts" label={t('YouTube subscribers')} inputMode="numeric"
                  value={withCommas(a.youtube_subscribers)}
                  onChange={v => set('youtube_subscribers', toCount(v) ?? null)} placeholder="8,900" />
                <Field id="avgv" label={ytOnly ? t('Typical views on recent YouTube videos') : t('Average views')} inputMode="numeric"
                  hint={ytOnly ? (makesShorts ? t('Your long-form videos. Shorts have their own box.') : t('Your recent long-form videos.'))
                    : yt ? t('On YouTube, your recent long-form videos.') : undefined}
                  value={withCommas(a.average_views)}
                  onChange={v => set('average_views', toCount(v) ?? null)} placeholder="32,000" />
              </div>

              {/* Shorts perform so differently from long-form that one number
                  misleads — asked only of creators who said they make Shorts. */}
              {makesShorts && (
                <Field id="shortsv" label={t('Typical views on recent Shorts (optional)')} inputMode="numeric"
                  value={withCommas(a.shorts_average_views)}
                  onChange={v => set('shorts_average_views', toCount(v) ?? null)} placeholder="15,000" />
              )}
              {yt && (
                <Chips label={t('How often do you typically upload to YouTube?')} single
                  options={UPLOAD_FREQUENCY.map(([, label]) => label)}
                  selected={UPLOAD_FREQUENCY.filter(([code]) => code === a.upload_frequency).map(([, label]) => label)}
                  onToggle={label => {
                    const code = UPLOAD_FREQUENCY.find(([, l]) => l === label)?.[0] ?? null;
                    set('upload_frequency', a.upload_frequency === code ? null : code);
                  }} />
              )}

              <Chips label={t('Main audience age')} options={AGE_RANGES} single
                selected={a.audience_age_range ? [a.audience_age_range] : []}
                onToggle={v => set('audience_age_range', a.audience_age_range === v ? null : v)} />

              {/* The same inputs as the analytics page, so figures are numbers and
                  countries are real countries — but still stored the way the
                  application always has: readable text, and country names. */}
              <div style={{ marginBottom: S[5], display: 'grid', gap: 8 }}>
                <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>{t('Audience gender split (optional)')}</span>
                <GenderInput idPrefix="app-gender" value={genderToInput(a.audience_gender_split)}
                  onChange={v => set('audience_gender_split', genderFromInput(v))} />
              </div>
              <div style={{ marginBottom: S[5], display: 'grid', gap: 8 }}>
                <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>{t('Main audience countries (optional)')}</span>
                <CountriesInput idPrefix="app-countries" shares={false} value={countriesToInput(a.audience_countries)}
                  onChange={v => set('audience_countries', countriesFromInput(v))} />
              </div>

            </>
          )}
        </motion.div>

        {/* A second reader before the real one. It only points at what is thin
            or missing; it never writes answers or suggests rates, and the form
            submits exactly the same whether or not it is used. */}
        {step === STEPS.length - 1 && (
          <div style={{ marginTop: S[5] }}>
            <AiPanel<{ tips: { field: string; tip: string }[] }>
              title={t('How strong is your application?')}
              action={t('Check my application')}
              run={() => applicationCoach(coachFields())}
            >
              {d => (
                <ul style={{ margin: '4px 0 0', paddingLeft: 18, display: 'grid', gap: 6 }}>
                  {d.tips.map((tip, i) => (
                    <li key={i}>
                      {tip.field && <strong style={{ color: 'var(--text-primary)' }}>{humanField(tip.field)}: </strong>}
                      {tip.tip}
                    </li>
                  ))}
                </ul>
              )}
            </AiPanel>
          </div>
        )}

        {/* ── Navigation ── */}
        <div style={{
          display: 'flex', gap: S[2], flexWrap: 'wrap', alignItems: 'center',
          marginTop: S[6], paddingTop: S[5], borderTop: `1px solid ${F.line}`,
        }}>
          {step > 0 && (
            <QuietButton onClick={() => { setError(''); setInvalid(null); setStep(s => s - 1); }} disabled={saving}>
              <ArrowLeft size={15} strokeWidth={2} aria-hidden /> {t('Back')}
            </QuietButton>
          )}
          {step < STEPS.length - 1 ? (
            <PrimaryButton onClick={() => void next()} disabled={saving}>
              {saving ? t('Saving…') : <>{t('Continue')} <ArrowRight size={15} strokeWidth={2.2} aria-hidden /></>}
            </PrimaryButton>
          ) : (
            <PrimaryButton onClick={() => void submit()} disabled={saving}>
              {saving ? t('Sending…') : <>{t('Submit application')} <Send size={15} strokeWidth={2} aria-hidden /></>}
            </PrimaryButton>
          )}
          <QuietButton onClick={() => void persist(false)} disabled={saving}>
            <Check size={15} strokeWidth={2} aria-hidden /> {t('Save and finish later')}
          </QuietButton>
        </div>

        {/*
          THE SAME MESSAGE, WHERE THE PERSON IS LOOKING.

          The alert at the top is a long way above this button by step five.
          Pressing Continue with something missing set that message and
          nothing else moved, so the button read as dead — it was working
          perfectly and reporting into empty space.

          aria-hidden because the copy at the top already carries role="alert"
          and announcing it twice is worse than not announcing it.
        */}
        {error && (
          <p aria-hidden style={{ fontSize: 14, color: F.danger, margin: `${S[3]}px 0 0`, lineHeight: 1.55 }}>
            {error}
          </p>
        )}

        <div style={{ marginTop: S[5] }}><RequiredLegend /></div>

        <p style={{ fontSize: 12.5, color: F.faint, margin: `${S[2]}px 0 0`, lineHeight: 1.6 }}>
          {t('Saved automatically as you move through the steps. You can close this and come back.')}
        </p>
      </div>
    </div>
  );
}
