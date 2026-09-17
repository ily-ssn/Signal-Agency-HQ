import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  MessageSquare, ChevronRight, CheckCircle2, Clock, AlertCircle,
  XCircle, TrendingUp, DollarSign, Send, GraduationCap,
} from 'lucide-react';
import type { Profile, Platform } from '../../types';
import { PLATFORM_CONFIG } from '../../types';
import BottomSheet from '../shared/BottomSheet';
import { generateWithBrain } from '../../lib/brain';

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
  your_move:     { label: 'Your Move',      color: 'var(--warning)', bg: 'rgba(245,165,36,0.15)',  icon: <AlertCircle size={12} /> },
  awaiting_brand:{ label: 'Awaiting Brand', color: 'var(--text-secondary)', bg: 'rgba(71,85,105,0.18)',   icon: <Clock size={12} /> },
  agreed:        { label: 'Agreed',         color: 'var(--success)', bg: 'rgba(62,207,142,0.15)',  icon: <CheckCircle2 size={12} /> },
  declined:      { label: 'Declined',       color: 'var(--danger)', bg: 'rgba(240,68,56,0.15)',   icon: <XCircle size={12} /> },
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
          border: `1px solid ${isCreator ? 'rgba(207,247,35,0.25)' : 'var(--border)'}`,
        }}
      >
        <div className="flex items-baseline gap-2 flex-wrap">
          <span
            className="num font-black text-lg"
            style={{ color: isCreator ? 'var(--accent)' : 'var(--text-primary)' }}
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

export default function RateNegotiation({ user }: Props) {
  const [threads, setThreads] = useState<NegThread[]>(INITIAL_THREADS);
  const [activeThread, setActiveThread] = useState<NegThread | null>(null);
  const [counterAmount, setCounterAmount] = useState('');
  const [inputError, setInputError] = useState('');

  // ── Negotiation Coach state ────────────────────────────────
  const [coachOffer, setCoachOffer] = useState('');
  const [coachText, setCoachText] = useState('');
  const [coachLoading, setCoachLoading] = useState(false);

  async function handleCoachMe() {
    const offerNum = parseFloat(coachOffer.replace(/[^0-9.]/g, ''));
    if (!offerNum) return;
    setCoachLoading(true);
    setCoachText('');
    const followers = (user.instagram_followers ?? 0) + (user.tiktok_followers ?? 0);
    const prompt = `Brand offer: £${offerNum.toLocaleString()}. Creator: ${user.tier ?? 'micro'} tier, ${followers.toLocaleString()} followers, ${user.engagement_rate ?? 3.2}% engagement rate, niche: ${user.niche ?? 'lifestyle'}. Should I accept, counter, or decline? What should my counter-offer be? Give me a 2-sentence script to say. System: You are a UK influencer rate negotiation coach. Given this brand offer and creator stats, suggest: (1) whether to accept/counter/decline, (2) exact counter-offer amount, (3) a 2-sentence script to say. Be direct.`;
    try {
      const result = await generateWithBrain(prompt, user);
      setCoachText(result.text);
    } catch {
      setCoachText('Unable to load coaching advice right now.');
    } finally {
      setCoachLoading(false);
    }
  }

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
          { label: 'Your Move',      value: activeCount,   color: 'var(--warning)', icon: <AlertCircle size={14} /> },
          { label: 'Pending Reply',  value: awaitingCount, color: 'var(--text-secondary)', icon: <Clock size={14} /> },
          { label: 'Agreed',         value: agreedCount,   color: 'var(--success)', icon: <CheckCircle2 size={14} /> },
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

      {/* ── Desktop split panel ──────────────────────────────────── */}
      <div className="hidden md:flex gap-0 rounded-2xl overflow-hidden" style={{ border: '1px solid var(--border)', minHeight: 520 }}>
        {/* Left: thread list */}
        <div className="w-72 shrink-0 flex flex-col" style={{ borderRight: '1px solid var(--border)', background: 'var(--bg-surface)' }}>
          <div className="p-2 flex-1 overflow-y-auto space-y-0.5">
            {threads.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-12">
                <MessageSquare size={24} style={{ color: 'var(--text-faint)' }} />
                <p className="text-xs" style={{ color: 'var(--text-faint)' }}>No active negotiations</p>
              </div>
            ) : threads.map((thread, i) => {
              const latestOffer = thread.offers[thread.offers.length - 1];
              const isSelected = activeThread?.id === thread.id;
              const cfg = STATUS_CFG[thread.status];
              return (
                <motion.button
                  key={thread.id}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.05 }}
                  onClick={() => openThread(thread)}
                  className="w-full text-left px-3 py-3 rounded-xl transition-all"
                  style={{
                    background: isSelected ? 'var(--accent-dim)' : 'transparent',
                    borderLeft: `3px solid ${isSelected ? 'var(--accent)' : cfg.color}`,
                  }}
                >
                  <div className="flex items-center justify-between mb-1 gap-2">
                    <span className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>{thread.brandName}</span>
                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full shrink-0" style={{ background: cfg.bg, color: cfg.color }}>{cfg.label}</span>
                  </div>
                  <div className="text-[10px] truncate mb-1" style={{ color: 'var(--text-faint)' }}>{thread.dealTitle}</div>
                  <div className="syne num text-sm font-black" style={{ color: 'var(--text-secondary)' }}>{formatAmount(latestOffer.amount)}</div>
                </motion.button>
              );
            })}
          </div>
        </div>
        {/* Right: thread detail (inline on desktop) */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {activeThread ? (
            <div className="flex-1 overflow-y-auto px-6 pt-5 pb-4 flex flex-col gap-5">
              <div className="flex items-center gap-3 flex-wrap">
                <span className="syne text-xl font-black" style={{ color: 'var(--text-primary)' }}>{activeThread.brandName}</span>
                <PlatformBadge platform={activeThread.platform} />
                <StatusBadge status={activeThread.status} />
              </div>
              <p className="text-sm -mt-3" style={{ color: 'var(--text-secondary)' }}>{activeThread.dealTitle}</p>
              {activeThread.status === 'agreed' && agreedAmount && (
                <div className="rounded-2xl p-4 flex items-center gap-3" style={{ background: 'rgba(62,207,142,0.12)', border: '1px solid rgba(62,207,142,0.3)' }}>
                  <CheckCircle2 size={20} style={{ color: 'var(--success)', flexShrink: 0 }} />
                  <div>
                    <p className="font-semibold text-sm" style={{ color: 'var(--success)' }}>Deal Agreed</p>
                    <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>Confirmed: <span className="num font-bold">{formatAmount(agreedAmount)}</span></p>
                  </div>
                </div>
              )}
              {activeThread.status === 'declined' && (
                <div className="rounded-2xl p-4 flex items-center gap-3" style={{ background: 'rgba(240,68,56,0.1)', border: '1px solid rgba(240,68,56,0.25)' }}>
                  <XCircle size={20} style={{ color: 'var(--danger)', flexShrink: 0 }} />
                  <p className="text-sm font-semibold" style={{ color: 'var(--danger)' }}>Offer declined</p>
                </div>
              )}
              <div className="flex flex-col gap-4">
                <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-faint)' }}>Offer History</p>
                {activeThread.offers.map(offer => <OfferBubble key={offer.id} offer={offer} />)}
              </div>
              {activeThread.status === 'awaiting_brand' && (
                <div className="rounded-xl p-4 flex items-center gap-3" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}>
                  <Clock size={16} style={{ color: 'var(--text-faint)', flexShrink: 0 }} />
                  <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Counter sent. Waiting for the brand to respond.</p>
                </div>
              )}
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center gap-3" style={{ color: 'var(--text-faint)' }}>
              <MessageSquare size={32} strokeWidth={1.5} />
              <p className="text-sm">Select a negotiation to view the thread</p>
            </div>
          )}
          {/* Counter input — always at bottom when thread is active and it's your move */}
          {activeThread?.status === 'your_move' && (
            <div className="px-6 py-4 flex flex-col gap-3" style={{ borderTop: '1px solid var(--border)', background: 'var(--bg-base)' }}>
              {latestBrandOffer && <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>Brand offer: <span className="num font-bold" style={{ color: 'var(--text-primary)' }}>{formatAmount(latestBrandOffer.amount)}</span></p>}
              <div className="flex gap-2">
                <div className="flex items-center gap-2 rounded-xl px-3 py-2 flex-1" style={{ background: 'var(--bg-surface)', border: `1px solid ${inputError ? 'var(--danger)' : 'var(--border-hi)'}` }}>
                  <span className="num font-bold text-sm" style={{ color: 'var(--text-secondary)' }}>£</span>
                  <input type="number" value={counterAmount} onChange={e => { setCounterAmount(e.target.value); setInputError(''); }} placeholder="Counter amount" className="flex-1 bg-transparent outline-none text-sm num" style={{ color: 'var(--text-primary)', fontSize: 16 }} />
                </div>
                <button onClick={handleCounter} className="px-4 rounded-xl text-sm font-semibold" style={{ background: 'var(--accent)', color: 'var(--on-accent)', height: 44 }}>
                  <Send size={14} />
                </button>
              </div>
              <div className="flex gap-2">
                <button onClick={handleAccept} className="flex-1 h-10 rounded-xl text-xs font-semibold" style={{ background: 'rgba(62,207,142,0.15)', color: 'var(--success)', border: '1px solid rgba(62,207,142,0.3)' }}>
                  <CheckCircle2 size={13} className="inline mr-1" />Accept
                </button>
                <button onClick={handleDecline} className="flex-1 h-10 rounded-xl text-xs font-semibold" style={{ background: 'rgba(240,68,56,0.1)', color: 'var(--danger)', border: '1px solid rgba(240,68,56,0.2)' }}>
                  <XCircle size={13} className="inline mr-1" />Decline
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Mobile thread list ───────────────────────────────────── */}
      <div className="md:hidden flex flex-col gap-3">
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
                          color: offer.party === 'creator' ? 'var(--accent)' : 'var(--text-primary)',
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

      {threads.length === 0 && (
        <div className="md:hidden flex flex-col items-center gap-3 py-16">
          <MessageSquare size={36} style={{ color: 'var(--text-faint)' }} />
          <p className="text-sm" style={{ color: 'var(--text-faint)' }}>No active negotiations</p>
        </div>
      )}

      {/* ── Negotiation Coach ─────────────────────────────────────── */}
      <div className="mt-6 glass-card rounded-2xl p-4">
        <div className="flex items-center gap-2 mb-3">
          <GraduationCap size={15} style={{ color: 'var(--accent-text)' }} />
          <h2 className="text-xs font-black uppercase tracking-[0.12em]" style={{ color: 'var(--text-secondary)' }}>
            Negotiation Coach
          </h2>
        </div>
        <p className="text-xs mb-3" style={{ color: 'var(--text-faint)' }}>
          Enter a brand's offer and get personalised coaching on whether to accept, counter, or decline.
        </p>
        <div className="flex gap-2 mb-3">
          <div className="flex items-center gap-2 rounded-xl px-3 py-2 flex-1" style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}>
            <span className="num font-bold text-sm" style={{ color: 'var(--text-secondary)' }}>£</span>
            <input
              type="number"
              value={coachOffer}
              onChange={e => setCoachOffer(e.target.value)}
              placeholder="Enter brand's offer"
              className="flex-1 bg-transparent outline-none text-sm num"
              style={{ color: 'var(--text-primary)', fontSize: 16 }}
            />
          </div>
          <button
            onClick={handleCoachMe}
            disabled={coachLoading || !coachOffer}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-opacity disabled:opacity-50"
            style={{ background: 'rgba(207,247,35,0.15)', color: 'var(--accent-text)', border: '1px solid rgba(207,247,35,0.25)' }}
          >
            <span>✦</span> {coachLoading ? 'Thinking…' : 'Coach Me'}
          </button>
        </div>
        {(coachLoading || coachText) && (
          <div className="rounded-2xl p-4" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}>
            <div className="flex items-center gap-2 mb-3">
              <div className="w-5 h-5 rounded-md flex items-center justify-center text-xs font-bold" style={{ color: 'var(--on-accent)',  background: 'var(--accent)' }}>S</div>
              <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>Signal AI</span>
              {coachLoading && <span className="ml-auto text-xs" style={{ color: 'var(--text-faint)' }}>thinking…</span>}
            </div>
            {coachLoading && !coachText && (
              <div className="space-y-2">
                {[1,2,3].map(i => <div key={i} className="h-3 rounded-full animate-pulse" style={{ background: 'var(--bg-elevated)', width: `${90 - i*10}%` }} />)}
              </div>
            )}
            {coachText && (
              <div className="text-sm leading-relaxed whitespace-pre-wrap" style={{ color: 'var(--text-primary)' }}>
                {coachText}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── BottomSheet detail (mobile only) ─────────────────────── */}
      <div className="md:hidden">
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
                style={{ background: 'rgba(62,207,142,0.12)', border: '1px solid rgba(62,207,142,0.3)' }}
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
              >
                <CheckCircle2 size={22} style={{ color: 'var(--success)', flexShrink: 0 }} />
                <div>
                  <p className="font-semibold text-sm" style={{ color: 'var(--success)' }}>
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
                style={{ background: 'rgba(240,68,56,0.1)', border: '1px solid rgba(240,68,56,0.25)' }}
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
              >
                <XCircle size={22} style={{ color: 'var(--danger)', flexShrink: 0 }} />
                <p className="text-sm font-semibold" style={{ color: 'var(--danger)' }}>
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
                    style={{ background: 'var(--bg-surface)', border: `1px solid ${inputError ? 'var(--danger)' : 'var(--border-hi)'}` }}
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
                    <p className="text-xs px-1" style={{ color: 'var(--danger)' }}>{inputError}</p>
                  )}
                </div>

                {/* Buttons */}
                <div className="flex flex-col gap-2">
                  <button
                    className="pressable w-full h-12 rounded-xl flex items-center justify-center gap-2 font-semibold text-sm"
                    style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
                    onClick={handleCounter}
                  >
                    <Send size={15} />
                    Counter Offer
                  </button>

                  <button
                    className="pressable w-full h-12 rounded-xl flex items-center justify-center gap-2 font-semibold text-sm"
                    style={{
                      background: 'transparent',
                      color: 'var(--success)',
                      border: '1px solid rgba(62,207,142,0.4)',
                    }}
                    onClick={handleAccept}
                  >
                    <CheckCircle2 size={15} />
                    Accept Current Offer
                  </button>

                  <button
                    className="pressable w-full h-11 flex items-center justify-center gap-1 font-semibold text-sm"
                    style={{ color: 'var(--danger)', background: 'transparent' }}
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
    </div>
  );
}
