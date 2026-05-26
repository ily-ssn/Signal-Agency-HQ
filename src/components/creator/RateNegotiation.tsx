import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  MessageSquare, ChevronRight, CheckCircle2, Clock, AlertCircle,
  XCircle, TrendingUp, DollarSign, Send,
} from 'lucide-react';
import type { Profile, Platform } from '../../types';
import { PLATFORM_CONFIG } from '../../types';
import BottomSheet from '../shared/BottomSheet';

interface Props {
  user: Profile;
}

// ── Types ─────────────────────────────────────────────────────

type OfferParty = 'brand' | 'creator';
type NegStatus = 'your_move' | 'awaiting_brand' | 'agreed' | 'declined';

interface OfferEntry {
  id: string;
  party: OfferParty;
  amount: number;
  timestamp: string;
  note?: string;
}

interface NegThread {
  id: string;
  brandName: string;
  dealTitle: string;
  platform: Platform;
  offers: OfferEntry[];
  status: NegStatus;
}

// ── Demo data ─────────────────────────────────────────────────

const INITIAL_THREADS: NegThread[] = [
  {
    id: 'neg-1',
    brandName: 'GlowSkin Beauty',
    dealTitle: 'Summer Radiance Campaign',
    platform: 'instagram',
    status: 'your_move',
    offers: [
      { id: 'o1a', party: 'brand',   amount: 800,  timestamp: '12 May, 10:00', note: 'Initial offer for 2 Reels + 4 Stories' },
      { id: 'o1b', party: 'creator', amount: 1200, timestamp: '13 May, 14:30', note: 'Countered — includes usage rights 90 days' },
      { id: 'o1c', party: 'brand',   amount: 1000, timestamp: '14 May, 09:15', note: 'Revised offer, can include usage rights' },
    ],
  },
  {
    id: 'neg-2',
    brandName: 'FitFuel Nutrition',
    dealTitle: 'Morning Fuel TikTok Series',
    platform: 'tiktok',
    status: 'awaiting_brand',
    offers: [
      { id: 'o2a', party: 'brand',   amount: 600,  timestamp: '18 May, 11:00', note: 'Initial offer for 3 TikToks' },
      { id: 'o2b', party: 'creator', amount: 950,  timestamp: '19 May, 16:45', note: 'Counter — 3 TikToks + 1 month exclusivity waived' },
    ],
  },
  {
    id: 'neg-3',
    brandName: 'LuxeTravel Co.',
    dealTitle: 'Hidden Gems Europe — YouTube',
    platform: 'youtube',
    status: 'agreed',
    offers: [
      { id: 'o3a', party: 'brand',   amount: 2500, timestamp: '5 May, 09:00', note: 'Offer for 1 dedicated video + 2 shorts' },
    ],
  },
];

// ── Helpers ───────────────────────────────────────────────────

function formatAmount(n: number): string {
  return `£${n.toLocaleString('en-GB')}`;
}

const STATUS_CFG: Record<NegStatus, { label: string; color: string; bg: string; icon: React.ReactNode }> = {
  your_move:     { label: 'Your Move',      color: '#f59e0b', bg: 'rgba(245,158,11,0.15)',  icon: <AlertCircle size={12} /> },
  awaiting_brand:{ label: 'Awaiting Brand', color: '#94a3b8', bg: 'rgba(71,85,105,0.18)',   icon: <Clock size={12} /> },
  agreed:        { label: 'Agreed',         color: '#10b981', bg: 'rgba(16,185,129,0.15)',  icon: <CheckCircle2 size={12} /> },
  declined:      { label: 'Declined',       color: '#ef4444', bg: 'rgba(239,68,68,0.15)',   icon: <XCircle size={12} /> },
};

// ── Sub-components ─────────────────────────────────────────────

function PlatformBadge({ platform }: { platform: Platform }) {
  const cfg = PLATFORM_CONFIG[platform];
  return (
    <span
      className="pill text-xs font-semibold"
      style={{ background: 'rgba(255,255,255,0.07)', color: cfg.color, border: '1px solid rgba(255,255,255,0.1)' }}
    >
      {cfg.label}
    </span>
  );
}

function StatusBadge({ status }: { status: NegStatus }) {
  const cfg = STATUS_CFG[status];
  return (
    <span
      className="pill flex items-center gap-1 text-xs font-semibold"
      style={{ background: cfg.bg, color: cfg.color }}
    >
      {cfg.icon}
      {cfg.label}
    </span>
  );
}

function OfferBubble({ offer }: { offer: OfferEntry; key?: React.Key }) {
  const isCreator = offer.party === 'creator';
  return (
    <div className={`flex flex-col gap-1 ${isCreator ? 'items-end' : 'items-start'}`}>
      <div
        className="rounded-2xl px-4 py-3 max-w-[80%]"
        style={{
          background: isCreator ? 'var(--accent-dim)' : 'var(--bg-elevated)',
          border: `1px solid ${isCreator ? 'rgba(99,102,241,0.25)' : 'var(--border)'}`,
        }}
      >
        <div className="flex items-baseline gap-2 flex-wrap">
          <span
            className="num font-black text-lg"
            style={{ color: isCreator ? '#818cf8' : 'var(--text-primary)' }}
          >
            {formatAmount(offer.amount)}
          </span>
          <span className="text-xs" style={{ color: 'var(--text-faint)' }}>
            {isCreator ? 'You' : offer.party === 'brand' ? 'Brand' : ''}
          </span>
        </div>
        {offer.note && (
          <p className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {offer.note}
          </p>
        )}
      </div>
      <span className="text-xs px-1" style={{ color: 'var(--text-faint)' }}>
        {offer.timestamp}
      </span>
    </div>
  );
}

// ── Main component ─────────────────────────────────────────────

export default function RateNegotiation({ user: _user }: Props) {
  const [threads, setThreads] = useState<NegThread[]>(INITIAL_THREADS);
  const [activeThread, setActiveThread] = useState<NegThread | null>(null);
  const [counterAmount, setCounterAmount] = useState('');
  const [inputError, setInputError] = useState('');

  const activeCount      = threads.filter(t => t.status === 'your_move').length;
  const awaitingCount    = threads.filter(t => t.status === 'awaiting_brand').length;
  const agreedCount      = threads.filter(t => t.status === 'agreed').length;

  function openThread(thread: NegThread) {
    setActiveThread({ ...thread });
    setCounterAmount('');
    setInputError('');
  }

  function closeSheet() {
    setActiveThread(null);
    setCounterAmount('');
    setInputError('');
  }

  function handleCounter() {
    if (!activeThread) return;
    const parsed = parseInt(counterAmount.replace(/[^0-9]/g, ''), 10);
    if (!parsed || parsed < 1) {
      setInputError('Enter a valid amount');
      return;
    }
    const newOffer: OfferEntry = {
      id: `o-${Date.now()}`,
      party: 'creator',
      amount: parsed,
      timestamp: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + ', ' +
        new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
      note: 'Counter offer sent',
    };
    const updated: NegThread = {
      ...activeThread,
      offers: [...activeThread.offers, newOffer],
      status: 'awaiting_brand',
    };
    setThreads(prev => prev.map(t => t.id === updated.id ? updated : t));
    setActiveThread(updated);
    setCounterAmount('');
    setInputError('');
  }

  function handleAccept() {
    if (!activeThread) return;
    const latestBrandOffer = [...activeThread.offers].reverse().find(o => o.party === 'brand');
    if (!latestBrandOffer) return;
    const updated: NegThread = { ...activeThread, status: 'agreed' };
    setThreads(prev => prev.map(t => t.id === updated.id ? updated : t));
    setActiveThread(updated);
  }

  function handleDecline() {
    if (!activeThread) return;
    const updated: NegThread = { ...activeThread, status: 'declined' };
    setThreads(prev => prev.map(t => t.id === updated.id ? updated : t));
    setActiveThread(updated);
  }

  const latestBrandOffer = activeThread
    ? [...activeThread.offers].reverse().find(o => o.party === 'brand')
    : null;
  const agreedAmount = activeThread?.status === 'agreed'
    ? activeThread.offers[activeThread.offers.length - 1]?.amount
    : null;

  return (
    <div className="page-pad max-w-5xl mx-auto">

      {/* ── Page header ───────────────────────────────────────── */}
      <div className="mb-6">
        <h1 className="syne text-2xl font-black mb-1" style={{ color: 'var(--text-primary)' }}>
          Negotiations
        </h1>
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
          Track and respond to deal offers
        </p>
      </div>

      {/* ── Stats row ─────────────────────────────────────────── */}
      <div className="grid grid-cols-3 gap-3 mb-6">
        {[
          { label: 'Your Move',      value: activeCount,   color: '#f59e0b', icon: <AlertCircle size={14} /> },
          { label: 'Pending Reply',  value: awaitingCount, color: '#94a3b8', icon: <Clock size={14} /> },
          { label: 'Agreed',         value: agreedCount,   color: '#10b981', icon: <CheckCircle2 size={14} /> },
        ].map((stat) => (
          <motion.div
            key={stat.label}
            className="card-border rounded-2xl p-3 flex flex-col items-center gap-1 text-center"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
          >
            <span style={{ color: stat.color }}>{stat.icon}</span>
            <span className="num text-2xl font-black" style={{ color: stat.color }}>
              {stat.value}
            </span>
            <span className="text-xs leading-tight" style={{ color: 'var(--text-faint)' }}>
              {stat.label}
            </span>
          </motion.div>
        ))}
      </div>

      {/* ── Thread list ───────────────────────────────────────── */}
      <div className="flex flex-col gap-3">
        {threads.map((thread, i) => {
          const latestOffer = thread.offers[thread.offers.length - 1];
          return (
            <motion.button
              key={thread.id}
              className="card-border pressable rounded-2xl p-4 text-left w-full"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: i * 0.07 }}
              onClick={() => openThread(thread)}
            >
              {/* Top row */}
              <div className="flex items-center justify-between mb-2 gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-semibold text-sm truncate" style={{ color: 'var(--text-primary)' }}>
                    {thread.brandName}
                  </span>
                  <PlatformBadge platform={thread.platform} />
                </div>
                <ChevronRight size={16} style={{ color: 'var(--text-faint)', flexShrink: 0 }} />
              </div>

              {/* Deal title */}
              <p className="text-xs mb-3" style={{ color: 'var(--text-secondary)' }}>
                {thread.dealTitle}
              </p>

              {/* Offer timeline pills */}
              <div className="flex items-center gap-2 flex-wrap mb-3">
                {thread.offers.map((offer, idx) => (
                  <React.Fragment key={offer.id}>
                    <div
                      className={`flex flex-col items-${offer.party === 'creator' ? 'end' : 'start'}`}
                    >
                      <span
                        className="pill text-xs font-semibold num"
                        style={{
                          background: offer.party === 'creator' ? 'var(--accent-dim)' : 'var(--bg-elevated)',
                          color: offer.party === 'creator' ? '#818cf8' : 'var(--text-primary)',
                          border: '1px solid var(--border)',
                        }}
                      >
                        {formatAmount(offer.amount)}
                      </span>
                      <span className="text-xs mt-0.5 px-1" style={{ color: 'var(--text-faint)' }}>
                        {offer.party === 'creator' ? 'You' : 'Brand'}
                      </span>
                    </div>
                    {idx < thread.offers.length - 1 && (
                      <TrendingUp size={12} style={{ color: 'var(--text-faint)', flexShrink: 0 }} />
                    )}
                  </React.Fragment>
                ))}
              </div>

              {/* Status + latest amount */}
              <div className="flex items-center justify-between gap-2">
                <StatusBadge status={thread.status} />
                <span className="num text-sm font-bold" style={{ color: 'var(--text-secondary)' }}>
                  Latest: {formatAmount(latestOffer.amount)}
                </span>
              </div>
            </motion.button>
          );
        })}
      </div>

      {/* ── Empty state ───────────────────────────────────────── */}
      {threads.length === 0 && (
        <div className="flex flex-col items-center gap-3 py-16">
          <MessageSquare size={36} style={{ color: 'var(--text-faint)' }} />
          <p className="text-sm" style={{ color: 'var(--text-faint)' }}>No active negotiations</p>
        </div>
      )}

      {/* ── BottomSheet detail ────────────────────────────────── */}
      <BottomSheet
        open={!!activeThread}
        onClose={closeSheet}
        snapPoints="full"
      >
        {activeThread && (
          <div className="px-5 pt-4 pb-8 flex flex-col gap-6">

            {/* Sheet header */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="syne text-xl font-black" style={{ color: 'var(--text-primary)' }}>
                  {activeThread.brandName}
                </span>
                <PlatformBadge platform={activeThread.platform} />
                <StatusBadge status={activeThread.status} />
              </div>
              <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                {activeThread.dealTitle}
              </p>
            </div>

            {/* Agreed banner */}
            {activeThread.status === 'agreed' && agreedAmount && (
              <motion.div
                className="rounded-2xl p-4 flex items-center gap-3"
                style={{ background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.3)' }}
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
              >
                <CheckCircle2 size={22} style={{ color: '#10b981', flexShrink: 0 }} />
                <div>
                  <p className="font-semibold text-sm" style={{ color: '#10b981' }}>
                    Deal Agreed
                  </p>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                    Confirmed value: <span className="num font-bold">{formatAmount(agreedAmount)}</span>
                  </p>
                </div>
              </motion.div>
            )}

            {/* Declined banner */}
            {activeThread.status === 'declined' && (
              <motion.div
                className="rounded-2xl p-4 flex items-center gap-3"
                style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.25)' }}
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
              >
                <XCircle size={22} style={{ color: '#ef4444', flexShrink: 0 }} />
                <p className="text-sm font-semibold" style={{ color: '#ef4444' }}>
                  Offer declined
                </p>
              </motion.div>
            )}

            {/* Offer timeline */}
            <div className="flex flex-col gap-4">
              <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-faint)' }}>
                Offer History
              </p>
              {activeThread.offers.map((offer) => (
                <div key={offer.id}>
                  <OfferBubble offer={offer} />
                </div>
              ))}
            </div>

            {/* Action area — only when it's the creator's move */}
            {activeThread.status === 'your_move' && (
              <div
                className="rounded-2xl p-4 flex flex-col gap-4"
                style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-hi)' }}
              >
                <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Respond to Offer
                </p>

                {latestBrandOffer && (
                  <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    Current brand offer:{' '}
                    <span className="num font-bold" style={{ color: 'var(--text-primary)' }}>
                      {formatAmount(latestBrandOffer.amount)}
                    </span>
                  </p>
                )}

                {/* Counter input */}
                <div className="flex flex-col gap-1">
                  <div
                    className="flex items-center gap-2 rounded-xl px-3 py-2"
                    style={{ background: 'var(--bg-surface)', border: `1px solid ${inputError ? '#ef4444' : 'var(--border-hi)'}` }}
                  >
                    <span className="num font-bold text-sm" style={{ color: 'var(--text-secondary)' }}>£</span>
                    <input
                      type="number"
                      value={counterAmount}
                      onChange={e => { setCounterAmount(e.target.value); setInputError(''); }}
                      placeholder="Enter your counter offer"
                      className="flex-1 bg-transparent outline-none text-base num"
                      style={{
                        color: 'var(--text-primary)',
                        fontSize: '16px', // prevent iOS zoom
                      }}
                    />
                  </div>
                  {inputError && (
                    <p className="text-xs px-1" style={{ color: '#ef4444' }}>{inputError}</p>
                  )}
                </div>

                {/* Buttons */}
                <div className="flex flex-col gap-2">
                  <button
                    className="pressable w-full h-12 rounded-xl flex items-center justify-center gap-2 font-semibold text-sm"
                    style={{ background: 'var(--accent)', color: '#fff' }}
                    onClick={handleCounter}
                  >
                    <Send size={15} />
                    Counter Offer
                  </button>

                  <button
                    className="pressable w-full h-12 rounded-xl flex items-center justify-center gap-2 font-semibold text-sm"
                    style={{
                      background: 'transparent',
                      color: '#10b981',
                      border: '1px solid rgba(16,185,129,0.4)',
                    }}
                    onClick={handleAccept}
                  >
                    <CheckCircle2 size={15} />
                    Accept Current Offer
                  </button>

                  <button
                    className="pressable w-full h-11 flex items-center justify-center gap-1 font-semibold text-sm"
                    style={{ color: '#ef4444', background: 'transparent' }}
                    onClick={handleDecline}
                  >
                    <XCircle size={14} />
                    Decline
                  </button>
                </div>
              </div>
            )}

            {/* Awaiting brand message */}
            {activeThread.status === 'awaiting_brand' && (
              <div
                className="rounded-xl p-4 flex items-center gap-3"
                style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}
              >
                <Clock size={18} style={{ color: 'var(--text-faint)', flexShrink: 0 }} />
                <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                  Your counter has been sent. Waiting for the brand to respond.
                </p>
              </div>
            )}

          </div>
        )}
      </BottomSheet>
    </div>
  );
}
