import type { ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  CalendarDays,
  CheckCircle2,
  Clock3,
  FileText,
  Wallet,
} from 'lucide-react';
import { motionVariants, rise, riseSmall, stagger, inView } from './motion';
import { t, tk } from '../../lib/i18n';

/**
 * Presentation-only previews of the Signal platform.
 *
 * These mirror the STRUCTURE and the real vocabulary of the authenticated
 * product — opportunities, campaigns, deliverables, money, performance — so
 * the marketing claim matches what a creator actually signs into. They are
 * rendered in the public site's monochrome system rather than the app's
 * indigo one, so the page still reads as a single design system.
 *
 * Deliberately NOT imported from src/components/creator/*: those components
 * are bound to db.ts, Supabase and a Profile, and pulling them onto a public
 * page would drag authenticated data access into an unauthenticated bundle.
 *
 * Everything below is static, generic and hard-coded. No creator names, no
 * brand names, no real figures, no network calls. See PLACEHOLDERS in the
 * final report.
 */

// ── Shared chrome ──────────────────────────────────────────────────────────

function Panel({
  children,
  label,
  tone = 'ink',
}: {
  children: ReactNode;
  label: string;
  tone?: 'ink' | 'paper';
}) {
  const onInk = tone === 'ink';
  return (
    <div
      style={{
        border: `1px solid ${onInk ? 'var(--pub-ink-line)' : 'var(--pub-paper-line)'}`,
        // Near-white, not #fff — same reason as the form fields.
        background: onInk ? '#0f0f0f' : '#fdfdfb',
        borderRadius: 4,
        overflow: 'hidden',
      }}
    >
      {/* Caption bar — states plainly that this is an interface preview, so a
          visitor never reads the sample content as a real account. */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          padding: '10px 16px',
          borderBottom: `1px solid ${onInk ? 'var(--pub-ink-line-soft)' : 'var(--pub-paper-line-soft)'}`,
        }}
      >
        <span
          className="pub-kicker"
          style={{ color: onInk ? 'var(--pub-on-ink-faint)' : 'var(--pub-on-paper-faint)' }}
        >
          {label}
        </span>
        <span
          style={{
            fontSize: 10,
            letterSpacing: '0.16em',
            textTransform: 'uppercase',
            fontWeight: 600,
            color: onInk ? 'var(--pub-on-ink-faint)' : 'var(--pub-on-paper-faint)',
          }}
        >
          {t('Interface preview')}
        </span>
      </div>
      {children}
    </div>
  );
}

function Meta({ children, onInk }: { children: ReactNode; onInk: boolean }) {
  return (
    <span
      style={{
        fontSize: 11,
        fontWeight: 600,
        letterSpacing: '0.04em',
        color: onInk ? 'var(--pub-on-ink-faint)' : 'var(--pub-on-paper-faint)',
      }}
    >
      {children}
    </span>
  );
}

// ── Creator workspace ──────────────────────────────────────────────────────

const WORKSPACE_ROWS = [
  {
    icon: FileText,
    title: tk('Approve a campaign brief'),
    meta: tk('Needs your response'),
    accent: true,
  },
  {
    icon: CalendarDays,
    title: tk('Deliverable due'),
    meta: tk('Scheduled this week'),
    accent: false,
  },
  {
    icon: Wallet,
    title: tk('Payment cleared'),
    meta: tk('Visible in Money'),
    accent: false,
  },
];

export function WorkspacePreview({ tone = 'ink' }: { tone?: 'ink' | 'paper' }) {
  const onInk = tone === 'ink';
  const prefersReduced = useReducedMotion();

  return (
    <Panel label={t('Creator workspace')} tone={tone}>
      <div style={{ padding: '22px 16px 20px' }}>
        <p
          className="pub-display"
          style={{
            fontSize: 22,
            marginBottom: 4,
            color: onInk ? 'var(--pub-on-ink)' : 'var(--pub-on-paper)',
          }}
        >
          {t('Today')}
        </p>
        <Meta onInk={onInk}>{t('What needs you, in priority order')}</Meta>

        <motion.ul
          variants={motionVariants(stagger(0.08, 0.1), prefersReduced)}
          initial="hidden"
          whileInView="show"
          viewport={inView}
          style={{ listStyle: 'none', margin: '18px 0 0', padding: 0, display: 'grid', gap: 8 }}
        >
          {WORKSPACE_ROWS.map((row) => {
            const Icon = row.icon;
            return (
              <motion.li
                key={row.title}
                variants={motionVariants(riseSmall, prefersReduced)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: '13px 14px',
                  borderRadius: 3,
                  border: `1px solid ${onInk ? 'var(--pub-ink-line-soft)' : 'var(--pub-paper-line-soft)'}`,
                  background: row.accent
                    ? onInk
                      ? 'rgba(255,255,255,0.05)'
                      : 'rgba(10,10,10,0.04)'
                    : 'transparent',
                }}
              >
                <Icon
                  aria-hidden="true"
                  style={{
                    width: 15,
                    height: 15,
                    flexShrink: 0,
                    color: onInk ? 'var(--pub-on-ink-mute)' : 'var(--pub-on-paper-mute)',
                  }}
                />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span
                    style={{
                      display: 'block',
                      fontSize: 13,
                      fontWeight: 600,
                      color: onInk ? 'var(--pub-on-ink)' : 'var(--pub-on-paper)',
                    }}
                  >
                    {t(row.title)}
                  </span>
                  <Meta onInk={onInk}>{t(row.meta)}</Meta>
                </span>
              </motion.li>
            );
          })}
        </motion.ul>
      </div>
    </Panel>
  );
}

// ── Opportunity card ───────────────────────────────────────────────────────

export function OpportunityPreview({ tone = 'ink' }: { tone?: 'ink' | 'paper' }) {
  const onInk = tone === 'ink';

  return (
    <Panel label={t('Opportunity')} tone={tone}>
      <div style={{ padding: '22px 16px 20px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
          {[t('Paid partnership'), t('Beauty')].map((badge) => (
            <span
              key={badge}
              style={{
                fontSize: 10,
                fontWeight: 700,
                letterSpacing: '0.12em',
                textTransform: 'uppercase',
                padding: '5px 10px',
                borderRadius: 'var(--r-pill)',
                whiteSpace: 'nowrap',
                border: `1px solid ${onInk ? 'var(--pub-ink-line)' : 'var(--pub-paper-line)'}`,
                color: onInk ? 'var(--pub-on-ink-mute)' : 'var(--pub-on-paper-mute)',
              }}
            >
              {badge}
            </span>
          ))}
        </div>

        <p
          className="pub-display"
          style={{
            fontSize: 20,
            lineHeight: 1.1,
            marginBottom: 10,
            color: onInk ? 'var(--pub-on-ink)' : 'var(--pub-on-paper)',
          }}
        >
          {t('Skincare launch')}
          <br />
          {t('campaign')}
        </p>

        <p
          style={{
            fontSize: 13,
            lineHeight: 1.55,
            margin: '0 0 18px',
            color: onInk ? 'var(--pub-on-ink-mute)' : 'var(--pub-on-paper-mute)',
          }}
        >
          {t('Deliverables, usage rights and exclusivity terms are stated up front — before you say yes.')}
        </p>

        <hr className="pub-rule" style={{ marginBottom: 14 }} />

        <dl style={{ display: 'grid', gap: 10, margin: 0 }}>
          {[
            [t('Deliverables'), t('2 × in-feed, 1 × story')],
            [t('Usage rights'), t('Organic, 3 months')],
            [t('Exclusivity'), t('Category, 30 days')],
          ].map(([term, value]) => (
            <div
              key={term}
              style={{ display: 'flex', justifyContent: 'space-between', gap: 16 }}
            >
              <dt style={{ margin: 0 }}>
                <Meta onInk={onInk}>{term}</Meta>
              </dt>
              <dd
                style={{
                  margin: 0,
                  fontSize: 12,
                  fontWeight: 600,
                  textAlign: 'right',
                  color: onInk ? 'var(--pub-on-ink)' : 'var(--pub-on-paper)',
                }}
              >
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </Panel>
  );
}

// ── Brand-side approval ────────────────────────────────────────────────────

const APPROVAL_ROWS = [
  { label: tk('Concept'), state: tk('Approved'), done: true },
  { label: tk('Draft content'), state: tk('In review'), done: false },
  { label: tk('Final cut'), state: tk('Not started'), done: false },
];

export function ApprovalPreview({ tone = 'paper' }: { tone?: 'ink' | 'paper' }) {
  const onInk = tone === 'ink';
  const prefersReduced = useReducedMotion();

  return (
    <Panel label={t('Content approval')} tone={tone}>
      <div style={{ padding: '22px 16px 20px' }}>
        <p
          className="pub-display"
          style={{
            fontSize: 20,
            marginBottom: 4,
            color: onInk ? 'var(--pub-on-ink)' : 'var(--pub-on-paper)',
          }}
        >
          {t('Review queue')}
        </p>
        <Meta onInk={onInk}>{t('One thread per deliverable')}</Meta>

        <motion.ul
          variants={motionVariants(stagger(0.08, 0.1), prefersReduced)}
          initial="hidden"
          whileInView="show"
          viewport={inView}
          style={{ listStyle: 'none', margin: '18px 0 0', padding: 0, display: 'grid', gap: 2 }}
        >
          {APPROVAL_ROWS.map((row) => (
            <motion.li
              key={row.label}
              variants={motionVariants(riseSmall, prefersReduced)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '14px 2px',
                borderBottom: `1px solid ${onInk ? 'var(--pub-ink-line-soft)' : 'var(--pub-paper-line-soft)'}`,
              }}
            >
              {row.done ? (
                <CheckCircle2
                  aria-hidden="true"
                  style={{
                    width: 15,
                    height: 15,
                    flexShrink: 0,
                    color: onInk ? 'var(--pub-on-ink)' : 'var(--pub-on-paper)',
                  }}
                />
              ) : (
                <Clock3
                  aria-hidden="true"
                  style={{
                    width: 15,
                    height: 15,
                    flexShrink: 0,
                    color: onInk ? 'var(--pub-on-ink-faint)' : 'var(--pub-on-paper-faint)',
                  }}
                />
              )}
              <span
                style={{
                  flex: 1,
                  fontSize: 13,
                  fontWeight: 600,
                  color: onInk ? 'var(--pub-on-ink)' : 'var(--pub-on-paper)',
                }}
              >
                {t(row.label)}
              </span>
              <Meta onInk={onInk}>{t(row.state)}</Meta>
            </motion.li>
          ))}
        </motion.ul>
      </div>
    </Panel>
  );
}

// ── Composite used in the platform spread ──────────────────────────────────

export function PlatformCollage() {
  const prefersReduced = useReducedMotion();

  return (
    <>
      {/* A rail, not a grid: the third panel is cut by the viewport, which
          tells the reader the set continues. tabIndex + role make the
          scroll region reachable and announced — a keyboard user must be
          able to reach content that is only revealed by scrolling. */}
      <motion.div
        className="pub-rail"
        tabIndex={0}
        role="region"
        aria-label={t('Signal platform interface previews')}
        variants={motionVariants(stagger(0.1), prefersReduced)}
        initial="hidden"
        whileInView="show"
        viewport={inView}
      >
        <motion.div variants={motionVariants(rise, prefersReduced)}>
          <WorkspacePreview tone="ink" />
        </motion.div>
        <motion.div variants={motionVariants(rise, prefersReduced)}>
          <OpportunityPreview tone="ink" />
        </motion.div>
        <motion.div variants={motionVariants(rise, prefersReduced)}>
          <ApprovalPreview tone="ink" />
        </motion.div>
      </motion.div>
      <p className="pub-rail-hint">{t('Scroll for more of the platform →')}</p>
    </>
  );
}
