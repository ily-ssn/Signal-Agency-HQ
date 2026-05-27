import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, RadialBarChart, RadialBar,
} from 'recharts';
import { motion, AnimatePresence } from 'motion/react';
import {
  LayoutDashboard, BookOpen, Briefcase, CheckCircle2, BarChart2,
  DollarSign, MessageCircle, User, Bell, LogOut, Sparkles, ChevronRight,
  Upload, Send, Lock, Zap, Trophy, Star, Clock, TrendingUp,
  Instagram, Youtube, Play, FileText, HelpCircle, CheckCircle,
  ArrowUpRight, Plus, X, Camera,
} from 'lucide-react';
import {
  Profile, Deal, Task, AppNotification, Message, InfluencerProfile,
  TrainingModule, Achievement, ContentAnalytics, EarningsRecord, BrandDealScore,
} from '../../types';
import {
  DEMO_DEALS, DEMO_TASKS, DEMO_NOTIFICATIONS, DEMO_TRAINING_MODULES,
  DEMO_ACHIEVEMENTS, DEMO_ANALYTICS, DEMO_EARNINGS, DEMO_BRAND_SCORE,
} from '../../data/demoSeed';
import { supabase } from '../../lib/supabaseClient';
import { cn } from '../../lib/utils';

/* ── TikTok icon ─────────────────────────────────────────────── */
const TikTokIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor">
    <path d="M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-2.88 2.5 2.89 2.89 0 01-2.89-2.89 2.89 2.89 0 012.89-2.89c.28 0 .54.04.79.1V9.01a6.27 6.27 0 00-.79-.05 6.34 6.34 0 00-6.34 6.34 6.34 6.34 0 006.34 6.34 6.34 6.34 0 006.33-6.34V8.89a8.18 8.18 0 004.78 1.52V7.01a4.85 4.85 0 01-1.01-.32z" />
  </svg>
);

/* ── Props & Tab types ───────────────────────────────────────── */
interface Props { user: Profile; onLogout: () => void; }

type Tab = 'home' | 'training' | 'deals' | 'tasks' | 'analytics' | 'earnings' | 'messages' | 'profile';

const NAV_TABS: Array<{ id: Tab; label: string; icon: React.ComponentType<any>; mobileLabel: string }> = [
  { id: 'home',      label: 'Home',      icon: LayoutDashboard, mobileLabel: 'Home' },
  { id: 'training',  label: 'Training',  icon: BookOpen,        mobileLabel: 'Learn' },
  { id: 'deals',     label: 'Deals',     icon: Briefcase,       mobileLabel: 'Deals' },
  { id: 'tasks',     label: 'Tasks',     icon: CheckCircle2,    mobileLabel: 'Tasks' },
  { id: 'analytics', label: 'Analytics', icon: BarChart2,       mobileLabel: 'Stats' },
  { id: 'earnings',  label: 'Earnings',  icon: DollarSign,      mobileLabel: 'Pay' },
  { id: 'messages',  label: 'Messages',  icon: MessageCircle,   mobileLabel: 'Chat' },
  { id: 'profile',   label: 'Profile',   icon: User,            mobileLabel: 'Me' },
];

/* ── Colour helpers ──────────────────────────────────────────── */
const priorityStyle = { high: 'bg-rose-50 text-rose-600 border-rose-200', medium: 'bg-amber-50 text-amber-600 border-amber-200', low: 'bg-slate-50 text-slate-500 border-slate-200' };
const statusStyle: Record<string, string> = {
  todo: 'bg-slate-100 text-slate-600',
  in_progress: 'bg-violet-100 text-violet-700',
  done: 'bg-emerald-100 text-emerald-700',
  assigned: 'bg-blue-100 text-blue-700',
  completed: 'bg-emerald-100 text-emerald-700',
  submitted: 'bg-indigo-100 text-indigo-700',
  draft: 'bg-slate-100 text-slate-600',
};
const payStyle: Record<string, string> = {
  paid: 'bg-emerald-100 text-emerald-700',
  pending: 'bg-amber-100 text-amber-700',
  partial: 'bg-blue-100 text-blue-700',
  processing: 'bg-violet-100 text-violet-700',
};

function readLocal<T>(key: string, fb: T): T {
  try { const r = localStorage.getItem(key); return r ? (JSON.parse(r) as T) : fb; } catch { return fb; }
}

const fmt = (n: number) => n >= 1000 ? `${(n / 1000).toFixed(1)}K` : String(n);
const fmtGBP = (n: number) => `£${n.toLocaleString('en-GB')}`;

/* ═══════════════════════════════════════════════════════════════
   MAIN COMPONENT
═══════════════════════════════════════════════════════════════ */
export default function InfluencerDashboard({ user, onLogout }: Props) {
  const LK = {
    profile:  `signal_inf_profile_${user.username}`,
    deals:    `signal_inf_deals_${user.username}`,
    tasks:    `signal_inf_tasks_${user.username}`,
    notifs:   `signal_inf_notifs_${user.username}`,
    messages: `signal_inf_messages_${user.username}`,
    uploads:  `signal_inf_uploads_${user.username}`,
    training: `signal_inf_training_${user.username}`,
  };

  const baseProfile: InfluencerProfile = {
    id: 'demo-inf-1', profile_id: user.id,
    niche: 'Beauty / Lifestyle', location: 'London, UK',
    bio: 'Lifestyle creator focused on beauty routines, GRWM content, soft luxury visuals, and daily short-form content.',
    status: 'active', manager_name: 'Craig Henderson',
    instagram_handle: '@mayathompson', instagram_followers: 84200,
    tiktok_handle: '@mayaeditsdaily', tiktok_followers: 129000,
    youtube_handle: null, youtube_followers: null,
  };

  /* ── State ─────────────────────────────────────────────────── */
  const [tab, setTab] = useState<Tab>('home');
  const [infProfile, setInfProfile] = useState<InfluencerProfile>(baseProfile);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [notifs, setNotifs] = useState<AppNotification[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [uploads, setUploads] = useState<string[]>([]);
  const [training, setTraining] = useState<TrainingModule[]>(DEMO_TRAINING_MODULES);
  const [achievements] = useState<Achievement[]>(DEMO_ACHIEVEMENTS);
  const [analytics] = useState<ContentAnalytics[]>(DEMO_ANALYTICS);
  const [earnings] = useState<EarningsRecord[]>(DEMO_EARNINGS);
  const [score] = useState<BrandDealScore>(DEMO_BRAND_SCORE);

  const [msgBody, setMsgBody] = useState('');
  const [fullName, setFullName] = useState(user.full_name);
  const [bio, setBio] = useState(baseProfile.bio || '');
  const [location, setLocation] = useState(baseProfile.location || '');
  const [niche, setNiche] = useState(baseProfile.niche || '');
  const [igHandle, setIgHandle] = useState(baseProfile.instagram_handle || '');
  const [ttHandle, setTtHandle] = useState(baseProfile.tiktok_handle || '');
  const [igFollowers, setIgFollowers] = useState(String(baseProfile.instagram_followers || 0));
  const [ttFollowers, setTtFollowers] = useState(String(baseProfile.tiktok_followers || 0));

  const [aiLoading, setAiLoading] = useState(false);
  const [aiTip, setAiTip] = useState('');
  const [showAiTip, setShowAiTip] = useState(false);
  const [activeModule, setActiveModule] = useState<TrainingModule | null>(null);
  const [uploadFeedback, setUploadFeedback] = useState('');

  const chatBottomRef = useRef<HTMLDivElement>(null);
  const unread = useMemo(() => notifs.filter((n) => !n.is_read).length, [notifs]);
  const unreadMsg = useMemo(() => messages.filter((m) => m.sender_id !== user.id && !m.is_read).length, [messages, user.id]);

  /* ── Bootstrap data ────────────────────────────────────────── */
  useEffect(() => {
    const seedDeals: Deal[] = DEMO_DEALS.map((d, i) => ({
      id: `deal-${i + 1}`, influencer_id: baseProfile.id,
      brand_name: d.brand_name, platform: d.platform, deliverables: d.deliverables,
      deadline: d.deadline, amount: d.amount, payment_status: d.payment_status as any,
      campaign_status: d.campaign_status as any, notes: d.notes, proof_required: d.proof_required,
    }));
    const seedTasks: Task[] = DEMO_TASKS.map((t, i) => ({
      id: `task-${i + 1}`, assigned_to: user.id, assigned_by: 'admin-craig',
      related_deal_id: 'deal-1', title: t.title, description: t.description,
      due_date: t.due_date, priority: t.priority as any, status: t.status as any,
      requires_proof: t.requires_proof, completed_at: null,
      is_ai_generated: (t as any).is_ai_generated,
    }));
    const seedNotifs: AppNotification[] = DEMO_NOTIFICATIONS.map((n, i) => ({
      id: `notif-${i + 1}`, user_id: user.id, title: n.title, message: n.message,
      type: n.type as any, is_read: false, related_entity_type: null,
      related_entity_id: null, created_at: new Date().toISOString(),
    }));
    const seedMessages: Message[] = [
      { id: 'msg-1', sender_id: 'admin-craig', recipient_id: user.id, body: 'Hey Maya! Please upload the first Luma Skin draft when ready. The brand is excited 🔥', is_read: false, created_at: new Date(Date.now() - 3600000).toISOString() },
      { id: 'msg-2', sender_id: 'admin-craig', recipient_id: user.id, body: 'Also, the Veloura brief has been updated — give it a quick read before you start filming.', is_read: true, created_at: new Date(Date.now() - 7200000).toISOString() },
    ];

    setDeals(readLocal(LK.deals, seedDeals));
    setTasks(readLocal(LK.tasks, seedTasks));
    setNotifs(readLocal(LK.notifs, seedNotifs));
    setMessages(readLocal(LK.messages, seedMessages));
    setUploads(readLocal(LK.uploads, []));
    setInfProfile(readLocal(LK.profile, { ...baseProfile, profile_id: user.id }));

    (async () => {
      try {
        const { data: inf } = await supabase.from('influencers').select('*').eq('profile_id', user.id).maybeSingle();
        if (inf) { setInfProfile(inf as InfluencerProfile); setBio(inf.bio || ''); setLocation(inf.location || ''); setNiche(inf.niche || ''); }
      } catch { /* stay on local */ }
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.id]);

  useEffect(() => { localStorage.setItem(LK.deals, JSON.stringify(deals)); }, [LK.deals, deals]);
  useEffect(() => { localStorage.setItem(LK.tasks, JSON.stringify(tasks)); }, [LK.tasks, tasks]);
  useEffect(() => { localStorage.setItem(LK.notifs, JSON.stringify(notifs)); }, [LK.notifs, notifs]);
  useEffect(() => { localStorage.setItem(LK.messages, JSON.stringify(messages)); }, [LK.messages, messages]);
  useEffect(() => { localStorage.setItem(LK.uploads, JSON.stringify(uploads)); }, [LK.uploads, uploads]);
  useEffect(() => { localStorage.setItem(LK.profile, JSON.stringify(infProfile)); }, [LK.profile, infProfile]);

  useEffect(() => {
    if (tab === 'messages') {
      setTimeout(() => chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
    }
  }, [tab, messages]);

  /* ── Actions ───────────────────────────────────────────────── */
  const pushNotif = useCallback((title: string, message: string, type: 'info' | 'success' | 'warning' = 'info') => {
    setNotifs((prev) => [{ id: `notif-${Date.now()}`, user_id: user.id, title, message, type, is_read: false, related_entity_type: null, related_entity_id: null, created_at: new Date().toISOString() }, ...prev]);
  }, [user.id]);

  const toggleTask = useCallback((id: string) => {
    setTasks((prev) => prev.map((t) =>
      t.id !== id ? t : { ...t, status: t.status === 'done' ? 'todo' : 'done', completed_at: t.status === 'done' ? null : new Date().toISOString() }
    ));
  }, []);

  const sendMessage = useCallback(async () => {
    if (!msgBody.trim()) return;
    const m: Message = { id: `msg-${Date.now()}`, sender_id: user.id, recipient_id: 'admin-craig', body: msgBody, is_read: false, created_at: new Date().toISOString() };
    setMessages((prev) => [...prev, m]);
    setMsgBody('');
    pushNotif('Message sent', 'Your message was sent to your manager.', 'info');
    setTimeout(() => chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
  }, [msgBody, user.id, pushNotif]);

  const uploadProof = useCallback(() => {
    const name = `proof-${Date.now()}.mp4`;
    setUploads((prev) => [name, ...prev]);
    setUploadFeedback('✅ Proof submitted! Your manager will review it shortly.');
    setTimeout(() => setUploadFeedback(''), 4000);
    pushNotif('Proof uploaded', `${name} was submitted for review.`, 'success');
  }, [pushNotif]);

  const completeModule = useCallback((moduleId: string) => {
    setTraining((prev) => prev.map((m) =>
      m.id === moduleId ? { ...m, is_completed: true, completed_at: new Date().toISOString() } : m
    ));
    pushNotif('Module completed! 🎓', 'Great work — you earned points towards your brand deal score.', 'success');
    setActiveModule(null);
  }, [pushNotif]);

  const markAllRead = useCallback(() => {
    setNotifs((prev) => prev.map((n) => ({ ...n, is_read: true })));
  }, []);

  const generateAiTip = useCallback(async () => {
    setAiLoading(true);
    setShowAiTip(true);
    const tips = [
      `Hey ${fullName.split(' ')[0]}! 🎯 Based on your recent activity, try posting your next TikTok between 6–8 PM on weekdays — that's when your audience is most active. Aim for a hook in the first 2 seconds that shows the end result first.`,
      `📊 Your engagement rate is sitting at 5.3% which is great! To push it higher, try ending your next Reel with a question — "Which would you choose?" gets 3x more comments than CTAs.`,
      `💡 Brand deal tip: With your current following, you can charge £15–25 per 1K followers for a reel. That puts you in the £1,200–2,000 range per post. Don't undersell!`,
      `🔥 Consistency is your superpower right now. Posting 5× per week on TikTok vs 3× can double your reach in 30 days. Your manager will notice the growth stats too!`,
      `⭐ You're ${100 - score.total} points from Established Creator tier — that unlocks £3,000+ brand deal access. Focus on completing your training modules this week.`,
    ];
    await new Promise((r) => setTimeout(r, 1500));
    setAiTip(tips[Math.floor(Math.random() * tips.length)]);
    setAiLoading(false);
  }, [fullName, score.total]);

  const saveProfile = useCallback(() => {
    const next: InfluencerProfile = {
      ...infProfile, niche, location, bio,
      instagram_handle: igHandle, tiktok_handle: ttHandle,
      instagram_followers: parseInt(igFollowers) || 0,
      tiktok_followers: parseInt(ttFollowers) || 0,
    };
    setInfProfile(next);
    pushNotif('Profile saved', 'Your profile has been updated successfully.', 'success');
  }, [infProfile, niche, location, bio, igHandle, ttHandle, igFollowers, ttFollowers, pushNotif]);

  /* ── Derived stats ─────────────────────────────────────────── */
  const completedTraining = training.filter((m) => m.is_completed).length;
  const totalEarned = earnings.filter((e) => e.status === 'paid').reduce((s, e) => s + e.amount, 0);
  const pendingEarnings = earnings.filter((e) => e.status !== 'paid').reduce((s, e) => s + e.amount, 0);
  const openTasks = tasks.filter((t) => t.status !== 'done').length;
  const totalFollowers = (infProfile.instagram_followers || 0) + (infProfile.tiktok_followers || 0);

  const tierColors: Record<string, string> = {
    starter: 'from-slate-400 to-slate-600',
    rising: 'from-violet-500 to-indigo-600',
    established: 'from-amber-400 to-orange-500',
    elite: 'from-pink-500 to-rose-600',
  };
  const tierBg: Record<string, string> = {
    starter: 'bg-slate-100 text-slate-700',
    rising: 'bg-violet-100 text-violet-700',
    established: 'bg-amber-100 text-amber-700',
    elite: 'bg-pink-100 text-pink-700',
  };

  /* ═══════════════════════════════════════════════════════════
     RENDER
  ═══════════════════════════════════════════════════════════ */
  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* ── Desktop Sidebar ─────────────────────────────────────── */}
      <aside className="hidden md:flex md:flex-col w-64 shrink-0 bg-[#0A0F1E] border-r border-white/5 fixed h-full z-30">
        <div className="p-5 border-b border-white/5">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center font-black text-white shadow-lg shadow-violet-500/30">
              S
            </div>
            <div>
              <div className="text-white font-bold text-sm">Signal Agency</div>
              <div className="text-white/35 text-[10px] tracking-widest uppercase">Creator Portal</div>
            </div>
          </div>
        </div>

        <div className="p-4 border-b border-white/5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-violet-400 to-pink-400 flex items-center justify-center font-bold text-white text-sm shadow-lg">
              {fullName.charAt(0)}
            </div>
            <div className="min-w-0">
              <div className="text-white text-sm font-semibold truncate">{fullName}</div>
              <div className={cn('text-[11px] font-semibold px-2 py-0.5 rounded-full inline-block mt-0.5', tierBg[score.tier])}>
                {score.tier.charAt(0).toUpperCase() + score.tier.slice(1)} Creator
              </div>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-0.5 overflow-y-auto">
          {NAV_TABS.map((t) => {
            const Icon = t.icon;
            const badge = t.id === 'messages' ? unreadMsg : t.id === 'home' && unread > 0 ? unread : 0;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={cn(
                  'w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150',
                  tab === t.id
                    ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-lg shadow-violet-500/20'
                    : 'text-white/50 hover:text-white hover:bg-white/8'
                )}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="flex-1 text-left">{t.label}</span>
                {badge > 0 && (
                  <span className="rounded-full bg-rose-500 text-white text-[10px] font-bold min-w-[18px] h-[18px] flex items-center justify-center px-1">
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/5">
          <button
            onClick={onLogout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-white/40 hover:text-white/70 hover:bg-white/5 text-sm transition"
          >
            <LogOut className="w-4 h-4" />
            Sign out
          </button>
        </div>
      </aside>

      {/* ── Main Content ─────────────────────────────────────────── */}
      <div className="flex-1 md:ml-64 flex flex-col min-h-screen">
        {/* Mobile top bar */}
        <header className="md:hidden sticky top-0 z-20 bg-white border-b border-slate-100 px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center font-black text-white text-xs">S</div>
            <span className="font-bold text-slate-900 text-sm">Signal</span>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setTab('home')} className="relative p-2 rounded-xl hover:bg-slate-100 transition">
              <Bell className="w-5 h-5 text-slate-600" />
              {unread > 0 && <span className="absolute top-1 right-1 w-2 h-2 bg-rose-500 rounded-full" />}
            </button>
            <button onClick={onLogout} className="p-2 rounded-xl hover:bg-slate-100 transition">
              <LogOut className="w-5 h-5 text-slate-600" />
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6 pb-24 md:pb-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={tab}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.18 }}
            >
              {/* ══════════════════════ HOME ══════════════════════ */}
              {tab === 'home' && (
                <div className="space-y-5">
                  {/* Hero welcome banner */}
                  <div className="relative rounded-3xl bg-gradient-to-br from-violet-600 via-indigo-600 to-purple-700 p-6 overflow-hidden text-white shadow-xl shadow-violet-200">
                    <div className="absolute inset-0 overflow-hidden">
                      <div className="absolute -top-10 -right-10 w-40 h-40 bg-white/10 rounded-full blur-2xl" />
                      <div className="absolute bottom-0 left-1/3 w-32 h-32 bg-pink-400/20 rounded-full blur-2xl" />
                    </div>
                    <div className="relative z-10">
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <p className="text-violet-200 text-sm font-medium mb-1">Welcome back</p>
                          <h1 className="text-2xl md:text-3xl font-black tracking-tight">
                            {fullName.split(' ')[0]} ✨
                          </h1>
                          <p className="mt-2 text-violet-200 text-sm">
                            {infProfile.niche} · {infProfile.location}
                          </p>
                        </div>
                        <div className="shrink-0">
                          <div className="w-14 h-14 rounded-2xl bg-white/20 backdrop-blur flex items-center justify-center font-black text-2xl shadow-lg">
                            {fullName.charAt(0)}
                          </div>
                        </div>
                      </div>
                      <div className="mt-4 flex flex-wrap gap-3">
                        <div className="flex items-center gap-2 bg-white/15 rounded-xl px-3 py-1.5 text-sm">
                          <Instagram className="w-3.5 h-3.5" />
                          {fmt(infProfile.instagram_followers || 0)}
                        </div>
                        <div className="flex items-center gap-2 bg-white/15 rounded-xl px-3 py-1.5 text-sm">
                          <TikTokIcon className="w-3.5 h-3.5" />
                          {fmt(infProfile.tiktok_followers || 0)}
                        </div>
                        <div className={cn('rounded-xl px-3 py-1.5 text-sm font-semibold bg-white/20 capitalize')}>
                          {score.tier} Tier
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Brand Deal Score card */}
                  <div className="rounded-3xl bg-white border border-slate-100 shadow-sm p-5">
                    <div className="flex items-center justify-between mb-4">
                      <div>
                        <h2 className="font-bold text-base">Brand Deal Score</h2>
                        <p className="text-slate-500 text-xs mt-0.5">Your eligibility for brand collaborations</p>
                      </div>
                      <div className={cn('rounded-2xl px-3 py-1.5 text-xs font-bold capitalize', tierBg[score.tier])}>
                        {score.tier} creator
                      </div>
                    </div>

                    <div className="flex items-center gap-4 mb-4">
                      <div className="relative w-20 h-20 shrink-0">
                        <svg viewBox="0 0 80 80" className="w-20 h-20 -rotate-90">
                          <circle cx="40" cy="40" r="34" fill="none" stroke="#f1f5f9" strokeWidth="8" />
                          <circle cx="40" cy="40" r="34" fill="none" stroke="url(#scoreGrad)" strokeWidth="8"
                            strokeLinecap="round"
                            strokeDasharray={`${2 * Math.PI * 34}`}
                            strokeDashoffset={`${2 * Math.PI * 34 * (1 - score.total / 100)}`}
                          />
                          <defs>
                            <linearGradient id="scoreGrad" x1="0" y1="0" x2="1" y2="0">
                              <stop offset="0%" stopColor="#8B5CF6" />
                              <stop offset="100%" stopColor="#6366F1" />
                            </linearGradient>
                          </defs>
                        </svg>
                        <div className="absolute inset-0 flex items-center justify-center flex-col">
                          <span className="text-xl font-black text-slate-900">{score.total}</span>
                        </div>
                      </div>
                      <div className="flex-1 space-y-2.5">
                        {[
                          { label: 'Followers', val: score.follower_score },
                          { label: 'Engagement', val: score.engagement_score },
                          { label: 'Tasks', val: score.task_completion_score },
                          { label: 'Training', val: score.training_score },
                          { label: 'Consistency', val: score.consistency_score },
                        ].map((s) => (
                          <div key={s.label} className="flex items-center gap-2">
                            <span className="text-xs text-slate-500 w-20 shrink-0">{s.label}</span>
                            <div className="flex-1 bg-slate-100 rounded-full h-1.5">
                              <div className="h-1.5 rounded-full bg-gradient-to-r from-violet-500 to-indigo-500 transition-all duration-500" style={{ width: `${s.val}%` }} />
                            </div>
                            <span className="text-xs font-semibold text-slate-700 w-7 text-right">{s.val}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-2xl bg-gradient-to-r from-violet-50 to-indigo-50 border border-violet-100 p-3 flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-violet-100 flex items-center justify-center">
                        <TrendingUp className="w-4 h-4 text-violet-600" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-violet-800">Next: {score.next_milestone}</p>
                        <p className="text-xs text-violet-600 mt-0.5">Score {score.next_milestone_threshold - score.total} more points to unlock premium brand deals</p>
                      </div>
                    </div>
                  </div>

                  {/* Quick stats */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    {[
                      { label: 'Total Followers', value: fmt(totalFollowers), icon: Star, color: 'text-amber-500', bg: 'bg-amber-50' },
                      { label: 'Open Tasks', value: String(openTasks), icon: CheckCircle2, color: 'text-violet-500', bg: 'bg-violet-50' },
                      { label: 'Active Deals', value: String(deals.filter((d) => d.campaign_status !== 'completed').length), icon: Briefcase, color: 'text-indigo-500', bg: 'bg-indigo-50' },
                      { label: 'Training Done', value: `${completedTraining}/${training.length}`, icon: BookOpen, color: 'text-emerald-500', bg: 'bg-emerald-50' },
                    ].map((s, i) => (
                      <motion.div
                        key={s.label}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.06 }}
                        className="rounded-2xl bg-white border border-slate-100 shadow-sm p-4"
                      >
                        <div className={cn('w-8 h-8 rounded-xl flex items-center justify-center mb-3', s.bg)}>
                          <s.icon className={cn('w-4 h-4', s.color)} />
                        </div>
                        <div className="text-2xl font-black text-slate-900">{s.value}</div>
                        <div className="text-xs text-slate-500 mt-0.5">{s.label}</div>
                      </motion.div>
                    ))}
                  </div>

                  {/* AI Coach */}
                  <div className="rounded-3xl bg-gradient-to-br from-slate-900 to-slate-800 p-5 text-white">
                    <div className="flex items-center gap-3 mb-4">
                      <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-500 to-pink-500 flex items-center justify-center shadow-lg">
                        <Sparkles className="w-4 h-4 text-white" />
                      </div>
                      <div>
                        <h3 className="font-bold text-sm">AI Content Coach</h3>
                        <p className="text-white/50 text-xs">Personalised tip just for you</p>
                      </div>
                    </div>

                    <AnimatePresence mode="wait">
                      {showAiTip && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          className="mb-4 rounded-2xl bg-white/10 border border-white/10 p-4"
                        >
                          {aiLoading ? (
                            <div className="flex items-center gap-3">
                              <div className="flex gap-1">
                                {[0, 1, 2].map((i) => (
                                  <div key={i} className="w-2 h-2 rounded-full bg-violet-400 animate-bounce" style={{ animationDelay: `${i * 0.15}s` }} />
                                ))}
                              </div>
                              <span className="text-white/60 text-sm">Analysing your profile...</span>
                            </div>
                          ) : (
                            <p className="text-sm text-white/90 leading-relaxed">{aiTip}</p>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>

                    <button
                      onClick={generateAiTip}
                      disabled={aiLoading}
                      className="flex items-center gap-2 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white text-sm font-semibold px-4 py-2.5 rounded-xl transition disabled:opacity-60"
                    >
                      <Sparkles className="w-4 h-4" />
                      {showAiTip && !aiLoading ? 'Get Another Tip' : 'Get My AI Tip'}
                    </button>
                  </div>

                  {/* Today's priority tasks */}
                  <div className="rounded-3xl bg-white border border-slate-100 shadow-sm p-5">
                    <div className="flex items-center justify-between mb-4">
                      <h2 className="font-bold text-base">Today's Priority Tasks</h2>
                      <button onClick={() => setTab('tasks')} className="text-xs font-semibold text-violet-600 hover:text-violet-700 flex items-center gap-1">
                        View all <ChevronRight className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="space-y-2">
                      {tasks.filter((t) => t.priority === 'high' && t.status !== 'done').slice(0, 3).map((t) => (
                        <div key={t.id} className="flex items-center gap-3 p-3 rounded-2xl bg-slate-50 hover:bg-slate-100 transition">
                          <button
                            onClick={() => toggleTask(t.id)}
                            className="w-6 h-6 rounded-full border-2 border-slate-300 hover:border-violet-500 flex items-center justify-center flex-shrink-0 transition"
                          >
                            {t.status === 'done' && <CheckCircle className="w-4 h-4 text-emerald-500" />}
                          </button>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-slate-900 truncate">{t.title}</p>
                            {t.due_date && (
                              <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {new Date(t.due_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                              </p>
                            )}
                          </div>
                          {t.is_ai_generated && (
                            <div className="shrink-0 flex items-center gap-1 bg-violet-50 text-violet-600 text-[10px] font-bold px-2 py-1 rounded-lg">
                              <Sparkles className="w-2.5 h-2.5" />AI
                            </div>
                          )}
                          <span className={cn('shrink-0 text-[10px] font-bold px-2 py-1 rounded-lg border capitalize', priorityStyle[t.priority])}>
                            {t.priority}
                          </span>
                        </div>
                      ))}
                      {tasks.filter((t) => t.priority === 'high' && t.status !== 'done').length === 0 && (
                        <div className="text-center py-6 text-slate-400 text-sm">
                          <CheckCircle className="w-8 h-8 mx-auto mb-2 text-emerald-400" />
                          All high-priority tasks done! 🎉
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Achievements preview */}
                  <div className="rounded-3xl bg-white border border-slate-100 shadow-sm p-5">
                    <div className="flex items-center justify-between mb-4">
                      <h2 className="font-bold text-base">Achievements</h2>
                      <span className="text-xs text-slate-500">{achievements.filter((a) => a.is_earned).length}/{achievements.length} earned</span>
                    </div>
                    <div className="grid grid-cols-3 md:grid-cols-6 gap-3">
                      {achievements.map((a) => (
                        <div key={a.id} className={cn('rounded-2xl p-3 text-center transition', a.is_earned ? 'bg-gradient-to-br from-amber-50 to-orange-50 border border-amber-200' : 'bg-slate-50 border border-slate-100')}>
                          <div className={cn('text-2xl mb-1', !a.is_earned && 'opacity-40 grayscale')}>{a.emoji}</div>
                          <div className={cn('text-[10px] font-semibold leading-tight', a.is_earned ? 'text-amber-800' : 'text-slate-400')}>
                            {a.title}
                          </div>
                          {!a.is_earned && a.progress !== undefined && (
                            <div className="mt-1.5 bg-slate-200 rounded-full h-1">
                              <div className="bg-violet-400 h-1 rounded-full transition-all" style={{ width: `${Math.min(100, (a.progress / a.target) * 100)}%` }} />
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* ══════════════════════ TRAINING ══════════════════════ */}
              {tab === 'training' && (
                <div className="space-y-5">
                  <div>
                    <h1 className="text-xl font-black text-slate-900">Training Hub</h1>
                    <p className="text-slate-500 text-sm mt-1">Complete modules to boost your brand deal score</p>
                  </div>

                  {/* Progress bar */}
                  <div className="rounded-3xl bg-gradient-to-br from-violet-600 to-indigo-600 p-5 text-white">
                    <div className="flex items-center justify-between mb-3">
                      <div>
                        <p className="text-violet-200 text-xs font-medium">Your progress</p>
                        <p className="text-2xl font-black">{completedTraining}/{training.length} modules</p>
                      </div>
                      <div className="text-4xl font-black opacity-20">🎓</div>
                    </div>
                    <div className="bg-white/20 rounded-full h-2">
                      <div className="bg-white rounded-full h-2 transition-all duration-500" style={{ width: `${(completedTraining / training.length) * 100}%` }} />
                    </div>
                    <p className="text-violet-200 text-xs mt-2">
                      {training.filter((m) => !m.is_completed).reduce((s, m) => s + m.points, 0)} points remaining · Complete all to unlock Elite tier
                    </p>
                  </div>

                  {/* Module cards */}
                  <div className="grid gap-3 md:grid-cols-2">
                    {training.map((mod, i) => {
                      const typeIcon = { video: Play, article: FileText, quiz: HelpCircle, challenge: Zap }[mod.content_type];
                      const TypeIcon = typeIcon;
                      const catColor: Record<string, string> = {
                        content_creation: 'bg-pink-100 text-pink-700',
                        brand_deals: 'bg-indigo-100 text-indigo-700',
                        analytics: 'bg-blue-100 text-blue-700',
                        mindset: 'bg-emerald-100 text-emerald-700',
                        platform_growth: 'bg-violet-100 text-violet-700',
                        mental_health: 'bg-rose-100 text-rose-700',
                        finance_legal: 'bg-amber-100 text-amber-700',
                      };
                      return (
                        <motion.div
                          key={mod.id}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: i * 0.05 }}
                          className={cn(
                            'rounded-3xl bg-white border shadow-sm p-5 cursor-pointer hover:shadow-md transition-all duration-200',
                            mod.is_completed ? 'border-emerald-200' : 'border-slate-100',
                            activeModule?.id === mod.id && 'ring-2 ring-violet-500'
                          )}
                          onClick={() => setActiveModule(activeModule?.id === mod.id ? null : mod)}
                        >
                          <div className="flex items-start gap-4">
                            <div className={cn('w-12 h-12 rounded-2xl flex items-center justify-center text-2xl shrink-0', mod.is_completed ? 'bg-emerald-50' : 'bg-slate-50')}>
                              {mod.emoji}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 mb-1">
                                <h3 className="font-bold text-sm text-slate-900 truncate">{mod.title}</h3>
                                {mod.is_completed && <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0" />}
                              </div>
                              <p className="text-xs text-slate-500 leading-relaxed mb-3">{mod.description}</p>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className={cn('text-[10px] font-bold px-2 py-0.5 rounded-lg uppercase tracking-wide', catColor[mod.category])}>
                                  {mod.category.replace('_', ' ')}
                                </span>
                                <span className="flex items-center gap-1 text-[10px] text-slate-500">
                                  <TypeIcon className="w-3 h-3" />
                                  {mod.content_type}
                                </span>
                                <span className="flex items-center gap-1 text-[10px] text-slate-500">
                                  <Clock className="w-3 h-3" />
                                  {mod.duration_minutes}m
                                </span>
                                <span className="text-[10px] font-bold text-violet-600 bg-violet-50 px-2 py-0.5 rounded-lg">
                                  +{mod.points}pts
                                </span>
                              </div>
                            </div>
                          </div>

                          <AnimatePresence>
                            {activeModule?.id === mod.id && (
                              <motion.div
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: 'auto' }}
                                exit={{ opacity: 0, height: 0 }}
                                className="mt-4 pt-4 border-t border-slate-100"
                              >
                                {mod.content_url && (
                                  <div className="mb-4 rounded-2xl overflow-hidden" style={{ position: 'relative', paddingBottom: '56.25%', height: 0 }}>
                                    <iframe
                                      src={mod.content_url}
                                      title={mod.title}
                                      allowFullScreen
                                      style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', border: 'none' }}
                                    />
                                  </div>
                                )}
                                {mod.tips && mod.tips.length > 0 && (
                                  <div className="space-y-2 mb-4">
                                    <p className="text-xs font-bold text-slate-700 uppercase tracking-wide">Key Takeaways</p>
                                    {mod.tips.map((tip, ti) => (
                                      <div key={ti} className="flex items-start gap-2 text-sm text-slate-600">
                                        <div className="w-1.5 h-1.5 rounded-full bg-violet-500 mt-1.5 shrink-0" />
                                        {tip}
                                      </div>
                                    ))}
                                  </div>
                                )}
                                {!mod.is_completed ? (
                                  <button
                                    onClick={(e) => { e.stopPropagation(); completeModule(mod.id); }}
                                    className="w-full bg-gradient-to-r from-violet-600 to-indigo-600 text-white font-bold text-sm py-3 rounded-2xl hover:from-violet-700 hover:to-indigo-700 transition flex items-center justify-center gap-2"
                                  >
                                    <CheckCircle className="w-4 h-4" />
                                    Mark as Complete (+{mod.points} pts)
                                  </button>
                                ) : (
                                  <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-200 rounded-2xl px-4 py-3">
                                    <CheckCircle className="w-4 h-4 text-emerald-600" />
                                    <span className="text-sm font-semibold text-emerald-700">Completed {mod.completed_at ? new Date(mod.completed_at).toLocaleDateString('en-GB') : ''}</span>
                                  </div>
                                )}
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </motion.div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* ══════════════════════ DEALS ══════════════════════ */}
              {tab === 'deals' && (
                <div className="space-y-5">
                  <div>
                    <h1 className="text-xl font-black text-slate-900">My Brand Deals</h1>
                    <p className="text-slate-500 text-sm mt-1">Your active and completed brand collaborations</p>
                  </div>

                  {uploadFeedback && (
                    <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-emerald-700 text-sm font-medium">
                      {uploadFeedback}
                    </motion.div>
                  )}

                  <div className="space-y-4">
                    {deals.length === 0 ? (
                      <div className="rounded-3xl bg-white border border-slate-100 p-12 text-center">
                        <Briefcase className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                        <p className="text-slate-500">No deals assigned yet.</p>
                        <p className="text-xs text-slate-400 mt-1">Your manager will assign brand deals here.</p>
                      </div>
                    ) : (
                      deals.map((deal, i) => (
                        <motion.div
                          key={deal.id}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: i * 0.06 }}
                          className="rounded-3xl bg-white border border-slate-100 shadow-sm p-5"
                        >
                          <div className="flex items-start justify-between gap-4 mb-4">
                            <div>
                              <div className="flex items-center gap-2 mb-1">
                                <h3 className="font-black text-slate-900 text-lg">{deal.brand_name}</h3>
                                <span className={cn('text-xs font-bold px-2.5 py-1 rounded-xl capitalize', statusStyle[deal.campaign_status])}>
                                  {deal.campaign_status.replace('_', ' ')}
                                </span>
                              </div>
                              <p className="text-sm text-slate-500">{deal.platform}</p>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="text-xl font-black text-slate-900">{fmtGBP(deal.amount)}</div>
                              <span className={cn('text-xs font-bold px-2 py-0.5 rounded-lg', payStyle[deal.payment_status])}>
                                {deal.payment_status}
                              </span>
                            </div>
                          </div>

                          <div className="space-y-2 mb-4">
                            <div className="flex gap-2">
                              <span className="text-xs font-bold text-slate-500 uppercase tracking-wide w-20 shrink-0">Deliverables</span>
                              <span className="text-xs text-slate-700">{deal.deliverables}</span>
                            </div>
                            {deal.deadline && (
                              <div className="flex gap-2">
                                <span className="text-xs font-bold text-slate-500 uppercase tracking-wide w-20 shrink-0">Deadline</span>
                                <span className="text-xs text-slate-700 flex items-center gap-1">
                                  <Clock className="w-3 h-3 text-amber-500" />
                                  {new Date(deal.deadline).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}
                                </span>
                              </div>
                            )}
                            {deal.notes && (
                              <div className="flex gap-2">
                                <span className="text-xs font-bold text-slate-500 uppercase tracking-wide w-20 shrink-0">Notes</span>
                                <span className="text-xs text-slate-600 italic">{deal.notes}</span>
                              </div>
                            )}
                          </div>

                          {deal.proof_required && deal.campaign_status !== 'completed' && (
                            <button
                              onClick={uploadProof}
                              className="flex items-center gap-2 bg-violet-600 hover:bg-violet-700 text-white text-sm font-bold px-4 py-2.5 rounded-2xl transition"
                            >
                              <Upload className="w-4 h-4" />
                              Submit Proof of Post
                            </button>
                          )}
                          {deal.campaign_status === 'completed' && (
                            <div className="flex items-center gap-2 text-emerald-600 text-sm font-semibold">
                              <CheckCircle className="w-4 h-4" />
                              Campaign completed
                            </div>
                          )}
                        </motion.div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* ══════════════════════ TASKS ══════════════════════ */}
              {tab === 'tasks' && (
                <div className="space-y-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h1 className="text-xl font-black text-slate-900">My Tasks</h1>
                      <p className="text-slate-500 text-sm mt-1">{openTasks} open · {tasks.filter((t) => t.status === 'done').length} done</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-2xl bg-violet-50 border border-violet-100 p-4">
                      <div className="text-2xl font-black text-violet-700">{openTasks}</div>
                      <div className="text-xs text-violet-600 font-medium">Open Tasks</div>
                    </div>
                    <div className="rounded-2xl bg-emerald-50 border border-emerald-100 p-4">
                      <div className="text-2xl font-black text-emerald-700">{tasks.filter((t) => t.status === 'done').length}</div>
                      <div className="text-xs text-emerald-600 font-medium">Completed</div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {['high', 'medium', 'low'].map((prio) => {
                      const pTasks = tasks.filter((t) => t.priority === prio);
                      if (pTasks.length === 0) return null;
                      return (
                        <div key={prio}>
                          <div className="flex items-center gap-2 mb-2 px-1">
                            <span className={cn('text-xs font-bold px-2 py-0.5 rounded-lg border capitalize', priorityStyle[prio as any])}>
                              {prio} priority
                            </span>
                            <span className="text-xs text-slate-400">{pTasks.filter((t) => t.status !== 'done').length} remaining</span>
                          </div>
                          <div className="space-y-2">
                            {pTasks.map((task) => (
                              <motion.div
                                key={task.id}
                                layout
                                className={cn(
                                  'rounded-2xl border bg-white p-4 transition-all duration-200',
                                  task.status === 'done' ? 'opacity-60 border-slate-100' : 'border-slate-100 shadow-sm hover:shadow-md'
                                )}
                              >
                                <div className="flex items-start gap-3">
                                  <button
                                    onClick={() => toggleTask(task.id)}
                                    className={cn(
                                      'w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 transition',
                                      task.status === 'done'
                                        ? 'bg-emerald-500 border-emerald-500'
                                        : 'border-slate-300 hover:border-violet-500'
                                    )}
                                  >
                                    {task.status === 'done' && <CheckCircle className="w-4 h-4 text-white" />}
                                  </button>
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-start gap-2 flex-wrap">
                                      <p className={cn('text-sm font-semibold', task.status === 'done' && 'line-through text-slate-400')}>
                                        {task.title}
                                      </p>
                                      {task.is_ai_generated && (
                                        <span className="inline-flex items-center gap-1 bg-violet-50 text-violet-600 text-[10px] font-bold px-1.5 py-0.5 rounded-md">
                                          <Sparkles className="w-2.5 h-2.5" /> AI
                                        </span>
                                      )}
                                    </div>
                                    {task.description && (
                                      <p className="text-xs text-slate-500 mt-1 leading-relaxed">{task.description}</p>
                                    )}
                                    <div className="flex flex-wrap items-center gap-2 mt-2">
                                      {task.due_date && (
                                        <span className="flex items-center gap-1 text-[10px] text-slate-500">
                                          <Clock className="w-3 h-3" />
                                          Due {new Date(task.due_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                                        </span>
                                      )}
                                      <span className={cn('text-[10px] font-bold px-2 py-0.5 rounded-lg capitalize', statusStyle[task.status])}>
                                        {task.status.replace('_', ' ')}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              </motion.div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* ══════════════════════ ANALYTICS ══════════════════════ */}
              {tab === 'analytics' && (
                <div className="space-y-5">
                  <div>
                    <h1 className="text-xl font-black text-slate-900">My Analytics</h1>
                    <p className="text-slate-500 text-sm mt-1">Growth, engagement, and performance data</p>
                  </div>

                  {/* Platform stats */}
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                    {[
                      { label: 'Instagram', handle: infProfile.instagram_handle, followers: infProfile.instagram_followers || 0, icon: Instagram, color: 'from-pink-500 to-rose-500', growth: '+2.4K' },
                      { label: 'TikTok', handle: infProfile.tiktok_handle, followers: infProfile.tiktok_followers || 0, icon: TikTokIcon, color: 'from-slate-800 to-slate-700', growth: '+11K' },
                      { label: 'Engagement', handle: 'Rate this month', followers: 5.3, icon: TrendingUp, color: 'from-emerald-500 to-teal-500', growth: '+0.7%', isPercent: true },
                    ].map((p) => (
                      <div key={p.label} className="rounded-3xl bg-white border border-slate-100 shadow-sm p-4">
                        <div className={cn('w-10 h-10 rounded-2xl bg-gradient-to-br flex items-center justify-center mb-3', p.color)}>
                          <p.icon className="w-5 h-5 text-white" />
                        </div>
                        <div className="text-xl font-black text-slate-900">
                          {(p as any).isPercent ? `${p.followers}%` : fmt(p.followers)}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">{p.label}</div>
                        <div className="text-xs font-bold text-emerald-600 mt-1 flex items-center gap-1">
                          <ArrowUpRight className="w-3 h-3" />{p.growth} this month
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Follower growth chart */}
                  <div className="rounded-3xl bg-white border border-slate-100 shadow-sm p-5">
                    <h3 className="font-bold text-sm mb-1">Follower Growth</h3>
                    <p className="text-xs text-slate-500 mb-4">Combined Instagram + TikTok</p>
                    <ResponsiveContainer width="100%" height={180}>
                      <AreaChart data={analytics} margin={{ top: 5, right: 5, bottom: 0, left: -20 }}>
                        <defs>
                          <linearGradient id="igGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#EC4899" stopOpacity={0.25} />
                            <stop offset="95%" stopColor="#EC4899" stopOpacity={0} />
                          </linearGradient>
                          <linearGradient id="ttGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#6366F1" stopOpacity={0.25} />
                            <stop offset="95%" stopColor="#6366F1" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                        <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} tickFormatter={(v) => `${v / 1000}K`} />
                        <Tooltip formatter={(v: any) => fmt(v)} contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', boxShadow: '0 4px 24px rgba(0,0,0,0.08)' }} />
                        <Area type="monotone" dataKey="ig_followers" stroke="#EC4899" strokeWidth={2} fill="url(#igGrad)" name="Instagram" />
                        <Area type="monotone" dataKey="tt_followers" stroke="#6366F1" strokeWidth={2} fill="url(#ttGrad)" name="TikTok" />
                      </AreaChart>
                    </ResponsiveContainer>
                    <div className="flex gap-4 mt-3">
                      <div className="flex items-center gap-1.5 text-xs text-slate-500">
                        <div className="w-2.5 h-2.5 rounded-full bg-pink-500" />Instagram
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-slate-500">
                        <div className="w-2.5 h-2.5 rounded-full bg-indigo-500" />TikTok
                      </div>
                    </div>
                  </div>

                  {/* Engagement chart */}
                  <div className="rounded-3xl bg-white border border-slate-100 shadow-sm p-5">
                    <h3 className="font-bold text-sm mb-1">Engagement Rate</h3>
                    <p className="text-xs text-slate-500 mb-4">Monthly average %</p>
                    <ResponsiveContainer width="100%" height={150}>
                      <BarChart data={analytics} margin={{ top: 5, right: 5, bottom: 0, left: -20 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                        <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}%`} />
                        <Tooltip formatter={(v: any) => `${v}%`} contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0' }} />
                        <Bar dataKey="engagement_rate" fill="#8B5CF6" radius={[6, 6, 0, 0]} name="Engagement %" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  {/* Brand deal score breakdown */}
                  <div className="rounded-3xl bg-white border border-slate-100 shadow-sm p-5">
                    <h3 className="font-bold text-sm mb-4">Brand Deal Eligibility Breakdown</h3>
                    <div className="space-y-3">
                      {[
                        { label: 'Follower Reach', score: score.follower_score, desc: `${fmt(totalFollowers)} total followers`, color: '#EC4899' },
                        { label: 'Engagement Rate', score: score.engagement_score, desc: '5.3% avg engagement', color: '#6366F1' },
                        { label: 'Task Completion', score: score.task_completion_score, desc: `${tasks.filter((t) => t.status === 'done').length}/${tasks.length} tasks done`, color: '#10B981' },
                        { label: 'Training Progress', score: score.training_score, desc: `${completedTraining}/${training.length} modules complete`, color: '#F59E0B' },
                        { label: 'Posting Consistency', score: score.consistency_score, desc: 'Based on activity patterns', color: '#3B82F6' },
                      ].map((s) => (
                        <div key={s.label} className="flex items-center gap-3">
                          <div className="w-28 shrink-0">
                            <p className="text-xs font-semibold text-slate-700">{s.label}</p>
                            <p className="text-[10px] text-slate-400 mt-0.5">{s.desc}</p>
                          </div>
                          <div className="flex-1 bg-slate-100 rounded-full h-2">
                            <div
                              className="h-2 rounded-full transition-all duration-500"
                              style={{ width: `${s.score}%`, backgroundColor: s.color }}
                            />
                          </div>
                          <span className="text-sm font-bold text-slate-700 w-8 text-right">{s.score}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* ══════════════════════ EARNINGS ══════════════════════ */}
              {tab === 'earnings' && (
                <div className="space-y-5">
                  <div>
                    <h1 className="text-xl font-black text-slate-900">Earnings</h1>
                    <p className="text-slate-500 text-sm mt-1">Your payment history and pending amounts</p>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-3xl bg-gradient-to-br from-emerald-500 to-teal-600 p-5 text-white shadow-lg shadow-emerald-100">
                      <DollarSign className="w-6 h-6 text-emerald-200 mb-2" />
                      <div className="text-2xl font-black">{fmtGBP(totalEarned)}</div>
                      <div className="text-emerald-100 text-xs mt-1">Total earned</div>
                    </div>
                    <div className="rounded-3xl bg-gradient-to-br from-amber-400 to-orange-500 p-5 text-white shadow-lg shadow-amber-100">
                      <Clock className="w-6 h-6 text-amber-200 mb-2" />
                      <div className="text-2xl font-black">{fmtGBP(pendingEarnings)}</div>
                      <div className="text-amber-100 text-xs mt-1">Pending / processing</div>
                    </div>
                  </div>

                  <div className="rounded-3xl bg-white border border-slate-100 shadow-sm overflow-hidden">
                    <div className="p-5 border-b border-slate-100">
                      <h3 className="font-bold text-sm">Payment History</h3>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {earnings.map((e, i) => (
                        <motion.div
                          key={e.id}
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          transition={{ delay: i * 0.04 }}
                          className="flex items-center gap-4 p-4 hover:bg-slate-50 transition"
                        >
                          <div className={cn('w-10 h-10 rounded-2xl flex items-center justify-center shrink-0', payStyle[e.status])}>
                            <DollarSign className="w-4 h-4" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-slate-900">{e.brand_name}</p>
                            <p className="text-xs text-slate-500 mt-0.5">{e.platform} · {new Date(e.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-sm font-black text-slate-900">{fmtGBP(e.amount)}</div>
                            <span className={cn('text-[10px] font-bold px-2 py-0.5 rounded-lg capitalize', payStyle[e.status])}>
                              {e.status}
                            </span>
                          </div>
                        </motion.div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* ══════════════════════ MESSAGES ══════════════════════ */}
              {tab === 'messages' && (
                <div className="space-y-4">
                  <div>
                    <h1 className="text-xl font-black text-slate-900">Messages</h1>
                    <p className="text-slate-500 text-sm mt-1">Chat with your management team</p>
                  </div>

                  <div className="rounded-3xl bg-white border border-slate-100 shadow-sm flex flex-col" style={{ height: 'calc(100vh - 280px)', minHeight: '400px' }}>
                    {/* Chat header */}
                    <div className="flex items-center gap-3 p-4 border-b border-slate-100">
                      <div className="w-10 h-10 rounded-full bg-gradient-to-br from-indigo-500 to-violet-500 flex items-center justify-center font-bold text-white text-sm">
                        C
                      </div>
                      <div>
                        <p className="font-semibold text-sm text-slate-900">Craig Henderson</p>
                        <div className="flex items-center gap-1.5">
                          <div className="w-2 h-2 rounded-full bg-emerald-400" />
                          <p className="text-xs text-slate-500">Your Manager</p>
                        </div>
                      </div>
                    </div>

                    {/* Messages */}
                    <div className="flex-1 overflow-y-auto p-4 space-y-3">
                      {messages.map((m) => {
                        const isMe = m.sender_id === user.id;
                        return (
                          <div key={m.id} className={cn('flex', isMe ? 'justify-end' : 'justify-start')}>
                            <div className={cn(
                              'max-w-[75%] rounded-2xl px-4 py-2.5 text-sm',
                              isMe
                                ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white rounded-br-md'
                                : 'bg-slate-100 text-slate-800 rounded-bl-md'
                            )}>
                              <p className="leading-relaxed">{m.body}</p>
                              <p className={cn('text-[10px] mt-1', isMe ? 'text-violet-200' : 'text-slate-400')}>
                                {new Date(m.created_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                      <div ref={chatBottomRef} />
                    </div>

                    {/* Input */}
                    <div className="p-4 border-t border-slate-100">
                      <div className="flex gap-2">
                        <input
                          className="flex-1 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-violet-400 focus:bg-white focus:ring-4 focus:ring-violet-50 transition"
                          placeholder="Message your manager..."
                          value={msgBody}
                          onChange={(e) => setMsgBody(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && sendMessage()}
                        />
                        <button
                          onClick={sendMessage}
                          disabled={!msgBody.trim()}
                          className="w-10 h-10 rounded-2xl bg-gradient-to-r from-violet-600 to-indigo-600 text-white flex items-center justify-center hover:from-violet-700 hover:to-indigo-700 disabled:opacity-50 transition"
                        >
                          <Send className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ══════════════════════ PROFILE ══════════════════════ */}
              {tab === 'profile' && (
                <div className="space-y-5">
                  <div>
                    <h1 className="text-xl font-black text-slate-900">My Profile</h1>
                    <p className="text-slate-500 text-sm mt-1">Update your information and social handles</p>
                  </div>

                  {/* Avatar section */}
                  <div className="rounded-3xl bg-white border border-slate-100 shadow-sm p-5">
                    <div className="flex items-center gap-4 mb-5">
                      <div className="relative">
                        <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-violet-400 to-pink-400 flex items-center justify-center font-black text-white text-3xl shadow-lg">
                          {fullName.charAt(0)}
                        </div>
                        <button className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-violet-600 text-white flex items-center justify-center hover:bg-violet-700 transition shadow-md">
                          <Camera className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div>
                        <div className="font-black text-xl text-slate-900">{fullName}</div>
                        <div className="text-slate-500 text-sm mt-0.5">{user.email}</div>
                        <div className={cn('inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-xl mt-2', tierBg[score.tier])}>
                          <Star className="w-3 h-3" />
                          {score.tier.charAt(0).toUpperCase() + score.tier.slice(1)} Creator
                        </div>
                      </div>
                    </div>

                    <div className="grid gap-3 md:grid-cols-2">
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-1.5">Full Name</label>
                        <input
                          className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-violet-400 focus:bg-white transition"
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-1.5">Niche</label>
                        <input
                          className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-violet-400 focus:bg-white transition"
                          value={niche}
                          onChange={(e) => setNiche(e.target.value)}
                          placeholder="e.g. Beauty / Lifestyle"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-1.5">Location</label>
                        <input
                          className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-violet-400 focus:bg-white transition"
                          value={location}
                          onChange={(e) => setLocation(e.target.value)}
                          placeholder="e.g. London, UK"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-1.5">Email</label>
                        <input
                          className="w-full rounded-2xl border border-slate-200 bg-slate-100 px-4 py-2.5 text-sm text-slate-400 cursor-not-allowed"
                          value={user.email}
                          readOnly
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-1.5">Bio</label>
                        <textarea
                          className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-violet-400 focus:bg-white transition min-h-[100px] resize-none"
                          value={bio}
                          onChange={(e) => setBio(e.target.value)}
                          placeholder="Tell brands about yourself..."
                        />
                      </div>
                    </div>
                  </div>

                  {/* Social handles */}
                  <div className="rounded-3xl bg-white border border-slate-100 shadow-sm p-5">
                    <h3 className="font-bold text-sm mb-4">Social Platforms</h3>
                    <div className="grid gap-3 md:grid-cols-2">
                      {[
                        { platform: 'Instagram', handle: igHandle, setHandle: setIgHandle, followers: igFollowers, setFollowers: setIgFollowers, icon: Instagram, color: 'text-pink-600 bg-pink-50', placeholder: '@yourhandle' },
                        { platform: 'TikTok', handle: ttHandle, setHandle: setTtHandle, followers: ttFollowers, setFollowers: setTtFollowers, icon: TikTokIcon, color: 'text-slate-800 bg-slate-100', placeholder: '@yourhandle' },
                      ].map((p) => (
                        <div key={p.platform} className="rounded-2xl border border-slate-100 p-4">
                          <div className="flex items-center gap-2 mb-3">
                            <div className={cn('w-8 h-8 rounded-xl flex items-center justify-center', p.color)}>
                              <p.icon className="w-4 h-4" />
                            </div>
                            <span className="font-semibold text-sm">{p.platform}</span>
                          </div>
                          <div className="space-y-2">
                            <input
                              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-violet-400 focus:bg-white transition"
                              value={p.handle}
                              onChange={(e) => p.setHandle(e.target.value)}
                              placeholder={p.placeholder}
                            />
                            <input
                              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-violet-400 focus:bg-white transition"
                              value={p.followers}
                              onChange={(e) => p.setFollowers(e.target.value)}
                              placeholder="Follower count"
                              type="number"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <button
                    onClick={saveProfile}
                    className="w-full bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white font-bold text-sm py-4 rounded-2xl transition shadow-lg shadow-violet-200 flex items-center justify-center gap-2"
                  >
                    <CheckCircle className="w-4 h-4" />
                    Save Profile
                  </button>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </main>

        {/* ── Mobile Bottom Nav ─────────────────────────────────────── */}
        <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-slate-100 flex">
          {NAV_TABS.slice(0, 5).map((t) => {
            const Icon = t.icon;
            const badge = t.id === 'messages' ? unreadMsg : 0;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={cn(
                  'flex-1 flex flex-col items-center gap-0.5 py-2.5 transition-all',
                  tab === t.id ? 'text-violet-600' : 'text-slate-400'
                )}
              >
                <div className="relative">
                  <Icon className="w-5 h-5" />
                  {badge > 0 && (
                    <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-rose-500 rounded-full" />
                  )}
                </div>
                <span className="text-[10px] font-semibold">{t.mobileLabel}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
