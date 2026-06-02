import React from 'react';
import { motion } from 'motion/react';
import { LogOut, Clock, CheckCircle, XCircle, Mail, RefreshCw } from 'lucide-react';
import type { Profile } from '../types';

interface Props {
  user: Profile;
  onLogout: () => void;
  onRefresh?: () => void;
}

export default function PendingApproval({ user, onLogout, onRefresh }: Props) {
  const isRejected = user.approval_status === 'rejected';
  const firstName = user.full_name.split(' ')[0];

  return (
    <div
      style={{
        minHeight: '100svh',
        background: '#0a0a0f',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '32px 20px',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      {/* Ambient glow */}
      <div style={{
        position: 'fixed', top: -200, left: '50%', transform: 'translateX(-50%)',
        width: 700, height: 500,
        background: isRejected
          ? 'radial-gradient(circle, rgba(239,68,68,0.12) 0%, transparent 70%)'
          : 'radial-gradient(circle, rgba(99,102,241,0.15) 0%, transparent 70%)',
        pointerEvents: 'none',
      }} />

      <motion.div
        initial={{ opacity: 0, y: 28 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 300, damping: 28 }}
        style={{ maxWidth: 420, width: '100%', textAlign: 'center', position: 'relative', zIndex: 1 }}
      >
        {/* Signal logo */}
        <div style={{ marginBottom: 40 }}>
          <div className="syne font-black text-2xl" style={{ color: '#f1f5f9', letterSpacing: '-0.02em' }}>Signal.</div>
          <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.2em', color: 'rgba(255,255,255,0.25)', marginTop: 2 }}>
            Creator Portal
          </div>
        </div>

        {/* Status icon */}
        {isRejected ? (
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 400, damping: 20, delay: 0.1 }}
            style={{ display: 'flex', justifyContent: 'center', marginBottom: 28 }}
          >
            <div style={{
              width: 80, height: 80, borderRadius: '50%',
              background: 'rgba(239,68,68,0.12)',
              border: '1px solid rgba(239,68,68,0.25)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <XCircle size={36} style={{ color: '#f87171' }} strokeWidth={1.5} />
            </div>
          </motion.div>
        ) : (
          <motion.div
            animate={{ rotate: [0, -8, 8, -4, 4, 0] }}
            transition={{ duration: 1.2, repeat: Infinity, repeatDelay: 5 }}
            style={{ display: 'flex', justifyContent: 'center', marginBottom: 28 }}
          >
            <div style={{
              width: 80, height: 80, borderRadius: '50%',
              background: 'rgba(99,102,241,0.12)',
              border: '1px solid rgba(99,102,241,0.25)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <motion.div
                animate={{ scale: [1, 1.1, 1] }}
                transition={{ duration: 2, repeat: Infinity }}
              >
                <Clock size={36} style={{ color: '#818cf8' }} strokeWidth={1.5} />
              </motion.div>
            </div>
          </motion.div>
        )}

        {/* Heading */}
        <motion.h1
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="syne font-black"
          style={{ fontSize: 26, color: '#f1f5f9', marginBottom: 12, lineHeight: 1.2 }}
        >
          {isRejected ? 'Not approved' : `Hold tight, ${firstName}!`}
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          style={{ fontSize: 15, color: 'rgba(255,255,255,0.5)', lineHeight: 1.7, marginBottom: 32 }}
        >
          {isRejected
            ? "Unfortunately your registration wasn't approved at this time. If you think this is a mistake, reach out to our team."
            : 'Your registration has been received. Our team reviews every application personally — we\'ll send you an email once you\'re approved and ready to go!'}
        </motion.p>

        {/* Status cards */}
        {!isRejected && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 32 }}
          >
            {[
              { icon: <CheckCircle size={16} />, text: 'Account created', done: true },
              { icon: <CheckCircle size={16} />, text: 'Registration submitted', done: true },
              { icon: <Clock size={16} />, text: 'Awaiting team review', done: false, active: true },
              { icon: <Mail size={16} />, text: 'Approval email on the way', done: false },
            ].map((step, i) => (
              <div
                key={i}
                style={{
                  display: 'flex', alignItems: 'center', gap: 12,
                  padding: '12px 16px', borderRadius: 12,
                  background: step.active ? 'rgba(99,102,241,0.08)' : 'rgba(255,255,255,0.03)',
                  border: `1px solid ${step.active ? 'rgba(99,102,241,0.2)' : 'rgba(255,255,255,0.06)'}`,
                }}
              >
                <span style={{ color: step.done ? '#10b981' : step.active ? '#818cf8' : 'rgba(255,255,255,0.2)', flexShrink: 0 }}>
                  {step.icon}
                </span>
                <span style={{
                  fontSize: 13, fontWeight: 600,
                  color: step.done ? 'rgba(255,255,255,0.7)' : step.active ? '#f1f5f9' : 'rgba(255,255,255,0.3)',
                }}>
                  {step.text}
                </span>
                {step.active && (
                  <motion.div
                    animate={{ opacity: [0.4, 1, 0.4] }}
                    transition={{ duration: 1.5, repeat: Infinity }}
                    style={{ marginLeft: 'auto', width: 6, height: 6, borderRadius: '50%', background: '#6366f1' }}
                  />
                )}
              </div>
            ))}
          </motion.div>
        )}

        {/* Info card */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.4 }}
          style={{
            padding: '16px 20px', borderRadius: 14,
            background: 'rgba(255,255,255,0.03)',
            border: '1px solid rgba(255,255,255,0.08)',
            marginBottom: 28,
          }}
        >
          <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.35)', lineHeight: 1.6 }}>
            {isRejected
              ? 'Reach out at hello@signalagency.app to discuss your application.'
              : `We'll notify ${user.email} as soon as your account is activated. Most reviews take 24–48 hours.`}
          </div>
        </motion.div>

        {/* Actions */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
          {onRefresh && !isRejected && (
            <button
              onClick={onRefresh}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 6,
                background: 'rgba(99,102,241,0.1)', border: '1px solid rgba(99,102,241,0.25)',
                borderRadius: 10, cursor: 'pointer',
                color: '#818cf8', fontSize: 13, fontWeight: 600,
                padding: '8px 18px',
              }}
            >
              <RefreshCw size={13} /> Check approval status
            </button>
          )}
          <button
            onClick={onLogout}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 6,
              background: 'none', border: 'none', cursor: 'pointer',
              color: 'rgba(255,255,255,0.3)', fontSize: 13, fontWeight: 500,
              padding: '8px 16px',
            }}
          >
            <LogOut size={14} /> Sign out
          </button>
        </div>
      </motion.div>
    </div>
  );
}
