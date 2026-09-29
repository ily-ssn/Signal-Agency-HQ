import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  BellRing,
  BellOff,
  CheckCircle,
  AlertTriangle,
  Tag,
  FileText,
  DollarSign,
  MessageCircle,
  BarChart2,
  UserPlus,
  GitBranch,
  Mail,
  CreditCard,
  Radio,
  CalendarDays,
} from 'lucide-react';
import type { Profile } from '../../types';
import { t, tk } from '../../lib/i18n';
import { enablePush } from '../../lib/push';
import { toast } from './Toaster';

interface Props {
  user: Profile;
}

type EmailFreq = 'none' | 'daily' | 'weekly';

// ── iOS-style toggle ──────────────────────────────────────────────────────────
function Toggle({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <button
      onClick={onToggle}
      className="pressable flex-shrink-0"
      style={{
        width: 44,
        height: 26,
        borderRadius: 'var(--r-inner)',
        background: on ? 'var(--success)' : 'var(--lt-track, rgba(255,255,255,0.12))',
        position: 'relative',
        transition: 'background 200ms',
        border: 'none',
        padding: 0,
        cursor: 'pointer',
        flexShrink: 0,
      }}
    >
      <motion.div
        animate={{ x: on ? 20 : 2 }}
        transition={{ type: 'spring', stiffness: 500, damping: 35 }}
        style={{
          position: 'absolute',
          top: 3,
          width: 20,
          height: 20,
          borderRadius: '50%',
          background: '#fff',
          boxShadow: '0 1px 3px rgba(0,0,0,0.3)',
        }}
      />
    </button>
  );
}

// ── Creator notification categories ──────────────────────────────────────────
const CREATOR_CATEGORIES = [
  { key: 'new_deal_offer',    label: tk('New deal offer'),    Icon: Tag },
  { key: 'deal_accepted',     label: tk('Deal accepted'),     Icon: CheckCircle },
  { key: 'brief_delivered',   label: tk('Brief delivered'),   Icon: FileText },
  { key: 'payment_received',  label: tk('Payment received'),  Icon: DollarSign },
  { key: 'community_reply',   label: tk('Community reply'),   Icon: MessageCircle },
  { key: 'weekly_summary',    label: tk('Weekly summary'),    Icon: BarChart2 },
] as const;

// ── Agency notification categories ───────────────────────────────────────────
const AGENCY_CATEGORIES = [
  { key: 'new_creator_submission', label: tk('New creator submission'), Icon: UserPlus },
  { key: 'deal_stage_change',      label: tk('Deal stage change'),      Icon: GitBranch },
  { key: 'brand_message',          label: tk('Brand message'),          Icon: Mail },
  { key: 'payment_processed',      label: tk('Payment processed'),      Icon: CreditCard },
  { key: 'creator_went_live',      label: tk('Creator went live'),      Icon: Radio },
  { key: 'daily_digest',           label: tk('Daily digest'),           Icon: CalendarDays },
] as const;

type CreatorKey = typeof CREATOR_CATEGORIES[number]['key'];
type AgencyKey = typeof AGENCY_CATEGORIES[number]['key'];

function buildToggles<T extends string>(keys: readonly { key: T }[]): Record<T, boolean> {
  return Object.fromEntries(keys.map(({ key }) => [key, true])) as Record<T, boolean>;
}

export default function PushNotificationSetup({ user }: Props) {
  const isCreator = user.role === 'creator';

  const [permissionState, setPermissionState] = useState<NotificationPermission>(
    typeof Notification !== 'undefined' ? Notification.permission : 'default'
  );

  // Creator toggles
  const [creatorToggles, setCreatorToggles] = useState<Record<CreatorKey, boolean>>(
    buildToggles(CREATOR_CATEGORIES)
  );

  // Agency toggles
  const [agencyToggles, setAgencyToggles] = useState<Record<AgencyKey, boolean>>(
    buildToggles(AGENCY_CATEGORIES)
  );

  const [emailFreq, setEmailFreq] = useState<EmailFreq>('weekly');
  const [quietHours, setQuietHours] = useState(false);
  const [quietFrom, setQuietFrom] = useState('22:00');
  const [quietTo, setQuietTo] = useState('08:00');

  // Real now: permission, then a push subscription saved to the account
  // (062). It used to stop at the permission prompt.
  function requestPushPermission() {
    if (typeof Notification === 'undefined') return;
    void enablePush().then(state => {
      setPermissionState(typeof Notification !== 'undefined' ? Notification.permission : 'default');
      if (state === 'not-configured') toast(t('Notifications are allowed, but Signal’s push keys aren’t set up yet. You’ll still get them while Signal is open.'), 'info');
      else if (state === 'granted') toast(t('Notifications are on for this device.'), 'ok');
    });
  }

  const categories = isCreator ? CREATOR_CATEGORIES : AGENCY_CATEGORIES;

  return (
    <div className="page-pad mobile-nav-pad" style={{ minHeight: '100dvh', background: 'var(--bg-base)' }}>
      {/* Header */}
      <div style={{ marginBottom: 24 }}>
        <h1 className="syne" style={{ fontSize: 22, fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
          {t('Notifications')}
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 4 }}>
          {t('Control which alerts you receive')}
        </p>
      </div>

      {/* Push permission banner */}
      <AnimatePresence>
        {permissionState === 'default' && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            style={{ marginBottom: 24 }}
          >
            <div
              className="glass-card card-border"
              style={{ borderRadius: 'var(--r-inner)', padding: '18px 18px 18px' }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
                <div
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: 'var(--r-inner)',
                    background: 'var(--accent-dim)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <BellRing size={20} color="var(--accent-text)" />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ color: 'var(--text-primary)', fontSize: 15, fontWeight: 600, margin: '0 0 3px' }}>
                    {t('Enable push notifications')}
                  </p>
                  <p style={{ color: 'var(--text-secondary)', fontSize: 13, margin: '0 0 14px', lineHeight: 1.5 }}>
                    {t('Get real-time alerts even when the app is closed')}
                  </p>
                  <button
                    className="pressable"
                    onClick={requestPushPermission}
                    style={{
                      width: '100%',
                      height: 42,
                      borderRadius: 'var(--r-inner)',
                      background: 'var(--primary)',
                      border: 'none',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <span className="syne" style={{ color: 'var(--on-primary)', fontSize: 14, fontWeight: 700 }}>{t('Enable')}</span>
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Permission denied */}
      <AnimatePresence>
        {permissionState === 'denied' && (
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.2 }}
            style={{ marginBottom: 24 }}
          >
            <div
              className="glass-card"
              style={{
                borderRadius: 'var(--r-inner)',
                padding: '14px 16px',
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                border: '1px solid rgba(245,165,36,0.25)',
                background: 'rgba(245,165,36,0.07)',
              }}
            >
              <AlertTriangle size={18} color="var(--warning)" style={{ flexShrink: 0 }} />
              <p style={{ color: 'var(--text-secondary)', fontSize: 13, margin: 0, lineHeight: 1.5 }}>
                {t('Push notifications are blocked. Enable them in your browser settings.')}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Permission granted */}
      <AnimatePresence>
        {permissionState === 'granted' && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            style={{ marginBottom: 24 }}
          >
            <div
              className="pill"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 7,
                background: 'rgba(62,207,142,0.12)',
                border: '1px solid rgba(62,207,142,0.25)',
                borderRadius: 'var(--r-card)',
                padding: '6px 13px',
              }}
            >
              <div
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  background: 'var(--success)',
                  flexShrink: 0,
                }}
              />
              <span style={{ color: 'var(--success)', fontSize: 13, fontWeight: 500 }}>
                {t('Push notifications active')}
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* In-app notifications */}
      <div style={{ marginBottom: 28 }}>
        <p className="ios-section-header" style={{ marginBottom: 10 }}>{t('IN-APP')}</p>
        <div className="glass-card card-border" style={{ borderRadius: 'var(--r-inner)', overflow: 'hidden' }}>
          {categories.map(({ key, label, Icon }, idx) => {
            const on = isCreator
              ? creatorToggles[key as CreatorKey]
              : agencyToggles[key as AgencyKey];

            function handleToggle() {
              if (isCreator) {
                setCreatorToggles(prev => ({ ...prev, [key]: !prev[key as CreatorKey] }));
              } else {
                setAgencyToggles(prev => ({ ...prev, [key]: !prev[key as AgencyKey] }));
              }
            }

            return (
              <div key={key}>
                {idx > 0 && <div style={{ height: 1, background: 'var(--border)', margin: '0 16px' }} />}
                <div
                  className="ios-row"
                  style={{
                    padding: '13px 16px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    justifyContent: 'space-between',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 11, flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 'var(--r-inner)',
                        background: on ? 'var(--accent-dim)' : 'var(--bg-elevated)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        transition: 'background 200ms',
                      }}
                    >
                      <Icon size={16} color={on ? 'var(--accent-text)' : 'var(--text-faint)'} />
                    </div>
                    <span style={{ color: 'var(--text-primary)', fontSize: 14, fontWeight: 500 }}>
                      {t(label)}
                    </span>
                  </div>
                  <Toggle on={on} onToggle={handleToggle} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Email digest */}
      <div style={{ marginBottom: 28 }}>
        <p className="ios-section-header" style={{ marginBottom: 10 }}>{t('EMAIL')}</p>
        <div className="glass-card card-border" style={{ borderRadius: 'var(--r-inner)', padding: '14px 16px' }}>
          <p style={{ color: 'var(--text-secondary)', fontSize: 12, margin: '0 0 10px' }}>{t('Digest frequency')}</p>
          <div style={{ display: 'flex', gap: 8 }}>
            {(['none', 'daily', 'weekly'] as EmailFreq[]).map((freq) => (
              <button
                key={freq}
                className="pressable"
                onClick={() => setEmailFreq(freq)}
                style={{
                  flex: 1,
                  height: 38,
                  borderRadius: 'var(--r-inner)',
                  background: emailFreq === freq ? 'var(--primary)' : 'var(--bg-elevated)',
                  border: `1px solid ${emailFreq === freq ? 'var(--primary)' : 'var(--border)'}`,
                  cursor: 'pointer',
                  transition: 'background 200ms, border 200ms',
                }}
              >
                <span
                  style={{
                    color: emailFreq === freq ? 'var(--on-primary)' : 'var(--text-secondary)',
                    fontSize: 13,
                    fontWeight: emailFreq === freq ? 600 : 400,
                    transition: 'color 200ms',
                    textTransform: 'capitalize',
                  }}
                >
                  {freq === 'none' ? t('None') : freq === 'daily' ? t('Daily') : t('Weekly')}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Quiet hours */}
      <div style={{ marginBottom: 28 }}>
        <p className="ios-section-header" style={{ marginBottom: 10 }}>{t('QUIET HOURS')}</p>
        <div className="glass-card card-border" style={{ borderRadius: 'var(--r-inner)', overflow: 'hidden' }}>
          {/* Toggle row */}
          <div
            className="ios-row"
            style={{
              padding: '14px 16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div>
              <p style={{ color: 'var(--text-primary)', fontSize: 15, margin: 0 }}>{t('Enable quiet hours')}</p>
              <p style={{ color: 'var(--text-faint)', fontSize: 12, margin: '2px 0 0' }}>
                {t('Pause notifications during set times')}
              </p>
            </div>
            <Toggle on={quietHours} onToggle={() => setQuietHours(v => !v)} />
          </div>

          {/* Time inputs — animate in/out */}
          <AnimatePresence>
            {quietHours && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2 }}
                style={{ overflow: 'hidden' }}
              >
                <div style={{ height: 1, background: 'var(--border)', margin: '0 16px' }} />
                <div style={{ padding: '14px 16px', display: 'flex', gap: 16 }}>
                  <div style={{ flex: 1 }}>
                    <p style={{ color: 'var(--text-secondary)', fontSize: 12, margin: '0 0 6px' }}>{t('From')}</p>
                    <input
                      type="time"
                      value={quietFrom}
                      onChange={(e) => setQuietFrom(e.target.value)}
                      style={{
                        width: '100%',
                        background: 'var(--bg-elevated)',
                        border: '1px solid var(--border)',
                        borderRadius: 'var(--r-inner)',
                        padding: '9px 10px',
                        color: 'var(--text-primary)',
                        fontSize: 14,
                        fontFamily: 'inherit',
                        outline: 'none',
                        colorScheme: 'var(--lt-scheme, dark)' as React.CSSProperties['colorScheme'],
                      }}
                    />
                  </div>
                  <div style={{ flex: 1 }}>
                    <p style={{ color: 'var(--text-secondary)', fontSize: 12, margin: '0 0 6px' }}>{t('To')}</p>
                    <input
                      type="time"
                      value={quietTo}
                      onChange={(e) => setQuietTo(e.target.value)}
                      style={{
                        width: '100%',
                        background: 'var(--bg-elevated)',
                        border: '1px solid var(--border)',
                        borderRadius: 'var(--r-inner)',
                        padding: '9px 10px',
                        color: 'var(--text-primary)',
                        fontSize: 14,
                        fontFamily: 'inherit',
                        outline: 'none',
                        colorScheme: 'var(--lt-scheme, dark)' as React.CSSProperties['colorScheme'],
                      }}
                    />
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Muted icon when all push notifications off */}
      {permissionState === 'denied' && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            padding: '14px 0',
          }}
        >
          <BellOff size={14} color="var(--text-faint)" />
          <span style={{ color: 'var(--text-faint)', fontSize: 12 }}>
            {t('In-app alerts still work while the app is open')}
          </span>
        </div>
      )}
    </div>
  );
}
