import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Lock, Check, ChevronRight, Palette, Type, Sliders } from 'lucide-react';
import type { Profile } from '../../types';

interface Props {
  user: Profile;
}

type FontOption = 'syne' | 'dm-sans' | 'inter';

const PRESET_COLORS = [
  { hex: 'var(--accent)', label: 'Indigo' },
  { hex: 'var(--accent)', label: 'Violet' },
  { hex: 'var(--accent)', label: 'Pink' },
  { hex: 'var(--warning)', label: 'Amber' },
  { hex: 'var(--success)', label: 'Emerald' },
  { hex: '#3b82f6', label: 'Blue' },
  { hex: 'var(--danger)', label: 'Red' },
  { hex: 'var(--text-secondary)', label: 'Slate' },
];

const DEFAULTS = {
  agencyName: 'Signal Agency',
  tagline: 'Influencer Management Platform',
  accentColor: 'var(--accent)',
  logoInitials: 'SA',
  primaryFont: 'syne' as FontOption,
};

const FONT_STYLES: Record<FontOption, React.CSSProperties> = {
  syne: { fontFamily: "'Syne', sans-serif", fontWeight: 700 },
  'dm-sans': { fontFamily: "'DM Sans', sans-serif", fontWeight: 600 },
  inter: { fontFamily: "'Inter', sans-serif", fontWeight: 600 },
};

const FONT_LABELS: Record<FontOption, string> = {
  syne: 'Syne',
  'dm-sans': 'DM Sans',
  inter: 'Inter',
};

export default function WhiteLabelSettings({ user }: Props) {
  const [agencyName, setAgencyName] = useState(DEFAULTS.agencyName);
  const [tagline, setTagline] = useState(DEFAULTS.tagline);
  const [accentColor, setAccentColor] = useState(DEFAULTS.accentColor);
  const [logoInitials, setLogoInitials] = useState(DEFAULTS.logoInitials);
  const [primaryFont, setPrimaryFont] = useState<FontOption>(DEFAULTS.primaryFont);
  const [darkMode, setDarkMode] = useState(true);
  const [showWatermark, setShowWatermark] = useState(false);
  const [require2FA, setRequire2FA] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);
  const [saveState, setSaveState] = useState<'idle' | 'saved'>('idle');
  const colorInputRef = useRef<HTMLInputElement>(null);

  function markChanged() {
    setHasChanges(true);
  }

  function handleSave() {
    setSaveState('saved');
    setHasChanges(false);
    setTimeout(() => setSaveState('idle'), 1500);
  }

  if (user.role !== 'owner') {
    return (
      <div className="page-pad mobile-nav-pad" style={{ minHeight: '100dvh', background: 'var(--bg-base)' }}>
        <div style={{ marginBottom: 24 }}>
          <h1 className="syne" style={{ fontSize: 22, fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
            White-label
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 4 }}>
            Customise Signal for your agency
          </p>
        </div>

        <div
          className="glass-card card-border"
          style={{
            borderRadius: 16,
            padding: '40px 24px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 12,
            textAlign: 'center',
          }}
        >
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: '50%',
              background: 'rgba(255,255,255,0.06)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Lock size={24} color="var(--text-faint)" />
          </div>
          <p className="syne" style={{ color: 'var(--text-primary)', fontSize: 16, fontWeight: 700, margin: 0 }}>
            Owner access required
          </p>
          <p style={{ color: 'var(--text-secondary)', fontSize: 14, margin: 0, maxWidth: 280 }}>
            Available to agency founders only
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="page-pad mobile-nav-pad" style={{ minHeight: '100dvh', background: 'var(--bg-base)' }}>
      {/* Header */}
      <div style={{ marginBottom: 24 }}>
        <h1 className="syne" style={{ fontSize: 22, fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
          White-label
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 4 }}>
          Customise Signal for your agency
        </p>
      </div>

      {/* Live Preview */}
      <div style={{ marginBottom: 28 }}>
        <p className="ios-section-header" style={{ marginBottom: 10 }}>LIVE PREVIEW</p>
        <div
          className="glass-card"
          style={{
            borderRadius: 16,
            padding: 20,
            boxShadow: `0 0 0 1px ${accentColor}40`,
          }}
        >
          {/* Mini platform header mockup */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                background: `${accentColor}22`,
                border: `1.5px solid ${accentColor}60`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <span
                style={{
                  ...FONT_STYLES[primaryFont],
                  fontSize: 13,
                  color: accentColor,
                  lineHeight: 1,
                }}
              >
                {logoInitials.slice(0, 3) || 'SA'}
              </span>
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <span
                  style={{
                    ...FONT_STYLES[primaryFont],
                    fontSize: 15,
                    color: 'var(--text-primary)',
                    lineHeight: 1.2,
                  }}
                >
                  {agencyName || 'Agency Name'}
                </span>
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    background: accentColor,
                    flexShrink: 0,
                  }}
                />
              </div>
              <p
                style={{
                  color: 'var(--text-secondary)',
                  fontSize: 12,
                  margin: 0,
                  marginTop: 2,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {tagline || 'Tagline'}
              </p>
            </div>
          </div>

          {/* Mini nav dots */}
          <div style={{ display: 'flex', gap: 6, marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
            {[true, false, false, false].map((active, i) => (
              <div
                key={i}
                style={{
                  height: 4,
                  borderRadius: 2,
                  background: active ? accentColor : 'rgba(255,255,255,0.1)',
                  flex: active ? 2 : 1,
                  transition: 'background 0.2s',
                }}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Branding */}
      <div style={{ marginBottom: 28 }}>
        <p className="ios-section-header" style={{ marginBottom: 10 }}>BRANDING</p>
        <div className="glass-card card-border" style={{ borderRadius: 14, overflow: 'hidden' }}>
          {/* Agency Name */}
          <div className="ios-row" style={{ padding: '14px 16px' }}>
            <div style={{ flex: 1 }}>
              <p style={{ color: 'var(--text-secondary)', fontSize: 12, margin: '0 0 4px' }}>Agency Name</p>
              <input
                type="text"
                value={agencyName}
                onChange={(e) => { setAgencyName(e.target.value); markChanged(); }}
                placeholder="Signal Agency"
                style={{
                  background: 'transparent',
                  border: 'none',
                  outline: 'none',
                  color: 'var(--text-primary)',
                  fontSize: 15,
                  fontWeight: 500,
                  width: '100%',
                  fontFamily: 'inherit',
                }}
              />
            </div>
          </div>
          <div style={{ height: 1, background: 'var(--border)', margin: '0 16px' }} />

          {/* Tagline */}
          <div className="ios-row" style={{ padding: '14px 16px' }}>
            <div style={{ flex: 1 }}>
              <p style={{ color: 'var(--text-secondary)', fontSize: 12, margin: '0 0 4px' }}>Tagline</p>
              <input
                type="text"
                value={tagline}
                onChange={(e) => { setTagline(e.target.value); markChanged(); }}
                placeholder="Influencer Management Platform"
                style={{
                  background: 'transparent',
                  border: 'none',
                  outline: 'none',
                  color: 'var(--text-primary)',
                  fontSize: 15,
                  fontWeight: 500,
                  width: '100%',
                  fontFamily: 'inherit',
                }}
              />
            </div>
          </div>
          <div style={{ height: 1, background: 'var(--border)', margin: '0 16px' }} />

          {/* Logo Initials */}
          <div className="ios-row" style={{ padding: '14px 16px' }}>
            <div style={{ flex: 1 }}>
              <p style={{ color: 'var(--text-secondary)', fontSize: 12, margin: '0 0 4px' }}>Logo Initials</p>
              <input
                type="text"
                value={logoInitials}
                onChange={(e) => { setLogoInitials(e.target.value.slice(0, 3).toUpperCase()); markChanged(); }}
                placeholder="SA"
                maxLength={3}
                style={{
                  background: 'transparent',
                  border: 'none',
                  outline: 'none',
                  color: 'var(--text-primary)',
                  fontSize: 15,
                  fontWeight: 500,
                  width: '100%',
                  fontFamily: 'inherit',
                }}
              />
            </div>
            <span style={{ color: 'var(--text-faint)', fontSize: 12 }}>{logoInitials.length}/3</span>
          </div>
        </div>
      </div>

      {/* Accent Colour */}
      <div style={{ marginBottom: 28 }}>
        <div style={{ display: 'flex', alignItems: 'center', marginBottom: 10 }}>
          <Palette size={12} color="var(--text-faint)" style={{ marginRight: 6 }} />
          <p className="ios-section-header" style={{ margin: 0 }}>ACCENT COLOUR</p>
        </div>

        {/* Preset swatches */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
          {PRESET_COLORS.map((c) => (
            <button
              key={c.hex}
              className="pressable"
              onClick={() => { setAccentColor(c.hex); markChanged(); }}
              title={c.label}
              style={{
                width: 40,
                height: 40,
                borderRadius: '50%',
                background: c.hex,
                border: accentColor === c.hex ? `3px solid white` : '3px solid transparent',
                outline: accentColor === c.hex ? `2px solid ${c.hex}` : 'none',
                outlineOffset: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                flexShrink: 0,
                transition: 'border 0.15s, outline 0.15s',
              }}
            >
              {accentColor === c.hex && <Check size={16} color="#fff" strokeWidth={3} />}
            </button>
          ))}
        </div>

        {/* Custom color picker */}
        <button
          className="pressable"
          onClick={() => colorInputRef.current?.click()}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 10,
            background: 'var(--bg-surface)',
            border: '1px solid var(--border)',
            borderRadius: 10,
            padding: '9px 14px',
            cursor: 'pointer',
          }}
        >
          <span
            style={{
              width: 20,
              height: 20,
              borderRadius: 5,
              background: PRESET_COLORS.some(c => c.hex === accentColor) ? 'var(--bg-elevated)' : accentColor,
              border: '1px solid var(--border-hi)',
              flexShrink: 0,
            }}
          />
          <span style={{ color: 'var(--text-secondary)', fontSize: 13 }}>Custom colour</span>
          {!PRESET_COLORS.some(c => c.hex === accentColor) && (
            <span className="num" style={{ color: 'var(--text-faint)', fontSize: 11 }}>{accentColor.toUpperCase()}</span>
          )}
          <input
            ref={colorInputRef}
            type="color"
            value={accentColor}
            onChange={(e) => { setAccentColor(e.target.value); markChanged(); }}
            style={{ position: 'absolute', opacity: 0, width: 0, height: 0, pointerEvents: 'none' }}
            tabIndex={-1}
          />
        </button>
      </div>

      {/* Typography */}
      <div style={{ marginBottom: 28 }}>
        <div style={{ display: 'flex', alignItems: 'center', marginBottom: 10 }}>
          <Type size={12} color="var(--text-faint)" style={{ marginRight: 6 }} />
          <p className="ios-section-header" style={{ margin: 0 }}>TYPOGRAPHY</p>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {(['syne', 'dm-sans', 'inter'] as FontOption[]).map((font) => (
            <button
              key={font}
              className="pressable"
              onClick={() => { setPrimaryFont(font); markChanged(); }}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '13px 16px',
                borderRadius: 12,
                background: primaryFont === font ? `${accentColor}18` : 'var(--bg-surface)',
                border: `1px solid ${primaryFont === font ? `${accentColor}50` : 'var(--border)'}`,
                cursor: 'pointer',
                textAlign: 'left',
                transition: 'background 0.2s, border 0.2s',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
                <span style={{ color: 'var(--text-secondary)', fontSize: 12, width: 52 }}>
                  {FONT_LABELS[font]}
                </span>
                <span
                  style={{
                    ...FONT_STYLES[font],
                    fontSize: 18,
                    color: primaryFont === font ? accentColor : 'var(--text-primary)',
                    transition: 'color 0.2s',
                  }}
                >
                  Signal
                </span>
              </div>
              {primaryFont === font && (
                <Check size={15} color={accentColor} strokeWidth={2.5} />
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Features */}
      <div style={{ marginBottom: 28 }}>
        <div style={{ display: 'flex', alignItems: 'center', marginBottom: 10 }}>
          <Sliders size={12} color="var(--text-faint)" style={{ marginRight: 6 }} />
          <p className="ios-section-header" style={{ margin: 0 }}>FEATURES</p>
        </div>

        <div className="glass-card card-border" style={{ borderRadius: 14, overflow: 'hidden' }}>
          {/* Dark mode only */}
          <div className="ios-row" style={{ padding: '14px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <p style={{ color: 'var(--text-primary)', fontSize: 15, margin: 0 }}>Dark mode only</p>
              <p style={{ color: 'var(--text-faint)', fontSize: 12, margin: '2px 0 0' }}>Force dark theme for all users</p>
            </div>
            <FeatureToggle on={darkMode} onToggle={() => { setDarkMode(v => !v); markChanged(); }} accentColor={accentColor} />
          </div>
          <div style={{ height: 1, background: 'var(--border)', margin: '0 16px' }} />

          {/* Watermark */}
          <div className="ios-row" style={{ padding: '14px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <p style={{ color: 'var(--text-primary)', fontSize: 15, margin: 0 }}>Agency watermark on exports</p>
              <p style={{ color: 'var(--text-faint)', fontSize: 12, margin: '2px 0 0' }}>Add branding to PDF exports</p>
            </div>
            <FeatureToggle on={showWatermark} onToggle={() => { setShowWatermark(v => !v); markChanged(); }} accentColor={accentColor} />
          </div>
          <div style={{ height: 1, background: 'var(--border)', margin: '0 16px' }} />

          {/* 2FA */}
          <div className="ios-row" style={{ padding: '14px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <p style={{ color: 'var(--text-primary)', fontSize: 15, margin: 0 }}>Require 2FA for staff</p>
              <p style={{ color: 'var(--text-faint)', fontSize: 12, margin: '2px 0 0' }}>Enforce two-factor authentication</p>
            </div>
            <FeatureToggle on={require2FA} onToggle={() => { setRequire2FA(v => !v); markChanged(); }} accentColor={accentColor} />
          </div>
        </div>
      </div>

      {/* Save button */}
      <AnimatePresence>
        {(hasChanges || saveState === 'saved') && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.2 }}
          >
            <button
              className="pressable"
              onClick={handleSave}
              style={{
                width: '100%',
                height: 52,
                borderRadius: 14,
                background: saveState === 'saved' ? 'var(--success)' : accentColor,
                border: 'none',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                transition: 'background 0.2s',
              }}
            >
              {saveState === 'saved' ? (
                <>
                  <Check size={18} color="#fff" strokeWidth={2.5} />
                  <span className="syne" style={{ color: '#fff', fontSize: 15, fontWeight: 700 }}>Saved</span>
                </>
              ) : (
                <span className="syne" style={{ color: '#fff', fontSize: 15, fontWeight: 700 }}>Save Changes</span>
              )}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function FeatureToggle({ on, onToggle, accentColor }: { on: boolean; onToggle: () => void; accentColor: string }) {
  return (
    <button
      onClick={onToggle}
      className="pressable flex-shrink-0"
      style={{
        width: 44,
        height: 26,
        borderRadius: 13,
        background: on ? accentColor : 'rgba(255,255,255,0.12)',
        position: 'relative',
        transition: 'background 0.2s',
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
