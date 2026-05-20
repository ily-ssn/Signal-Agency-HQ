import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, BarChart, Bar,
} from 'recharts';
import { motion, AnimatePresence } from 'motion/react';
import {
  LayoutDashboard, BookOpen, Briefcase, CheckCircle2, BarChart2,
  DollarSign, MessageCircle, User, Bell, LogOut, Sparkles, ChevronRight,
  Upload, Send, Zap, Clock, TrendingUp,
  Instagram, Youtube, FileText, CheckCircle,
  ArrowUpRight, Plus, X, Video, Calendar,
  Target, Flame, Copy, RefreshCw, ChevronDown,
  Mic, PenTool, LayoutGrid, Users, Lightbulb,
  Activity, Award, ChevronRightSquare,
} from 'lucide-react';
import {
  Profile, Deal, Task, AppNotification, Message, InfluencerProfile,
  TrainingModule, Achievement, ContentAnalytics, EarningsRecord, BrandDealScore,
  ContentEntry, Goal,
} from '../../types';
import {
  DEMO_DEALS, DEMO_TASKS, DEMO_NOTIFICATIONS, DEMO_TRAINING_MODULES,
  DEMO_ACHIEVEMENTS, DEMO_ANALYTICS, DEMO_EARNINGS, DEMO_BRAND_SCORE,
  DEMO_CONTENT_CALENDAR, DEMO_GOALS,
} from '../../data/demoSeed';
import { supabase } from '../../lib/supabaseClient';

/* ── Icons ──────────────────────────────────────────────────── */
const TikTokIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor">
    <path d="M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-2.88 2.5 2.89 2.89 0 01-2.89-2.89 2.89 2.89 0 012.89-2.89c.28 0 .54.04.79.1V9.01a6.27 6.27 0 00-.79-.05 6.34 6.34 0 00-6.34 6.34 6.34 6.34 0 006.34 6.34 6.34 6.34 0 006.33-6.34V8.89a8.18 8.18 0 004.78 1.52V7.01a4.85 4.85 0 01-1.01-.32z" />
  </svg>
);

/* ── Props ──────────────────────────────────────────────────── */
interface Props { user: Profile; onLogout: () => void; }

type Tab = 'home' | 'studio' | 'training' | 'deals' | 'tasks' | 'analytics' | 'earnings' | 'messages' | 'profile';

const NAV_TABS: Array<{ id: Tab; label: string; icon: React.ComponentType<any>; mobileLabel: string }> = [
  { id: 'home',      label: 'Home',         icon: LayoutDashboard, mobileLabel: 'Home'  },
  { id: 'studio',    label: 'Studio',        icon: Video,           mobileLabel: 'Studio' },
  { id: 'training',  label: 'Training',      icon: BookOpen,        mobileLabel: 'Learn' },
  { id: 'deals',     label: 'Deals',         icon: Briefcase,       mobileLabel: 'Deals' },
  { id: 'tasks',     label: 'Tasks',         icon: CheckCircle2,    mobileLabel: 'Tasks' },
  { id: 'analytics', label: 'Analytics',     icon: BarChart2,       mobileLabel: 'Stats' },
  { id: 'earnings',  label: 'Earnings',      icon: DollarSign,      mobileLabel: 'Pay'   },
  { id: 'messages',  label: 'Messages',      icon: MessageCircle,   mobileLabel: 'Chat'  },
  { id: 'profile',   label: 'Profile',       icon: User,            mobileLabel: 'Me'    },
];

/* ── Helpers ─────────────────────────────────────────────────── */
function readLocal<T>(key: string, fb: T): T {
  try { const r = localStorage.getItem(key); return r ? (JSON.parse(r) as T) : fb; } catch { return fb; }
}
const fmt = (n: number) => n >= 1000000 ? `${(n / 1000000).toFixed(1)}M` : n >= 1000 ? `${(n / 1000).toFixed(1)}K` : String(n);
const fmtGBP = (n: number) => `£${n.toLocaleString('en-GB')}`;
const pct = (c: number, t: number) => Math.min(100, Math.round((c / t) * 100));

/* ── Status colours ──────────────────────────────────────────── */
const priorityBg: Record<string, string> = {
  high: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
  medium: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  low: 'bg-slate-500/15 text-slate-400 border-slate-500/30',
};
const campaignBg: Record<string, string> = {
  todo: 'bg-slate-500/15 text-slate-400',
  in_progress: 'bg-blue-500/15 text-blue-400',
  done: 'bg-emerald-500/15 text-emerald-400',
  assigned: 'bg-blue-500/15 text-blue-400',
  completed: 'bg-emerald-500/15 text-emerald-400',
  submitted: 'bg-indigo-500/15 text-indigo-400',
  draft: 'bg-slate-500/15 text-slate-400',
};
const payBg: Record<string, string> = {
  paid: 'bg-emerald-500/15 text-emerald-400',
  pending: 'bg-amber-500/15 text-amber-400',
  partial: 'bg-blue-500/15 text-blue-400',
  processing: 'bg-violet-500/15 text-violet-400',
};
const contentStatusBg: Record<string, string> = {
  idea: 'bg-slate-500/15 text-slate-400',
  filming: 'bg-amber-500/15 text-amber-400',
  editing: 'bg-blue-500/15 text-blue-400',
  scheduled: 'bg-violet-500/15 text-violet-400',
  posted: 'bg-emerald-500/15 text-emerald-400',
};

/* ── Score Ring ──────────────────────────────────────────────── */
function ScoreRing({ score, size = 120, stroke = 10, label }: { score: number; size?: number; stroke?: number; label?: string }) {
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const dash = (score / 100) * circ;
  const tierColor = score >= 85 ? '#a78bfa' : score >= 70 ? '#3b82f6' : score >= 50 ? '#60a5fa' : '#64748b';
  return (
    <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={stroke} />
        <circle
          cx={size/2} cy={size/2} r={r} fill="none"
          stroke={tierColor} strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circ}`}
          style={{ transition: 'stroke-dasharray 1.2s ease-out', filter: `drop-shadow(0 0 6px ${tierColor}60)` }}
        />
      </svg>
      <div className="absolute flex flex-col items-center">
        <span className="syne text-2xl font-bold text-white">{score}</span>
        {label && <span className="text-[10px] text-slate-500 uppercase tracking-widest">{label}</span>}
      </div>
    </div>
  );
}

/* ── Mini Ring ───────────────────────────────────────────────── */
function MiniRing({ value, max, color = '#3b82f6' }: { value: number; max: number; color?: string }) {
  const p = pct(value, max);
  const r = 18, stroke = 4;
  const circ = 2 * Math.PI * r;
  return (
    <svg width={44} height={44} style={{ transform: 'rotate(-90deg)' }}>
      <circle cx={22} cy={22} r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={stroke} />
      <circle cx={22} cy={22} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
        strokeDasharray={`${(p/100)*circ} ${circ}`} style={{ transition: 'stroke-dasharray 1s ease-out' }} />
    </svg>
  );
}

/* ── Tier badge ──────────────────────────────────────────────── */
const TIER_CONFIG = {
  starter:     { label: 'Starter',     color: 'text-slate-400',  bg: 'bg-slate-500/15',   glow: '' },
  rising:      { label: 'Rising',      color: 'text-blue-400',   bg: 'bg-blue-500/15',    glow: 'shadow-[0_0_12px_rgba(59,130,246,0.25)]' },
  established: { label: 'Established', color: 'text-violet-400', bg: 'bg-violet-500/15',  glow: 'shadow-[0_0_12px_rgba(167,139,250,0.25)]' },
  elite:       { label: 'Elite',       color: 'text-amber-400',  bg: 'bg-amber-500/15',   glow: 'shadow-[0_0_12px_rgba(251,191,36,0.3)]' },
};

function TierBadge({ tier }: { tier: keyof typeof TIER_CONFIG }) {
  const c = TIER_CONFIG[tier];
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold syne ${c.bg} ${c.color} ${c.glow} border border-white/5`}>
      <span className="w-1.5 h-1.5 rounded-full bg-current opacity-80" />
      {c.label}
    </span>
  );
}

/* ═══════════════════════════════════════════════════════════════
   MAIN
═══════════════════════════════════════════════════════════════ */
export default function InfluencerDashboard({ user, onLogout }: Props) {
  const LK = {
    profile:   `signal_inf_profile_${user.username}`,
    deals:     `signal_inf_deals_${user.username}`,
    tasks:     `signal_inf_tasks_${user.username}`,
    notifs:    `signal_inf_notifs_${user.username}`,
    training:  `signal_inf_training_${user.username}`,
    messages:  `signal_inf_msgs_${user.username}`,
    calendar:  `signal_inf_calendar_${user.username}`,
    goals:     `signal_inf_goals_${user.username}`,
  };

  const [tab, setTab] = useState<Tab>('home');
  const [deals, setDeals] = useState<Deal[]>(readLocal(LK.deals, DEMO_DEALS as Deal[]));
  const [tasks, setTasks] = useState<Task[]>(readLocal(LK.tasks, DEMO_TASKS as Task[]));
  const [notifs, setNotifs] = useState<AppNotification[]>(readLocal(LK.notifs, DEMO_NOTIFICATIONS.map((n, i) => ({ ...n, id: `n-${i}`, user_id: user.id, is_read: false, created_at: new Date().toISOString() })) as AppNotification[]));
  const [training, setTraining] = useState<TrainingModule[]>(readLocal(LK.training, DEMO_TRAINING_MODULES));
  const [calendar, setCalendar] = useState<ContentEntry[]>(readLocal(LK.calendar, DEMO_CONTENT_CALENDAR as ContentEntry[]));
  const [goals] = useState<Goal[]>(readLocal(LK.goals, DEMO_GOALS as Goal[]));
  const [score] = useState<BrandDealScore>(DEMO_BRAND_SCORE);
  const [showNotifs, setShowNotifs] = useState(false);
  const [msgInput, setMsgInput] = useState('');
  const [messages, setMessages] = useState<Message[]>(readLocal(LK.messages, [] as Message[]));
  const [aiLoading, setAiLoading] = useState(false);
  const [aiTip, setAiTip] = useState('Your engagement is up 12% this week — reply to comments within the first hour for a further boost!');
  const [captionTopic, setCaptionTopic] = useState('');
  const [generatedCaption, setGeneratedCaption] = useState('');
  const [hookTopic, setHookTopic] = useState('');
  const [generatedHooks, setGeneratedHooks] = useState<string[]>([]);
  const [studioAiLoading, setStudioAiLoading] = useState(false);
  const [expandedModule, setExpandedModule] = useState<string | null>(null);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [selectedEntry, setSelectedEntry] = useState<ContentEntry | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const unreadNotifs = notifs.filter(n => !n.is_read).length;
  const unreadMsgs = messages.filter(m => m.recipient_id === user.id && !m.is_read).length;

  useEffect(() => { localStorage.setItem(LK.deals, JSON.stringify(deals)); }, [deals]);
  useEffect(() => { localStorage.setItem(LK.tasks, JSON.stringify(tasks)); }, [tasks]);
  useEffect(() => { localStorage.setItem(LK.notifs, JSON.stringify(notifs)); }, [notifs]);
  useEffect(() => { localStorage.setItem(LK.training, JSON.stringify(training)); }, [training]);
  useEffect(() => { localStorage.setItem(LK.calendar, JSON.stringify(calendar)); }, [calendar]);
  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  function markAllRead() { setNotifs(p => p.map(n => ({ ...n, is_read: true }))); }

  function completeTask(id: string) {
    setTasks(p => p.map(t => t.id === id ? { ...t, status: 'done', completed_at: new Date().toISOString() } : t));
  }

  function completeModule(id: string) {
    setTraining(p => p.map(m => m.id === id ? { ...m, is_completed: true, completed_at: new Date().toISOString() } : m));
  }

  function addTask() {
    if (!newTaskTitle.trim()) return;
    const t: Task = {
      id: `task-${Date.now()}`,
      assigned_to: user.id,
      title: newTaskTitle.trim(),
      priority: 'medium',
      status: 'todo',
      requires_proof: false,
    };
    setTasks(p => [t, ...p]);
    setNewTaskTitle('');
  }

  function sendMessage() {
    if (!msgInput.trim()) return;
    const msg: Message = {
      id: `msg-${Date.now()}`,
      sender_id: user.id,
      recipient_id: 'manager-1',
      body: msgInput.trim(),
      is_read: false,
      created_at: new Date().toISOString(),
    };
    setMessages(p => [...p, msg]);
    setMsgInput('');
    localStorage.setItem(LK.messages, JSON.stringify([...messages, msg]));
    setTimeout(() => {
      const reply: Message = {
        id: `msg-r-${Date.now()}`,
        sender_id: 'manager-1',
        recipient_id: user.id,
        body: 'Got it. I\'ll get back to you shortly.',
        is_read: true,
        created_at: new Date().toISOString(),
      };
      setMessages(p => [...p, reply]);
    }, 1500);
  }

  async function generateAiCaption() {
    if (!captionTopic.trim()) return;
    setStudioAiLoading(true);
    setGeneratedCaption('');
    try {
      const key = (import.meta as any).env?.VITE_GEMINI_API_KEY || (typeof process !== 'undefined' && process.env?.GEMINI_API_KEY);
      if (!key) throw new Error('no key');
      const { GoogleGenAI } = await import('@google/genai');
      const ai = new GoogleGenAI({ apiKey: key });
      const res = await ai.models.generateContent({
        model: 'gemini-2.0-flash',
        contents: `Write an engaging Instagram/TikTok caption for a beauty/lifestyle influencer about: "${captionTopic}". Include relevant emojis, a hook sentence, 2-3 short lines, a CTA, and 5-8 hashtags. Keep it authentic and conversational.`,
      });
      setGeneratedCaption(res.text || '');
    } catch {
      setGeneratedCaption(`✨ ${captionTopic} — and honestly? This has changed everything.\n\nI wasn't expecting to love it this much but here we are 🫶\n\nDrop a 💙 if you want the full routine!\n\n#content #creator #lifestyle #beauty #authentic #dayinmylife #ukinfluencer`);
    } finally {
      setStudioAiLoading(false);
    }
  }

  async function generateHooks() {
    if (!hookTopic.trim()) return;
    setStudioAiLoading(true);
    setGeneratedHooks([]);
    try {
      const key = (import.meta as any).env?.VITE_GEMINI_API_KEY || (typeof process !== 'undefined' && process.env?.GEMINI_API_KEY);
      if (!key) throw new Error('no key');
      const { GoogleGenAI } = await import('@google/genai');
      const ai = new GoogleGenAI({ apiKey: key });
      const res = await ai.models.generateContent({
        model: 'gemini-2.0-flash',
        contents: `Generate 5 viral TikTok/Reels hook lines for a beauty/lifestyle creator about: "${hookTopic}". Make each hook under 10 words, use curiosity, contrast, or shock. Return as numbered list.`,
      });
      const lines = (res.text || '').split('\n').filter(l => /^\d/.test(l.trim())).map(l => l.replace(/^\d+[\.\)]\s*/, '').trim()).filter(Boolean);
      setGeneratedHooks(lines.length ? lines : [
        `Wait — I\'ve been doing this WRONG for years`,
        `POV: you finally stop making this mistake`,
        `The ${hookTopic} trick no one is talking about`,
        `I tried this for 7 days. Here\'s what happened`,
        `This changed my entire routine and I\'m obsessed`,
      ]);
    } catch {
      setGeneratedHooks([
        `Wait — I've been doing this WRONG for years`,
        `POV: you finally stop making this mistake`,
        `The ${hookTopic} trick no one is talking about`,
        `I tried this for 7 days. Here's what happened`,
        `This changed my entire routine and I'm obsessed`,
      ]);
    } finally {
      setStudioAiLoading(false);
    }
  }

  async function refreshAiTip() {
    setAiLoading(true);
    try {
      const key = (import.meta as any).env?.VITE_GEMINI_API_KEY || (typeof process !== 'undefined' && process.env?.GEMINI_API_KEY);
      if (!key) throw new Error('no key');
      const { GoogleGenAI } = await import('@google/genai');
      const ai = new GoogleGenAI({ apiKey: key });
      const res = await ai.models.generateContent({
        model: 'gemini-2.0-flash',
        contents: `Give a single, specific, actionable content tip for a beauty/lifestyle influencer with 84K Instagram and 129K TikTok followers. Their engagement rate is 5.3%. Brand deal score: 74/100. Make it specific and motivating. Max 2 sentences.`,
      });
      setAiTip(res.text?.trim() || aiTip);
    } catch { /* keep current */ }
    finally { setAiLoading(false); }
  }

  const todoTasks = tasks.filter(t => t.status === 'todo');
  const inProgressTasks = tasks.filter(t => t.status === 'in_progress');
  const doneTasks = tasks.filter(t => t.status === 'done');
  const completedModules = training.filter(m => m.is_completed).length;
  const totalEarned = DEMO_EARNINGS.filter(e => e.status === 'paid').reduce((a, e) => a + e.amount, 0);

  /* ── Tab renders ──────────────────────────────────────────────── */

  function renderHome() {
    return (
      <div className="space-y-6 pb-24 lg:pb-6">
        {/* Header hero */}
        <div className="glass rounded-2xl p-6 relative overflow-hidden">
          <div className="orb orb-blue w-64 h-64 -top-20 -right-20 opacity-60" />
          <div className="relative flex flex-col lg:flex-row lg:items-center gap-6">
            {/* Score ring */}
            <div className="flex flex-col items-center gap-2">
              <ScoreRing score={score.total} size={130} stroke={10} label="score" />
              <TierBadge tier={score.tier} />
            </div>
            {/* Info */}
            <div className="flex-1">
              <p className="text-slate-400 text-sm mb-1">Welcome back,</p>
              <h2 className="syne text-2xl font-bold text-white mb-1">{user.full_name}</h2>
              <p className="text-blue-400 text-sm mb-4">Next milestone: <strong>{score.next_milestone}</strong> at {score.next_milestone_threshold}</p>
              <div className="w-full h-1.5 rounded-full bg-white/5 mb-1">
                <div className="h-1.5 rounded-full bg-gradient-to-r from-blue-500 to-violet-500 transition-all duration-1000"
                  style={{ width: `${pct(score.total, score.next_milestone_threshold)}%` }} />
              </div>
              <p className="text-slate-500 text-xs">{score.next_milestone_threshold - score.total} points to next tier</p>
            </div>
            {/* Sub-scores */}
            <div className="grid grid-cols-2 gap-2 lg:w-48">
              {[
                { label: 'Followers', val: score.follower_score },
                { label: 'Engagement', val: score.engagement_score },
                { label: 'Tasks', val: score.task_completion_score },
                { label: 'Training', val: score.training_score },
              ].map(s => (
                <div key={s.label} className="glass-blue rounded-xl p-2 text-center">
                  <div className="syne text-lg font-bold text-blue-400">{s.val}</div>
                  <div className="text-xs text-slate-500">{s.label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Quick stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: 'Instagram', value: fmt(84200), icon: Instagram, color: 'text-pink-400', sub: '+2.4K this month' },
            { label: 'TikTok', value: fmt(129000), icon: TikTokIcon, color: 'text-slate-300', sub: '+8.1K this month' },
            { label: 'Active Deals', value: deals.filter(d => ['assigned','in_progress'].includes(d.campaign_status)).length.toString(), icon: Briefcase, color: 'text-blue-400', sub: 'in progress' },
            { label: 'Earned Total', value: fmtGBP(totalEarned), icon: DollarSign, color: 'text-emerald-400', sub: 'all time' },
          ].map((s, i) => (
            <motion.div key={s.label} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.08 }}
              className="glass glass-hover rounded-2xl p-4 cursor-default">
              <div className={`mb-2 ${s.color}`}><s.icon size={18} /></div>
              <div className="syne text-xl font-bold text-white">{s.value}</div>
              <div className="text-xs text-slate-500 mt-0.5">{s.label}</div>
              <div className="text-xs text-slate-600 mt-1">{s.sub}</div>
            </motion.div>
          ))}
        </div>

        {/* AI Coach */}
        <div className="glass-blue rounded-2xl p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl gradient-blue flex items-center justify-center flex-shrink-0 glow-blue-sm">
                <Sparkles size={16} className="text-white" />
              </div>
              <div>
                <p className="text-xs text-blue-400 font-semibold uppercase tracking-widest mb-1">Performance Insight</p>
                <p className="text-slate-300 text-sm leading-relaxed">{aiLoading ? 'Thinking...' : aiTip}</p>
              </div>
            </div>
            <button onClick={refreshAiTip} disabled={aiLoading}
              className="flex-shrink-0 p-2 glass rounded-xl hover:bg-white/10 transition-colors disabled:opacity-40">
              <RefreshCw size={14} className={`text-blue-400 ${aiLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Goals */}
        <div>
          <h3 className="syne text-base font-bold text-white mb-3">Monthly Goals</h3>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {goals.map(g => {
              const p = pct(g.current, g.target);
              const goalMeta: Record<string, { color: string; Icon: React.ComponentType<any> }> = {
                followers: { color: '#3b82f6', Icon: Users },
                earnings:  { color: '#10b981', Icon: DollarSign },
                deals:     { color: '#a78bfa', Icon: Briefcase },
                engagement:{ color: '#f59e0b', Icon: TrendingUp },
                content:   { color: '#ec4899', Icon: Video },
              };
              const { color: c, Icon: GoalIcon } = goalMeta[g.category] || goalMeta.followers;
              return (
                <div key={g.id} className="glass glass-hover rounded-2xl p-4">
                  <div className="flex items-center gap-3">
                    <div className="relative flex-shrink-0">
                      <MiniRing value={g.current} max={g.target} color={c} />
                      <div className="absolute inset-0 flex items-center justify-center">
                        <span className="text-[9px] font-bold" style={{ color: c }}>{p}%</span>
                      </div>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 mb-0.5">
                        <GoalIcon size={13} style={{ color: c }} />
                        <span className="text-sm text-white font-medium truncate">{g.label}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-slate-500">
                          {g.category === 'earnings' ? fmtGBP(g.current) : fmt(g.current)} / {g.category === 'earnings' ? fmtGBP(g.target) : fmt(g.target)} {g.unit}
                        </span>
                        <span className="text-xs font-semibold" style={{ color: c }}>{p}%</span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Active Deals Snapshot */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h3 className="syne text-base font-bold text-white">Active Deals</h3>
            <button onClick={() => setTab('deals')} className="text-xs text-blue-400 hover:text-blue-300 flex items-center gap-1">
              View all <ChevronRight size={12} />
            </button>
          </div>
          <div className="space-y-2">
            {deals.filter(d => ['assigned','in_progress'].includes(d.campaign_status)).slice(0, 3).map(d => (
              <div key={d.id} className="glass glass-hover rounded-2xl p-4 flex items-center gap-4">
                <div className="w-10 h-10 rounded-xl gradient-blue flex items-center justify-center flex-shrink-0">
                  <Briefcase size={14} className="text-white" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold text-white truncate">{d.brand_name}</div>
                  <div className="text-xs text-slate-500 truncate">{d.platform}</div>
                </div>
                <div className="text-right flex-shrink-0">
                  <div className="syne text-sm font-bold text-emerald-400">{fmtGBP(d.amount)}</div>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${campaignBg[d.campaign_status] || ''}`}>
                    {d.campaign_status.replace('_', ' ')}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Achievements */}
        <div>
          <h3 className="syne text-base font-bold text-white mb-3">Achievements</h3>
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
            {DEMO_ACHIEVEMENTS.map(a => {
              const achIconMap: Record<string, React.ComponentType<any>> = {
                milestone: Target,
                consistency: Activity,
                deals: Briefcase,
                training: BookOpen,
              };
              const AchIcon = achIconMap[a.category] || Award;
              return (
                <div key={a.id} className={`glass rounded-2xl p-4 ${a.is_earned ? 'glass-blue' : 'opacity-50'}`}>
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center mb-3 ${a.is_earned ? 'gradient-blue' : 'bg-white/5'}`}>
                    <AchIcon size={15} className={a.is_earned ? 'text-white' : 'text-slate-500'} />
                  </div>
                  <div className="text-sm font-semibold text-white mb-0.5">{a.title}</div>
                  <div className="text-xs text-slate-500 mb-3 leading-relaxed">{a.description}</div>
                  <div className="w-full h-0.5 rounded-full bg-white/5">
                    <div className="h-0.5 rounded-full bg-blue-500 transition-all" style={{ width: `${pct(a.progress, a.target)}%` }} />
                  </div>
                  <div className="text-[10px] text-slate-600 mt-1.5">{a.progress} / {a.target}</div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  function renderStudio() {
    const weekDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const platformIcon = (p: string) => {
      if (p === 'instagram') return <Instagram size={12} />;
      if (p === 'tiktok') return <TikTokIcon className="w-3 h-3" />;
      if (p === 'youtube') return <Youtube size={12} />;
      return <LayoutGrid size={12} />;
    };

    return (
      <div className="space-y-6 pb-24 lg:pb-6">
        <div>
          <h2 className="syne text-xl font-bold text-white mb-1">Content Studio</h2>
          <p className="text-slate-500 text-sm">Plan, create, and optimise your content</p>
        </div>

        {/* Weekly Calendar */}
        <div>
          <h3 className="syne text-base font-bold text-white mb-3 flex items-center gap-2">
            <Calendar size={16} className="text-blue-400" /> This Week
          </h3>
          <div className="grid grid-cols-7 gap-1.5">
            {weekDays.map(day => {
              const entry = calendar.find(e => e.day_label === day);
              return (
                <button key={day} onClick={() => entry && setSelectedEntry(entry)}
                  className={`glass rounded-xl p-2 text-center transition-all min-h-[80px] flex flex-col items-center justify-start gap-1 ${entry ? 'glass-hover cursor-pointer' : 'opacity-40'}`}>
                  <div className="text-[10px] text-slate-500 font-semibold uppercase">{day}</div>
                  {entry ? (
                    <>
                      <div className="text-blue-400">{platformIcon(entry.platform)}</div>
                      <div className={`text-[9px] px-1 py-0.5 rounded-full w-full text-center truncate ${contentStatusBg[entry.status]}`}>
                        {entry.status}
                      </div>
                      <div className="text-[9px] text-slate-400 leading-tight line-clamp-2 text-center">{entry.title}</div>
                    </>
                  ) : (
                    <Plus size={12} className="text-slate-600 mt-2" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Content list */}
        <div>
          <h3 className="syne text-base font-bold text-white mb-3">Content Pipeline</h3>
          <div className="space-y-2">
            {calendar.map(e => (
              <div key={e.id} className="glass glass-hover rounded-2xl p-4 flex items-center gap-4 cursor-pointer" onClick={() => setSelectedEntry(e)}>
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${e.is_brand_deal ? 'gradient-blue' : 'bg-white/5'}`}>
                  {e.platform === 'instagram' ? <Instagram size={16} className={e.is_brand_deal ? 'text-white' : 'text-pink-400'} />
                    : e.platform === 'tiktok' ? <TikTokIcon className={`w-4 h-4 ${e.is_brand_deal ? 'text-white' : 'text-slate-300'}`} />
                    : <Video size={16} className="text-blue-400" />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="text-sm font-semibold text-white truncate">{e.title}</span>
                    {e.is_brand_deal && <span className="text-[9px] bg-blue-500/20 text-blue-400 border border-blue-500/30 px-1.5 py-0.5 rounded-full">Brand Deal</span>}
                  </div>
                  <div className="text-xs text-slate-500">{e.day_label} · {e.content_type.replace('_', ' ')}</div>
                </div>
                <span className={`text-xs px-2 py-1 rounded-full font-medium flex-shrink-0 ${contentStatusBg[e.status]}`}>
                  {e.status}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* AI Caption Generator */}
        <div className="glass rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <Sparkles size={16} className="text-blue-400" />
            <h3 className="syne text-base font-bold text-white">AI Caption Generator</h3>
          </div>
          <div className="flex gap-2 mb-3">
            <input value={captionTopic} onChange={e => setCaptionTopic(e.target.value)}
              placeholder="What's your content about? (e.g. morning routine, Luma Skin review)"
              className="flex-1 bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500/50"
              onKeyDown={e => e.key === 'Enter' && generateAiCaption()} />
            <button onClick={generateAiCaption} disabled={studioAiLoading || !captionTopic.trim()}
              className="gradient-blue glow-blue-sm px-4 py-2.5 rounded-xl text-sm font-semibold text-white disabled:opacity-40 transition-opacity flex items-center gap-2">
              {studioAiLoading ? <RefreshCw size={14} className="animate-spin" /> : <Sparkles size={14} />}
              Generate
            </button>
          </div>
          {generatedCaption && (
            <div className="glass-blue rounded-xl p-4">
              <p className="text-sm text-slate-300 whitespace-pre-line leading-relaxed">{generatedCaption}</p>
              <button onClick={() => { navigator.clipboard.writeText(generatedCaption); }}
                className="mt-3 flex items-center gap-1.5 text-xs text-blue-400 hover:text-blue-300">
                <Copy size={12} /> Copy caption
              </button>
            </div>
          )}
        </div>

        {/* AI Hook Generator */}
        <div className="glass rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <Mic size={16} className="text-violet-400" />
            <h3 className="syne text-base font-bold text-white">AI Hook Generator</h3>
          </div>
          <div className="flex gap-2 mb-3">
            <input value={hookTopic} onChange={e => setHookTopic(e.target.value)}
              placeholder="Topic for your hook (e.g. skincare, fitness journey)"
              className="flex-1 bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-violet-500/50"
              onKeyDown={e => e.key === 'Enter' && generateHooks()} />
            <button onClick={generateHooks} disabled={studioAiLoading || !hookTopic.trim()}
              className="bg-violet-600 hover:bg-violet-500 px-4 py-2.5 rounded-xl text-sm font-semibold text-white disabled:opacity-40 transition-colors flex items-center gap-2">
              {studioAiLoading ? <RefreshCw size={14} className="animate-spin" /> : <Zap size={14} />}
              Generate
            </button>
          </div>
          {generatedHooks.length > 0 && (
            <div className="space-y-2">
              {generatedHooks.map((h, i) => (
                <div key={i} className="glass rounded-xl p-3 flex items-center justify-between gap-3">
                  <span className="text-sm text-slate-300">"{h}"</span>
                  <button onClick={() => navigator.clipboard.writeText(h)}
                    className="flex-shrink-0 p-1.5 glass hover:bg-white/10 rounded-lg transition-colors">
                    <Copy size={12} className="text-slate-400" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Content idea bank */}
        <div className="glass rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <PenTool size={16} className="text-emerald-400" />
            <h3 className="syne text-base font-bold text-white">Content Idea Bank</h3>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
            {[
              { idea: 'Day in my life: filming a brand deal from brief to post', category: 'Vlog' },
              { idea: '5 products I\'m repurchasing this month', category: 'Review' },
              { idea: 'Honest skincare routine — no filter, no edits', category: 'Authentic' },
              { idea: 'A week in my life as a full-time creator', category: 'Vlog' },
              { idea: 'React to my first piece of viral content', category: 'Throwback' },
              { idea: 'Get ready with me + live Q&A in comments', category: 'GRWM' },
            ].map((item, i) => (
              <div key={i} className="glass glass-hover rounded-xl p-3.5 cursor-pointer">
                <p className="text-sm text-slate-300 leading-relaxed mb-2">{item.idea}</p>
                <span className="text-[10px] px-2 py-0.5 bg-white/5 text-slate-500 rounded border border-white/5 uppercase tracking-wider">{item.category}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Entry detail modal */}
        <AnimatePresence>
          {selectedEntry && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/70 z-50 flex items-end lg:items-center justify-center p-4"
              onClick={() => setSelectedEntry(null)}>
              <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}
                className="glass rounded-2xl p-6 w-full max-w-md" onClick={e => e.stopPropagation()}>
                <div className="flex items-center justify-between mb-4">
                  <h3 className="syne text-lg font-bold text-white">{selectedEntry.title}</h3>
                  <button onClick={() => setSelectedEntry(null)} className="glass rounded-xl p-2 hover:bg-white/10">
                    <X size={16} className="text-slate-400" />
                  </button>
                </div>
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <span className={`text-xs px-2 py-1 rounded-full font-medium ${contentStatusBg[selectedEntry.status]}`}>{selectedEntry.status}</span>
                    <span className="text-xs text-slate-500">{selectedEntry.day_label} · {selectedEntry.content_type}</span>
                    {selectedEntry.is_brand_deal && <span className="text-xs bg-blue-500/20 text-blue-400 border border-blue-500/30 px-1.5 py-0.5 rounded-full">{selectedEntry.brand_name}</span>}
                  </div>
                  {selectedEntry.hook && (
                    <div>
                      <p className="text-xs text-slate-500 mb-1">Hook</p>
                      <p className="text-sm text-slate-300 italic">"{selectedEntry.hook}"</p>
                    </div>
                  )}
                  <div className="grid grid-cols-3 gap-2">
                    {(['idea', 'filming', 'editing', 'scheduled', 'posted'] as const).map(s => (
                      <button key={s} onClick={() => {
                        setCalendar(p => p.map(e => e.id === selectedEntry.id ? { ...e, status: s } : e));
                        setSelectedEntry(prev => prev ? { ...prev, status: s } : null);
                      }} className={`text-xs py-2 px-3 rounded-xl border transition-colors ${selectedEntry.status === s ? 'border-blue-500 bg-blue-500/20 text-blue-400' : 'border-white/10 text-slate-500 hover:bg-white/5'}`}>
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  function renderTraining() {
    const totalPts = training.filter(m => m.is_completed).reduce((a, m) => a + m.points, 0);
    const maxPts = training.reduce((a, m) => a + m.points, 0);
    return (
      <div className="space-y-6 pb-24 lg:pb-6">
        {/* Progress bar */}
        <div className="glass rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="syne text-base font-bold text-white">Training Progress</h3>
              <p className="text-sm text-slate-500">{completedModules}/{training.length} modules · {totalPts} pts earned</p>
            </div>
            <div className="syne text-2xl font-bold text-blue-400">{Math.round((completedModules / training.length) * 100)}%</div>
          </div>
          <div className="w-full h-2 rounded-full bg-white/5">
            <div className="h-2 rounded-full bg-gradient-to-r from-blue-500 to-violet-500 transition-all duration-700"
              style={{ width: `${(completedModules / training.length) * 100}%` }} />
          </div>
        </div>

        {/* Modules */}
        <div className="space-y-3">
          {training.map((mod, i) => (
            <motion.div key={mod.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}
              className={`glass rounded-2xl overflow-hidden transition-all ${mod.is_completed ? 'opacity-80' : ''}`}>
              <div className="p-4 flex items-center gap-4 cursor-pointer" onClick={() => setExpandedModule(expandedModule === mod.id ? null : mod.id)}>
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 ${mod.is_completed ? 'gradient-blue' : 'bg-white/5'}`}>
                  {mod.is_completed
                    ? <CheckCircle size={18} className="text-white" />
                    : (() => {
                        const trainingIconMap: Record<string, React.ComponentType<any>> = {
                          brand_deals: Briefcase, content_creation: Video,
                          analytics: BarChart2, mindset: Lightbulb, platform_growth: TrendingUp,
                        };
                        const TrIcon = trainingIconMap[mod.category] || BookOpen;
                        return <TrIcon size={18} className="text-slate-400" />;
                      })()
                  }
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-white">{mod.title}</span>
                    {mod.is_completed && <span className="text-xs bg-emerald-500/15 text-emerald-400 px-1.5 py-0.5 rounded-full">Done</span>}
                  </div>
                  <div className="flex items-center gap-3 mt-0.5 text-xs text-slate-500">
                    <span className="flex items-center gap-1"><Clock size={10} /> {mod.duration_minutes}min</span>
                    <span className="capitalize">{mod.difficulty}</span>
                    <span className="text-blue-400">+{mod.points}pts</span>
                  </div>
                </div>
                <ChevronDown size={16} className={`text-slate-500 transition-transform ${expandedModule === mod.id ? 'rotate-180' : ''}`} />
              </div>
              <AnimatePresence>
                {expandedModule === mod.id && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden">
                    <div className="px-4 pb-4 space-y-3">
                      <p className="text-sm text-slate-400">{mod.description}</p>
                      {mod.tips && (
                        <div>
                          <p className="text-xs text-blue-400 font-semibold mb-2">Key Tips</p>
                          <ul className="space-y-1.5">
                            {mod.tips.map((tip, j) => (
                              <li key={j} className="flex items-start gap-2 text-xs text-slate-400">
                                <ChevronRight size={10} className="text-blue-400 mt-0.5 flex-shrink-0" /> {tip}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {!mod.is_completed && (
                        <button onClick={() => completeModule(mod.id)}
                          className="gradient-blue glow-blue-sm w-full py-2.5 rounded-xl text-sm font-semibold text-white flex items-center justify-center gap-2">
                          <CheckCircle size={14} /> Mark as Complete (+{mod.points}pts)
                        </button>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          ))}
        </div>
      </div>
    );
  }

  function renderDeals() {
    return (
      <div className="space-y-4 pb-24 lg:pb-6">
        <h2 className="syne text-xl font-bold text-white">My Deals</h2>
        {deals.map(d => (
          <div key={d.id} className="glass glass-hover rounded-2xl p-5">
            <div className="flex items-start justify-between gap-3 mb-3">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <h3 className="syne font-bold text-white">{d.brand_name}</h3>
                  {d.proof_required && <span className="text-[10px] bg-amber-500/15 text-amber-400 border border-amber-500/30 px-1.5 py-0.5 rounded-full">Proof needed</span>}
                </div>
                <p className="text-xs text-slate-500">{d.platform}</p>
              </div>
              <div className="text-right flex-shrink-0">
                <div className="syne text-lg font-bold text-emerald-400">{fmtGBP(d.amount)}</div>
                <div className="flex gap-1 mt-1 justify-end flex-wrap">
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${payBg[d.payment_status]}`}>{d.payment_status}</span>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${campaignBg[d.campaign_status]}`}>{d.campaign_status.replace('_', ' ')}</span>
                </div>
              </div>
            </div>
            <p className="text-xs text-slate-500 mb-3">{d.deliverables}</p>
            {d.deadline && (
              <div className="flex items-center gap-1.5 text-xs text-slate-600">
                <Clock size={11} /> Deadline: {new Date(d.deadline).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
              </div>
            )}
            {d.notes && <p className="text-xs text-slate-600 mt-2 italic">"{d.notes}"</p>}
            {d.proof_required && d.campaign_status !== 'completed' && (
              <button className="mt-3 flex items-center gap-2 text-xs text-blue-400 border border-blue-500/30 rounded-xl px-3 py-2 hover:bg-blue-500/10 transition-colors">
                <Upload size={12} /> Upload proof
              </button>
            )}
          </div>
        ))}
      </div>
    );
  }

  function renderTasks() {
    const cols: Array<{ key: Task['status']; label: string; items: Task[] }> = [
      { key: 'todo', label: 'To Do', items: todoTasks },
      { key: 'in_progress', label: 'In Progress', items: inProgressTasks },
      { key: 'done', label: 'Done', items: doneTasks },
    ];
    return (
      <div className="pb-24 lg:pb-6">
        <div className="flex items-center gap-2 mb-4">
          <input value={newTaskTitle} onChange={e => setNewTaskTitle(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && addTask()}
            placeholder="Add a task..."
            className="flex-1 bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500/50" />
          <button onClick={addTask} disabled={!newTaskTitle.trim()}
            className="gradient-blue glow-blue-sm p-2.5 rounded-xl disabled:opacity-40">
            <Plus size={16} className="text-white" />
          </button>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {cols.map(col => (
            <div key={col.key}>
              <div className="flex items-center gap-2 mb-3">
                <span className="text-sm font-semibold text-white">{col.label}</span>
                <span className="text-xs bg-white/5 text-slate-400 px-2 py-0.5 rounded-full">{col.items.length}</span>
              </div>
              <div className="space-y-2">
                {col.items.map(t => (
                  <div key={t.id} className={`glass rounded-2xl p-3 ${t.is_ai_generated ? 'border-l-2 border-violet-500' : ''}`}>
                    <div className="flex items-start gap-2">
                      <button onClick={() => col.key !== 'done' && completeTask(t.id)}
                        className={`w-5 h-5 rounded-full border-2 flex-shrink-0 mt-0.5 flex items-center justify-center transition-colors ${t.status === 'done' ? 'bg-emerald-500 border-emerald-500' : 'border-slate-600 hover:border-blue-500'}`}>
                        {t.status === 'done' && <CheckCircle size={10} className="text-white" />}
                      </button>
                      <div className="flex-1 min-w-0">
                        <p className={`text-sm ${t.status === 'done' ? 'line-through text-slate-600' : 'text-slate-300'}`}>{t.title}</p>
                        <div className="flex items-center gap-2 mt-1 flex-wrap">
                          <span className={`text-[10px] px-1.5 py-0.5 rounded-full border ${priorityBg[t.priority]}`}>{t.priority}</span>
                          {t.is_ai_generated && <span className="text-[10px] text-violet-400 flex items-center gap-0.5"><Sparkles size={8} /> AI</span>}
                          {t.due_date && <span className="text-[10px] text-slate-600 flex items-center gap-0.5"><Clock size={8} />{new Date(t.due_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
                {col.items.length === 0 && (
                  <div className="glass rounded-2xl p-4 text-center text-xs text-slate-600">Nothing here</div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  function renderAnalytics() {
    return (
      <div className="space-y-6 pb-24 lg:pb-6">
        <h2 className="syne text-xl font-bold text-white">Analytics</h2>
        {/* Follower growth */}
        <div className="glass rounded-2xl p-5">
          <h3 className="syne text-sm font-bold text-white mb-4">Follower Growth</h3>
          <ResponsiveContainer width="100%" height={200}>
            <AreaChart data={DEMO_ANALYTICS}>
              <defs>
                <linearGradient id="ig" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#ec4899" stopOpacity={0.3} />
                  <stop offset="100%" stopColor="#ec4899" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="tt" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.3} />
                  <stop offset="100%" stopColor="#3b82f6" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
              <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={v => fmt(v)} />
              <Tooltip contentStyle={{ background: '#0f1729', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 12, color: '#f1f5f9' }} formatter={(v: any) => fmt(v)} />
              <Area type="monotone" dataKey="ig_followers" name="Instagram" stroke="#ec4899" fill="url(#ig)" strokeWidth={2} />
              <Area type="monotone" dataKey="tt_followers" name="TikTok" stroke="#3b82f6" fill="url(#tt)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Engagement & Reach */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="glass rounded-2xl p-5">
            <h3 className="syne text-sm font-bold text-white mb-4">Engagement Rate %</h3>
            <ResponsiveContainer width="100%" height={160}>
              <BarChart data={DEMO_ANALYTICS}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ background: '#0f1729', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 12, color: '#f1f5f9' }} />
                <Bar dataKey="engagement_rate" name="Engagement %" fill="#3b82f6" radius={[4,4,0,0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="glass rounded-2xl p-5">
            <h3 className="syne text-sm font-bold text-white mb-4">Monthly Reach</h3>
            <ResponsiveContainer width="100%" height={160}>
              <BarChart data={DEMO_ANALYTICS}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={v => fmt(v)} />
                <Tooltip contentStyle={{ background: '#0f1729', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 12, color: '#f1f5f9' }} formatter={(v: any) => fmt(v)} />
                <Bar dataKey="reach" name="Reach" fill="#a78bfa" radius={[4,4,0,0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Platform stats */}
        <div className="grid grid-cols-2 gap-3">
          {[
            { label: 'Instagram Followers', value: fmt(84200), sub: '5.3% engagement', icon: Instagram, color: 'text-pink-400' },
            { label: 'TikTok Followers', value: fmt(129000), sub: '7.2% engagement', icon: TikTokIcon, color: 'text-slate-300' },
            { label: 'Total Reach', value: fmt(178000), sub: 'This month', icon: TrendingUp, color: 'text-blue-400' },
            { label: 'Total Impressions', value: fmt(421000), sub: 'This month', icon: ArrowUpRight, color: 'text-violet-400' },
          ].map(s => (
            <div key={s.label} className="glass glass-hover rounded-2xl p-4">
              <div className={`mb-2 ${s.color}`}><s.icon size={18} /></div>
              <div className="syne text-xl font-bold text-white">{s.value}</div>
              <div className="text-xs text-slate-500 mt-0.5">{s.label}</div>
              <div className="text-xs text-slate-600 mt-1">{s.sub}</div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  function renderEarnings() {
    const paid = DEMO_EARNINGS.filter(e => e.status === 'paid').reduce((a, e) => a + e.amount, 0);
    const pending = DEMO_EARNINGS.filter(e => e.status === 'pending').reduce((a, e) => a + e.amount, 0);
    const processing = DEMO_EARNINGS.filter(e => e.status === 'processing').reduce((a, e) => a + e.amount, 0);
    return (
      <div className="space-y-6 pb-24 lg:pb-6">
        <h2 className="syne text-xl font-bold text-white">Earnings</h2>
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: 'Paid', amount: paid, cls: 'text-emerald-400' },
            { label: 'Processing', amount: processing, cls: 'text-violet-400' },
            { label: 'Pending', amount: pending, cls: 'text-amber-400' },
          ].map(s => (
            <div key={s.label} className="glass rounded-2xl p-4 text-center">
              <div className={`syne text-lg font-bold ${s.cls}`}>{fmtGBP(s.amount)}</div>
              <div className="text-xs text-slate-500 mt-1">{s.label}</div>
            </div>
          ))}
        </div>
        <div className="space-y-3">
          {DEMO_EARNINGS.slice().reverse().map(e => (
            <div key={e.id} className="glass glass-hover rounded-2xl p-4 flex items-center gap-4">
              <div className="w-10 h-10 rounded-xl gradient-blue flex items-center justify-center flex-shrink-0">
                <DollarSign size={14} className="text-white" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-semibold text-white">{e.brand_name}</div>
                <div className="text-xs text-slate-500">{e.platform} · {new Date(e.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</div>
              </div>
              <div className="text-right flex-shrink-0">
                <div className="syne font-bold text-white">{fmtGBP(e.amount)}</div>
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${payBg[e.status]}`}>{e.status}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  function renderMessages() {
    return (
      <div className="pb-24 lg:pb-6 flex flex-col h-full">
        <h2 className="syne text-xl font-bold text-white mb-4">Messages</h2>
        <div className="glass rounded-2xl flex-1 flex flex-col overflow-hidden" style={{ minHeight: 400 }}>
          <div className="p-3 border-b border-white/5 flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-violet-600 flex items-center justify-center text-xs font-bold text-white">C</div>
            <div>
              <div className="text-sm font-semibold text-white">Craig Henderson</div>
              <div className="text-xs text-emerald-400">● Online</div>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-3" style={{ maxHeight: 400 }}>
            {messages.length === 0 && (
              <div className="text-center text-slate-600 text-sm mt-8">Send a message to your manager</div>
            )}
            {messages.map(msg => (
              <div key={msg.id} className={`flex ${msg.sender_id === user.id ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-xs px-4 py-2.5 rounded-2xl text-sm ${msg.sender_id === user.id ? 'gradient-blue text-white' : 'glass text-slate-300'}`}>
                  {msg.body}
                </div>
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>
          <div className="p-3 border-t border-white/5 flex gap-2">
            <input value={msgInput} onChange={e => setMsgInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && sendMessage()}
              placeholder="Message Craig..."
              className="flex-1 bg-white/5 border border-white/10 rounded-xl px-4 py-2 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500/50" />
            <button onClick={sendMessage} disabled={!msgInput.trim()}
              className="gradient-blue p-2.5 rounded-xl disabled:opacity-40">
              <Send size={14} className="text-white" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  function renderProfile() {
    return (
      <div className="space-y-5 pb-24 lg:pb-6">
        <h2 className="syne text-xl font-bold text-white">Profile</h2>
        {/* Profile card */}
        <div className="glass rounded-2xl p-6 text-center relative overflow-hidden">
          <div className="orb orb-blue w-48 h-48 -top-12 left-1/2 -translate-x-1/2 opacity-40" />
          <div className="relative">
            <div className="w-20 h-20 rounded-full bg-gradient-to-br from-blue-500 to-violet-600 flex items-center justify-center text-3xl font-bold text-white syne mx-auto mb-3">
              {user.full_name.charAt(0)}
            </div>
            <h3 className="syne text-xl font-bold text-white">{user.full_name}</h3>
            <p className="text-slate-500 text-sm">@{user.username}</p>
            <div className="mt-3 flex items-center justify-center gap-2">
              <TierBadge tier={score.tier} />
            </div>
          </div>
        </div>

        {/* Platform handles */}
        <div className="glass rounded-2xl p-5">
          <h3 className="syne text-sm font-bold text-white mb-4">Platforms</h3>
          <div className="space-y-3">
            {[
              { icon: Instagram, label: '@mayathompson', sub: `${fmt(84200)} followers`, color: 'text-pink-400' },
              { icon: TikTokIcon, label: '@mayaeditsdaily', sub: `${fmt(129000)} followers`, color: 'text-slate-300' },
            ].map((p, i) => (
              <div key={i} className="flex items-center gap-3">
                <div className={`w-9 h-9 rounded-xl bg-white/5 flex items-center justify-center ${p.color}`}>
                  <p.icon size={16} />
                </div>
                <div>
                  <div className="text-sm text-white">{p.label}</div>
                  <div className="text-xs text-slate-500">{p.sub}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Media Kit */}
        <div className="glass-blue rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="syne text-sm font-bold text-white">Media Kit</h3>
              <p className="text-xs text-slate-500 mt-0.5">Share your stats with brands</p>
            </div>
            <div className="w-9 h-9 rounded-xl bg-blue-500/15 flex items-center justify-center"><FileText size={16} className="text-blue-400" /></div>
          </div>
          <div className="grid grid-cols-2 gap-3 mb-4">
            {[
              { label: 'Total Followers', value: fmt(84200 + 129000) },
              { label: 'Avg Engagement', value: '5.3%' },
              { label: 'Niche', value: 'Beauty/Lifestyle' },
              { label: 'Location', value: 'London, UK' },
            ].map(s => (
              <div key={s.label} className="glass rounded-xl p-3">
                <div className="text-sm font-semibold text-white">{s.value}</div>
                <div className="text-xs text-slate-500">{s.label}</div>
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <button className="flex-1 gradient-blue glow-blue-sm py-2.5 rounded-xl text-sm font-semibold text-white flex items-center justify-center gap-2">
              <FileText size={14} /> Download PDF
            </button>
            <button className="flex-1 glass border border-white/10 py-2.5 rounded-xl text-sm font-semibold text-slate-300 flex items-center justify-center gap-2 hover:bg-white/5">
              <Copy size={14} /> Copy Link
            </button>
          </div>
        </div>

        {/* Account info */}
        <div className="glass rounded-2xl p-5">
          <h3 className="syne text-sm font-bold text-white mb-4">Account</h3>
          <div className="space-y-2">
            {[
              { label: 'Email', value: user.email },
              { label: 'Manager', value: 'Craig Henderson' },
              { label: 'Niche', value: 'Beauty / Lifestyle' },
              { label: 'Location', value: 'London, UK' },
            ].map(s => (
              <div key={s.label} className="flex items-center justify-between py-2.5 border-b border-white/5 last:border-0">
                <span className="text-xs text-slate-500">{s.label}</span>
                <span className="text-sm text-slate-300">{s.value}</span>
              </div>
            ))}
          </div>
          <button onClick={onLogout}
            className="mt-4 w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-rose-500/30 text-rose-400 text-sm font-semibold hover:bg-rose-500/10 transition-colors">
            <LogOut size={14} /> Sign Out
          </button>
        </div>
      </div>
    );
  }

  const TAB_CONTENT: Record<Tab, () => React.ReactNode> = {
    home: renderHome,
    studio: renderStudio,
    training: renderTraining,
    deals: renderDeals,
    tasks: renderTasks,
    analytics: renderAnalytics,
    earnings: renderEarnings,
    messages: renderMessages,
    profile: renderProfile,
  };

  /* ── Layout ──────────────────────────────────────────────────── */
  return (
    <div className="min-h-screen flex" style={{ background: '#060912' }}>
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex flex-col w-60 border-r border-white/5 glass p-4 gap-1 fixed inset-y-0 left-0 z-20">
        <div className="px-3 py-4 mb-2">
          <div className="syne text-xl font-bold text-white">Signal<span className="text-blue-400">.</span></div>
          <div className="text-xs text-slate-600 mt-0.5">Creator Portal</div>
        </div>
        {NAV_TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-all ${tab === t.id ? 'gradient-blue text-white font-semibold glow-blue-sm' : 'text-slate-400 hover:text-white hover:bg-white/5'}`}>
            <t.icon size={16} />
            {t.label}
            {t.id === 'messages' && unreadMsgs > 0 && <span className="ml-auto text-xs bg-blue-500 text-white rounded-full px-1.5 py-0.5">{unreadMsgs}</span>}
          </button>
        ))}
        <div className="flex-1" />
        <button onClick={onLogout} className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors">
          <LogOut size={16} /> Sign Out
        </button>
      </aside>

      {/* Main */}
      <div className="flex-1 lg:ml-60 flex flex-col min-h-screen">
        {/* Top bar */}
        <header className="sticky top-0 z-10 flex items-center justify-between px-4 lg:px-6 py-3 border-b border-white/5" style={{ background: 'rgba(6,9,18,0.9)', backdropFilter: 'blur(12px)' }}>
          <div className="lg:hidden syne text-lg font-bold text-white">Signal<span className="text-blue-400">.</span></div>
          <div className="lg:hidden flex-1 text-center syne font-semibold text-white capitalize">{tab}</div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <button onClick={() => setShowNotifs(p => !p)}
                className="glass p-2 rounded-xl hover:bg-white/10 transition-colors relative">
                <Bell size={16} className="text-slate-400" />
                {unreadNotifs > 0 && <span className="absolute -top-1 -right-1 w-4 h-4 gradient-blue rounded-full text-[9px] text-white flex items-center justify-center">{unreadNotifs}</span>}
              </button>
              <AnimatePresence>
                {showNotifs && (
                  <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
                    className="absolute right-0 top-full mt-2 w-80 glass rounded-2xl overflow-hidden shadow-2xl z-50">
                    <div className="p-3 border-b border-white/5 flex items-center justify-between">
                      <span className="syne text-sm font-bold text-white">Notifications</span>
                      <button onClick={markAllRead} className="text-xs text-blue-400 hover:text-blue-300">Mark all read</button>
                    </div>
                    <div className="max-h-80 overflow-y-auto">
                      {notifs.map(n => (
                        <div key={n.id} className={`p-3 border-b border-white/5 last:border-0 hover:bg-white/5 cursor-pointer ${!n.is_read ? 'bg-blue-500/5' : ''}`}>
                          <div className="text-sm text-white font-medium">{n.title}</div>
                          <div className="text-xs text-slate-500 mt-0.5">{n.message}</div>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-violet-600 flex items-center justify-center text-xs font-bold text-white syne">
              {user.full_name.charAt(0)}
            </div>
          </div>
        </header>

        {/* Content */}
        <main className="flex-1 px-4 lg:px-6 py-6 overflow-y-auto">
          <AnimatePresence mode="wait">
            <motion.div key={tab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
              {TAB_CONTENT[tab]()}
            </motion.div>
          </AnimatePresence>
        </main>

        {/* Mobile bottom nav */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-20 border-t border-white/5" style={{ background: 'rgba(6,9,18,0.95)', backdropFilter: 'blur(12px)' }}>
          <div className="flex overflow-x-auto no-scrollbar">
            {NAV_TABS.map(t => (
              <button key={t.id} onClick={() => setTab(t.id)}
                className={`flex-shrink-0 flex flex-col items-center gap-0.5 px-3 pt-2 pb-3 min-w-[60px] text-[10px] transition-colors relative ${tab === t.id ? 'text-blue-400' : 'text-slate-600'}`}>
                <t.icon size={18} />
                {t.mobileLabel}
                {t.id === 'messages' && unreadMsgs > 0 && <span className="absolute top-1.5 right-2 w-3 h-3 bg-blue-500 rounded-full text-[7px] text-white flex items-center justify-center">{unreadMsgs}</span>}
              </button>
            ))}
          </div>
        </nav>
      </div>
    </div>
  );
}
