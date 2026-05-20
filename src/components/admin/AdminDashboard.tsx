import React, { useRef, useState } from 'react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, BarChart, Bar,
} from 'recharts';
import { motion, AnimatePresence } from 'motion/react';
import {
  LayoutDashboard, Users, Briefcase, CheckCircle2, BarChart2, BookOpen,
  MessageCircle, Settings, Bell, LogOut, Sparkles, Plus, X, Send,
  TrendingUp, DollarSign, Clock, ChevronRight, Instagram,
  CheckCircle, Search, RefreshCw, Copy, Mail,
  PenTool, Layers, Video, Lightbulb,
} from 'lucide-react';
import {
  Profile, Deal, Task, AppNotification, Message, TrainingModule, PipelineBrief,
} from '../../types';
import {
  DEMO_INFLUENCER, DEMO_DEALS, DEMO_TASKS, DEMO_NOTIFICATIONS,
  DEMO_TRAINING_MODULES, DEMO_ANALYTICS, DEMO_EARNINGS, DEMO_BRAND_SCORE,
  DEMO_INFLUENCERS_ROSTER_EXTENDED, DEMO_PIPELINE_BRIEFS,
} from '../../data/demoSeed';
import { supabase } from '../../lib/supabaseClient';

/* ── Icons ──────────────────────────────────────────────────── */
const TikTokIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor">
    <path d="M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-2.88 2.5 2.89 2.89 0 01-2.89-2.89 2.89 2.89 0 012.89-2.89c.28 0 .54.04.79.1V9.01a6.27 6.27 0 00-.79-.05 6.34 6.34 0 00-6.34 6.34 6.34 6.34 0 006.34 6.34 6.34 6.34 0 006.33-6.34V8.89a8.18 8.18 0 004.78 1.52V7.01a4.85 4.85 0 01-1.01-.32z" />
  </svg>
);

/* ── Types ──────────────────────────────────────────────────── */
interface Props { user: Profile; onLogout: () => void; }

type Tab = 'overview' | 'roster' | 'deals' | 'pipeline' | 'pitch' | 'ai' | 'tasks' | 'training' | 'analytics' | 'messages' | 'settings';

const NAV_TABS: Array<{ id: Tab; label: string; icon: React.ComponentType<any>; mobileLabel: string }> = [
  { id: 'overview',  label: 'Overview',      icon: LayoutDashboard, mobileLabel: 'Home'     },
  { id: 'roster',    label: 'Roster',         icon: Users,           mobileLabel: 'Roster'   },
  { id: 'deals',     label: 'Deals',          icon: Briefcase,       mobileLabel: 'Deals'    },
  { id: 'pipeline',  label: 'Pipeline',       icon: Layers,          mobileLabel: 'Pipeline' },
  { id: 'pitch',     label: 'Pitch Studio',   icon: PenTool,         mobileLabel: 'Pitch'    },
  { id: 'ai',        label: 'AI Manager',     icon: Sparkles,        mobileLabel: 'AI'       },
  { id: 'tasks',     label: 'Tasks',          icon: CheckCircle2,    mobileLabel: 'Tasks'    },
  { id: 'training',  label: 'Training',       icon: BookOpen,        mobileLabel: 'Train'    },
  { id: 'analytics', label: 'Analytics',      icon: BarChart2,       mobileLabel: 'Stats'    },
  { id: 'messages',  label: 'Messages',       icon: MessageCircle,   mobileLabel: 'Chat'     },
  { id: 'settings',  label: 'Settings',       icon: Settings,        mobileLabel: 'Settings' },
];

/* ── Helpers ─────────────────────────────────────────────────── */
function readLocal<T>(key: string, fb: T): T {
  try { const r = localStorage.getItem(key); return r ? (JSON.parse(r) as T) : fb; } catch { return fb; }
}
const fmt = (n: number) => n >= 1000000 ? `${(n/1000000).toFixed(1)}M` : n >= 1000 ? `${(n/1000).toFixed(1)}K` : String(n);
const fmtGBP = (n: number) => `£${n.toLocaleString('en-GB')}`;
const pct = (c: number, t: number) => Math.min(100, Math.round((c / t) * 100));

/* ── Colour maps ─────────────────────────────────────────────── */
const statusBg: Record<string, string> = {
  active: 'bg-emerald-500/15 text-emerald-400',
  lead: 'bg-amber-500/15 text-amber-400',
  negotiating: 'bg-blue-500/15 text-blue-400',
  paused: 'bg-slate-500/15 text-slate-400',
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
const urgencyConfig = {
  hot:  { bg: 'bg-rose-500/10',  text: 'text-rose-400',  border: 'border-rose-500/25',  dot: 'bg-rose-400',  label: 'High Priority' },
  warm: { bg: 'bg-amber-500/10', text: 'text-amber-400', border: 'border-amber-500/25', dot: 'bg-amber-400', label: 'Active'         },
  cold: { bg: 'bg-slate-500/10', text: 'text-slate-400', border: 'border-slate-500/20', dot: 'bg-slate-500', label: 'Incoming'       },
};

/* ── Score Ring ──────────────────────────────────────────────── */
function ScoreRing({ score, size = 56 }: { score: number; size?: number }) {
  const stroke = 5;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const color = score >= 70 ? '#3b82f6' : score >= 50 ? '#f59e0b' : '#64748b';
  return (
    <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={stroke} />
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={`${(score/100)*circ} ${circ}`} style={{ transition: 'stroke-dasharray 1s ease-out', filter: `drop-shadow(0 0 4px ${color}60)` }} />
      </svg>
      <span className="absolute text-xs font-bold syne" style={{ color }}>{score}</span>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════
   MAIN
═══════════════════════════════════════════════════════════════ */
export default function AdminDashboard({ user, onLogout }: Props) {
  const LK = {
    deals: `signal_adm_deals_${user.username}`,
    tasks: `signal_adm_tasks_${user.username}`,
    notifs: `signal_adm_notifs_${user.username}`,
    messages: `signal_adm_msgs_${user.username}`,
    training: `signal_adm_training_${user.username}`,
  };

  const [tab, setTab] = useState<Tab>('overview');
  const [deals, setDeals] = useState<Deal[]>(readLocal(LK.deals, DEMO_DEALS as Deal[]));
  const [tasks, setTasks] = useState<Task[]>(readLocal(LK.tasks, DEMO_TASKS as Task[]));
  const [notifs, setNotifs] = useState<AppNotification[]>(readLocal(LK.notifs, DEMO_NOTIFICATIONS.map((n, i) => ({ ...n, id: `n-${i}`, user_id: user.id, is_read: false, created_at: new Date().toISOString() })) as AppNotification[]));
  const [training, setTraining] = useState<TrainingModule[]>(readLocal(LK.training, DEMO_TRAINING_MODULES));
  const [messages, setMessages] = useState<Message[]>(readLocal(LK.messages, [] as Message[]));
  const [pipeline] = useState<PipelineBrief[]>(DEMO_PIPELINE_BRIEFS as PipelineBrief[]);
  const [roster] = useState(DEMO_INFLUENCERS_ROSTER_EXTENDED);
  const [rosterSearch, setRosterSearch] = useState('');
  const [selectedCreator, setSelectedCreator] = useState<typeof DEMO_INFLUENCERS_ROSTER_EXTENDED[0] | null>(null);
  const [showNotifs, setShowNotifs] = useState(false);
  const [msgInput, setMsgInput] = useState('');
  const [showAddDeal, setShowAddDeal] = useState(false);
  const [showAddTask, setShowAddTask] = useState(false);
  const [showAddModule, setShowAddModule] = useState(false);
  const [newDeal, setNewDeal] = useState({ brand_name: '', platform: '', deliverables: '', amount: '', deadline: '', notes: '' });
  const [newTask, setNewTask] = useState({ title: '', description: '', priority: 'medium', due_date: '' });
  const [newModule, setNewModule] = useState({ title: '', description: '', duration_minutes: '', difficulty: 'beginner', points: '' });
  const [aiChat, setAiChat] = useState<Array<{ role: 'user' | 'ai'; text: string }>>([
    { role: 'ai', text: 'Hi! I\'m your AI Manager. Ask me anything about your roster, deals, or creator performance — I\'ll give you data-driven insights.' },
  ]);
  const [aiInput, setAiInput] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [pitchCreator, setPitchCreator] = useState('');
  const [pitchBrand, setPitchBrand] = useState('');
  const [pitchDetails, setPitchDetails] = useState('');
  const [generatedPitch, setGeneratedPitch] = useState('');
  const [pitchLoading, setPitchLoading] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const unreadNotifs = notifs.filter(n => !n.is_read).length;

  function markAllRead() { setNotifs(p => p.map(n => ({ ...n, is_read: true }))); }

  function addDeal() {
    if (!newDeal.brand_name || !newDeal.platform) return;
    const d: Deal = {
      id: `deal-${Date.now()}`,
      brand_name: newDeal.brand_name,
      platform: newDeal.platform,
      deliverables: newDeal.deliverables,
      deadline: newDeal.deadline || null,
      amount: parseFloat(newDeal.amount) || 0,
      payment_status: 'pending',
      campaign_status: 'draft',
      notes: newDeal.notes || null,
      proof_required: false,
    };
    setDeals(p => [d, ...p]);
    localStorage.setItem(LK.deals, JSON.stringify([d, ...deals]));
    setNewDeal({ brand_name: '', platform: '', deliverables: '', amount: '', deadline: '', notes: '' });
    setShowAddDeal(false);
  }

  function addTask() {
    if (!newTask.title) return;
    const t: Task = {
      id: `task-${Date.now()}`,
      assigned_to: 'maya-demo',
      assigned_by: user.id,
      title: newTask.title,
      description: newTask.description || null,
      priority: newTask.priority as any,
      status: 'todo',
      requires_proof: false,
      due_date: newTask.due_date || null,
    };
    setTasks(p => [t, ...p]);
    localStorage.setItem(LK.tasks, JSON.stringify([t, ...tasks]));
    setNewTask({ title: '', description: '', priority: 'medium', due_date: '' });
    setShowAddTask(false);
  }

  function addModule() {
    if (!newModule.title) return;
    const m: TrainingModule = {
      id: `mod-${Date.now()}`,
      title: newModule.title,
      description: newModule.description,
      category: 'brand_deals',
      duration_minutes: parseInt(newModule.duration_minutes) || 10,
      difficulty: newModule.difficulty as any,
      emoji: '',
      content_type: 'article',
      is_completed: false,
      completed_at: null,
      points: parseInt(newModule.points) || 50,
      order_index: training.length + 1,
    };
    setTraining(p => [...p, m]);
    localStorage.setItem(LK.training, JSON.stringify([...training, m]));
    setNewModule({ title: '', description: '', duration_minutes: '', difficulty: 'beginner', points: '' });
    setShowAddModule(false);
  }

  function sendMessage() {
    if (!msgInput.trim()) return;
    const msg: Message = {
      id: `msg-${Date.now()}`,
      sender_id: user.id,
      recipient_id: 'maya-demo',
      body: msgInput.trim(),
      is_read: false,
      created_at: new Date().toISOString(),
    };
    const updated = [...messages, msg];
    setMessages(updated);
    setMsgInput('');
    localStorage.setItem(LK.messages, JSON.stringify(updated));
  }

  async function sendAiMessage() {
    if (!aiInput.trim() || aiLoading) return;
    const userMsg = aiInput.trim();
    setAiInput('');
    setAiChat(p => [...p, { role: 'user', text: userMsg }]);
    setAiLoading(true);
    try {
      const key = (import.meta as any).env?.VITE_GEMINI_API_KEY || (typeof process !== 'undefined' && process.env?.GEMINI_API_KEY);
      if (!key) throw new Error('no key');
      const { GoogleGenAI } = await import('@google/genai');
      const ai = new GoogleGenAI({ apiKey: key });
      const context = `You are an AI talent manager for Signal Agency HQ. Roster: Maya Thompson (Beauty/Lifestyle, 84K IG, 129K TikTok, score 74, Rising tier), Jordan Blake (Fitness, 52K IG, 78K TikTok, score 72), Zara Ahmed (Fashion, 31K IG, 45K TikTok, score 58), Liam Carter (Tech/Gaming, 18K IG, 95K TikTok, score 43). Active deals: Luma Skin £1800, Veloura Active £2400. Pipeline: Florée Beauty £2000-3500, MVMT Watches £1200-1800. Answer concisely with data-driven insights.`;
      const res = await ai.models.generateContent({
        model: 'gemini-2.0-flash',
        contents: `${context}\n\nManager question: ${userMsg}`,
      });
      setAiChat(p => [...p, { role: 'ai', text: res.text?.trim() || 'I couldn\'t process that. Try rephrasing.' }]);
    } catch {
      const responses: Record<string, string> = {
        maya: 'Maya Thompson is your top performer with a Brand Deal Score of 74 (Rising tier). Her engagement rate of 5.3% is above industry average. She\'s currently running 2 active deals worth £4,200 total. Recommendation: Push her toward the Luma Skin deliverable to unlock the Established tier milestone.',
        deal: 'Your pipeline shows 4 briefs: Florée Beauty (🔥 Hot, £2-3.5K), Nyx Makeup (🔥 Hot, £3-5K), MVMT Watches (⚡ Warm, £1.2-1.8K), GreenBlend (❄️ Cold, £800-1.2K). Priority: close Florée and Nyx first as they have the highest budget and match Maya\'s profile.',
        score: 'Roster average score: 61.75. Maya leads at 74, Jordan at 72. Liam Carter at 43 needs training modules completed to improve eligibility. Top action: assign Liam 3 beginner modules to push him past 50.',
      };
      const fallback = Object.entries(responses).find(([k]) => userMsg.toLowerCase().includes(k));
      setAiChat(p => [...p, { role: 'ai', text: fallback ? fallback[1] : 'Great question! Based on your current roster data, Maya Thompson and Jordan Blake are your top performers. I\'d recommend prioritising the Florée Beauty pitch for Maya given her beauty niche alignment and strong engagement metrics.' }]);
    } finally {
      setAiLoading(false);
      setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
    }
  }

  async function generatePitch() {
    if (!pitchCreator || !pitchBrand) return;
    setPitchLoading(true);
    setGeneratedPitch('');
    try {
      const key = (import.meta as any).env?.VITE_GEMINI_API_KEY || (typeof process !== 'undefined' && process.env?.GEMINI_API_KEY);
      if (!key) throw new Error('no key');
      const { GoogleGenAI } = await import('@google/genai');
      const ai = new GoogleGenAI({ apiKey: key });
      const creator = roster.find(r => r.full_name === pitchCreator);
      const res = await ai.models.generateContent({
        model: 'gemini-2.0-flash',
        contents: `Write a professional brand partnership pitch email from Signal Agency on behalf of ${pitchCreator} (${creator?.niche}, ${fmt(creator?.instagram_followers || 0)} IG + ${fmt(creator?.tiktok_followers || 0)} TikTok followers, ${creator?.engagement_rate}% engagement rate, Brand Deal Score: ${creator?.score}/100) to the brand "${pitchBrand}". ${pitchDetails ? `Additional context: ${pitchDetails}` : ''} Make it compelling, specific, and professional. Include subject line at top.`,
      });
      setGeneratedPitch(res.text?.trim() || '');
    } catch {
      const creator = roster.find(r => r.full_name === pitchCreator);
      setGeneratedPitch(`Subject: Partnership Opportunity — ${pitchCreator} × ${pitchBrand}

Hi ${pitchBrand} Team,

I hope this email finds you well. I'm reaching out from Signal Agency HQ to introduce an exciting partnership opportunity with ${pitchCreator}, one of our top-tier creators in the ${creator?.niche || 'lifestyle'} space.

About ${pitchCreator}:
• ${fmt(creator?.instagram_followers || 0)} Instagram followers + ${fmt(creator?.tiktok_followers || 0)} TikTok followers
• ${creator?.engagement_rate || 5}% average engagement rate (industry avg: 2-3%)
• Niche: ${creator?.niche || 'lifestyle'} — highly aligned with your brand audience
• Brand Deal Score: ${creator?.score}/100 (${DEMO_BRAND_SCORE.tier} tier)

${pitchCreator}'s audience is highly engaged and authentically interested in ${creator?.niche?.split('/')[0]?.toLowerCase() || 'lifestyle'} content — making this a natural fit for ${pitchBrand}.

We'd love to explore a collaboration. Would you be open to a brief call this week to discuss deliverables, timeline, and rates?

Best,
Signal Agency HQ
${user.full_name}`);
    } finally {
      setPitchLoading(false);
    }
  }

  const totalRevenue = deals.reduce((a, d) => a + d.amount, 0);
  const activeDeals = deals.filter(d => ['assigned', 'in_progress'].includes(d.campaign_status)).length;

  /* ── Tab renders ──────────────────────────────────────────────── */

  function renderOverview() {
    return (
      <div className="space-y-6 pb-24 lg:pb-6">
        {/* Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: 'Roster Size', value: roster.length.toString(), icon: Users, color: 'text-blue-400', sub: `${roster.filter(r => r.status === 'active').length} active` },
            { label: 'Active Deals', value: activeDeals.toString(), icon: Briefcase, color: 'text-violet-400', sub: 'in progress' },
            { label: 'Pipeline Value', value: fmtGBP(11200), icon: TrendingUp, color: 'text-emerald-400', sub: '4 briefs' },
            { label: 'Total Deal Value', value: fmtGBP(totalRevenue), icon: DollarSign, color: 'text-amber-400', sub: 'all deals' },
          ].map((s, i) => (
            <motion.div key={s.label} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.08 }}
              className="glass glass-hover rounded-2xl p-4">
              <div className={`mb-2 ${s.color}`}><s.icon size={18} /></div>
              <div className="syne text-xl font-bold text-white">{s.value}</div>
              <div className="text-xs text-slate-500 mt-0.5">{s.label}</div>
              <div className="text-xs text-slate-600 mt-1">{s.sub}</div>
            </motion.div>
          ))}
        </div>

        {/* Pipeline preview */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h3 className="syne text-base font-bold text-white">Hot Pipeline</h3>
            <button onClick={() => setTab('pipeline')} className="text-xs text-blue-400 hover:text-blue-300 flex items-center gap-1">
              View all <ChevronRight size={12} />
            </button>
          </div>
          <div className="space-y-2">
            {pipeline.filter(p => p.urgency === 'hot').map(p => {
              const u = urgencyConfig[p.urgency];
              return (
                <div key={p.id} className={`glass rounded-2xl p-4 border ${u.border} flex items-center gap-4`}>
                  <span className={`w-2 h-2 rounded-full flex-shrink-0 ${u.dot}`} />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold text-white">{p.brand_name}</div>
                    <div className="text-xs text-slate-500">{p.platform} · {p.deliverables.slice(0, 40)}…</div>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <div className="syne text-sm font-bold text-emerald-400">{p.budget_range}</div>
                    <div className="text-xs text-slate-500">{new Date(p.deadline).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Roster snapshot */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h3 className="syne text-base font-bold text-white">Roster Snapshot</h3>
            <button onClick={() => setTab('roster')} className="text-xs text-blue-400 hover:text-blue-300 flex items-center gap-1">
              Full roster <ChevronRight size={12} />
            </button>
          </div>
          <div className="space-y-2">
            {roster.map(r => (
              <div key={r.id} className="glass glass-hover rounded-2xl p-3 flex items-center gap-3 cursor-pointer" onClick={() => { setSelectedCreator(r); setTab('roster'); }}>
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-500 to-violet-600 flex items-center justify-center text-sm font-bold text-white syne flex-shrink-0">
                  {r.full_name.charAt(0)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold text-white">{r.full_name}</div>
                  <div className="text-xs text-slate-500 truncate">{r.niche} · {r.mood}</div>
                </div>
                <ScoreRing score={r.score} size={44} />
              </div>
            ))}
          </div>
        </div>

        {/* Recent tasks */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h3 className="syne text-base font-bold text-white">Recent Tasks</h3>
            <button onClick={() => setTab('tasks')} className="text-xs text-blue-400 hover:text-blue-300 flex items-center gap-1">
              View all <ChevronRight size={12} />
            </button>
          </div>
          <div className="space-y-2">
            {tasks.slice(0, 4).map(t => (
              <div key={t.id} className="glass rounded-2xl p-3 flex items-center gap-3">
                <div className={`w-2 h-2 rounded-full flex-shrink-0 ${t.status === 'done' ? 'bg-emerald-400' : t.status === 'in_progress' ? 'bg-blue-400' : 'bg-slate-600'}`} />
                <span className="text-sm text-slate-300 flex-1">{t.title}</span>
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${campaignBg[t.status]}`}>{t.status.replace('_', ' ')}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  function renderRoster() {
    const filtered = roster.filter(r =>
      rosterSearch === '' ||
      r.full_name.toLowerCase().includes(rosterSearch.toLowerCase()) ||
      r.niche.toLowerCase().includes(rosterSearch.toLowerCase())
    );
    return (
      <div className="flex gap-4 pb-24 lg:pb-6 h-full">
        <div className={`flex-1 ${selectedCreator ? 'hidden lg:block lg:w-80 lg:flex-none' : ''}`}>
          <div className="mb-4 flex items-center gap-2">
            <div className="relative flex-1">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input value={rosterSearch} onChange={e => setRosterSearch(e.target.value)}
                placeholder="Search creators..."
                className="w-full bg-white/5 border border-white/10 rounded-xl pl-9 pr-4 py-2.5 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500/50" />
            </div>
          </div>
          <div className="space-y-3">
            {filtered.map(r => (
              <motion.div key={r.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                className={`glass glass-hover rounded-2xl p-4 cursor-pointer transition-all ${selectedCreator?.id === r.id ? 'border-blue-500/40 bg-blue-500/5' : ''}`}
                onClick={() => setSelectedCreator(r)}>
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-12 h-12 rounded-full bg-gradient-to-br from-blue-500 to-violet-600 flex items-center justify-center text-lg font-bold text-white syne flex-shrink-0">
                    {r.full_name.charAt(0)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold text-white">{r.full_name}</div>
                    <div className="text-xs text-slate-500">{r.niche}</div>
                    <div className="text-xs text-slate-600">{r.location}</div>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <ScoreRing score={r.score} size={48} />
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${statusBg[r.status]}`}>{r.status}</span>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 mb-2">
                  <div className="flex items-center gap-1.5 text-xs text-slate-500">
                    <Instagram size={10} className="text-pink-400" /> {fmt(r.instagram_followers)}
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-slate-500">
                    <TikTokIcon className="w-2.5 h-2.5 text-slate-400" /> {fmt(r.tiktok_followers)}
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs text-slate-500">{r.mood}</span>
                  {r.tags.map(t => (
                    <span key={t} className="text-[10px] bg-white/5 text-slate-500 px-1.5 py-0.5 rounded-full">#{t}</span>
                  ))}
                </div>
              </motion.div>
            ))}
          </div>
        </div>

        {/* Creator detail panel */}
        <AnimatePresence>
          {selectedCreator && (
            <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }}
              className="w-full lg:flex-1 glass rounded-2xl p-5 space-y-4 overflow-y-auto">
              <div className="flex items-center justify-between">
                <h3 className="syne text-lg font-bold text-white">Creator Profile</h3>
                <button onClick={() => setSelectedCreator(null)} className="glass p-2 rounded-xl hover:bg-white/10">
                  <X size={14} className="text-slate-400" />
                </button>
              </div>
              <div className="text-center">
                <div className="w-20 h-20 rounded-full bg-gradient-to-br from-blue-500 to-violet-600 flex items-center justify-center text-3xl font-bold text-white syne mx-auto mb-3">
                  {selectedCreator.full_name.charAt(0)}
                </div>
                <div className="syne text-xl font-bold text-white">{selectedCreator.full_name}</div>
                <div className="text-slate-500 text-sm">{selectedCreator.niche}</div>
                <div className="text-slate-600 text-xs">{selectedCreator.location}</div>
                <div className="mt-2 flex items-center justify-center gap-2">
                  <span className={`text-xs px-2 py-0.5 rounded-full ${statusBg[selectedCreator.status]}`}>{selectedCreator.status}</span>
                  <span className="text-xs text-slate-500">{selectedCreator.mood}</span>
                </div>
              </div>
              <div className="text-center">
                <ScoreRing score={selectedCreator.score} size={90} />
                <div className="text-xs text-slate-500 mt-1">Brand Deal Score</div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { label: 'Instagram', value: fmt(selectedCreator.instagram_followers), handle: selectedCreator.instagram_handle, icon: Instagram, color: 'text-pink-400' },
                  { label: 'TikTok', value: fmt(selectedCreator.tiktok_followers), handle: selectedCreator.tiktok_handle, icon: TikTokIcon, color: 'text-slate-300' },
                ].map(p => (
                  <div key={p.label} className="glass rounded-xl p-3 text-center">
                    <div className={`mb-1 flex justify-center ${p.color}`}><p.icon size={16} /></div>
                    <div className="syne text-lg font-bold text-white">{p.value}</div>
                    <div className="text-[10px] text-slate-600">{p.handle}</div>
                  </div>
                ))}
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between py-2 border-b border-white/5">
                  <span className="text-xs text-slate-500">Engagement Rate</span>
                  <span className="text-sm font-semibold text-emerald-400">{selectedCreator.engagement_rate}%</span>
                </div>
                <div className="flex items-center justify-between py-2 border-b border-white/5">
                  <span className="text-xs text-slate-500">Reliability Score</span>
                  <span className="text-sm font-semibold text-blue-400">{selectedCreator.reliability}%</span>
                </div>
                <div className="flex items-center justify-between py-2">
                  <span className="text-xs text-slate-500">Last Active</span>
                  <span className="text-sm text-slate-400">{selectedCreator.last_active}</span>
                </div>
              </div>
              <div className="flex gap-2">
                <button onClick={() => { setTab('messages'); }} className="flex-1 gradient-blue glow-blue-sm py-2.5 rounded-xl text-sm font-semibold text-white flex items-center justify-center gap-2">
                  <MessageCircle size={14} /> Message
                </button>
                <button onClick={() => { setPitchCreator(selectedCreator.full_name); setTab('pitch'); }}
                  className="flex-1 glass border border-white/10 py-2.5 rounded-xl text-sm font-semibold text-slate-300 flex items-center justify-center gap-2 hover:bg-white/5">
                  <Mail size={14} /> Pitch
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  function renderDeals() {
    return (
      <div className="space-y-4 pb-24 lg:pb-6">
        <div className="flex items-center justify-between">
          <h2 className="syne text-xl font-bold text-white">Deals</h2>
          <button onClick={() => setShowAddDeal(true)}
            className="gradient-blue glow-blue-sm px-4 py-2 rounded-xl text-sm font-semibold text-white flex items-center gap-2">
            <Plus size={14} /> Add Deal
          </button>
        </div>
        {deals.map(d => (
          <div key={d.id} className="glass glass-hover rounded-2xl p-5">
            <div className="flex items-start justify-between gap-3 mb-3">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <h3 className="syne font-bold text-white">{d.brand_name}</h3>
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
            <p className="text-xs text-slate-500 mb-2">{d.deliverables}</p>
            <div className="flex items-center gap-4 text-xs text-slate-600">
              {d.deadline && <span className="flex items-center gap-1"><Clock size={10} /> {new Date(d.deadline).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>}
            </div>
            <div className="flex gap-2 mt-3">
              {(['draft','assigned','in_progress','submitted','completed'] as const).map(s => (
                <button key={s} onClick={() => setDeals(p => p.map(dd => dd.id === d.id ? { ...dd, campaign_status: s } : dd))}
                  className={`text-[10px] px-2 py-1 rounded-lg border transition-colors ${d.campaign_status === s ? 'border-blue-500 bg-blue-500/20 text-blue-400' : 'border-white/10 text-slate-600 hover:bg-white/5'}`}>
                  {s.replace('_', ' ')}
                </button>
              ))}
            </div>
          </div>
        ))}

        {/* Add Deal Modal */}
        <AnimatePresence>
          {showAddDeal && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/70 z-50 flex items-end lg:items-center justify-center p-4"
              onClick={() => setShowAddDeal(false)}>
              <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}
                className="glass rounded-2xl p-6 w-full max-w-lg space-y-4" onClick={e => e.stopPropagation()}>
                <div className="flex items-center justify-between">
                  <h3 className="syne text-lg font-bold text-white">New Deal</h3>
                  <button onClick={() => setShowAddDeal(false)} className="glass p-2 rounded-xl hover:bg-white/10"><X size={14} className="text-slate-400" /></button>
                </div>
                {[
                  { key: 'brand_name', label: 'Brand Name', placeholder: 'e.g. Luma Skin' },
                  { key: 'platform', label: 'Platform', placeholder: 'e.g. Instagram Reel + Story' },
                  { key: 'deliverables', label: 'Deliverables', placeholder: 'e.g. 1 reel, 3 stories' },
                  { key: 'amount', label: 'Amount (£)', placeholder: '1500' },
                  { key: 'deadline', label: 'Deadline', placeholder: '' },
                  { key: 'notes', label: 'Notes', placeholder: 'Optional brief notes' },
                ].map(f => (
                  <div key={f.key}>
                    <label className="text-xs text-slate-500 mb-1 block">{f.label}</label>
                    <input type={f.key === 'amount' ? 'number' : f.key === 'deadline' ? 'date' : 'text'}
                      value={(newDeal as any)[f.key]} onChange={e => setNewDeal(p => ({ ...p, [f.key]: e.target.value }))}
                      placeholder={f.placeholder}
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500/50" />
                  </div>
                ))}
                <button onClick={addDeal} className="gradient-blue glow-blue-sm w-full py-3 rounded-xl text-sm font-semibold text-white">Create Deal</button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  function renderPipeline() {
    const groups = { hot: pipeline.filter(p => p.urgency === 'hot'), warm: pipeline.filter(p => p.urgency === 'warm'), cold: pipeline.filter(p => p.urgency === 'cold') };
    return (
      <div className="space-y-6 pb-24 lg:pb-6">
        <div>
          <h2 className="syne text-xl font-bold text-white mb-1">Brand Pipeline</h2>
          <p className="text-slate-500 text-sm">Incoming briefs sorted by urgency</p>
        </div>
        {(['hot', 'warm', 'cold'] as const).map(urgency => {
          const u = urgencyConfig[urgency];
          return (
            <div key={urgency}>
              <div className="flex items-center gap-2.5 mb-3">
                <span className={`w-2 h-2 rounded-full ${u.dot}`} />
                <h3 className={`syne text-sm font-bold ${u.text}`}>{u.label} <span className="text-slate-600 font-normal">— {groups[urgency].length} briefs</span></h3>
              </div>
              <div className="space-y-3">
                {groups[urgency].length === 0 && (
                  <div className="glass rounded-2xl p-4 text-center text-sm text-slate-600">No {urgency.replace('hot','high priority').replace('cold','incoming')} briefs</div>
                )}
                {groups[urgency].map(brief => (
                  <div key={brief.id} className={`glass rounded-2xl p-5 border ${u.border}`}>
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <div>
                        <div className="flex items-center gap-2.5 mb-1">
                          <span className={`w-1.5 h-1.5 rounded-full ${u.dot}`} />
                          <h4 className="syne font-bold text-white">{brief.brand_name}</h4>
                          <span className="text-xs text-slate-500">{brief.industry}</span>
                        </div>
                        <p className="text-xs text-slate-500">{brief.platform}</p>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <div className="syne text-sm font-bold text-emerald-400">{brief.budget_range}</div>
                        <div className="text-xs text-slate-500">{new Date(brief.deadline).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</div>
                      </div>
                    </div>
                    <p className="text-xs text-slate-500 mb-3">{brief.deliverables}</p>
                    {brief.notes && <p className="text-xs text-slate-600 italic mb-3">"{brief.notes}"</p>}
                    <div className="flex items-center gap-2 mb-3">
                      <span className="text-xs text-slate-500">Matched creators:</span>
                      {brief.matched_creators.map(c => (
                        <span key={c} className="text-xs bg-blue-500/15 text-blue-400 border border-blue-500/30 px-2 py-0.5 rounded-full">{c}</span>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <button onClick={() => { setPitchCreator(brief.matched_creators[0] || ''); setPitchBrand(brief.brand_name); setPitchDetails(brief.notes || ''); setTab('pitch'); }}
                        className="gradient-blue glow-blue-sm px-4 py-2 rounded-xl text-xs font-semibold text-white flex items-center gap-1.5">
                        <PenTool size={12} /> Generate Pitch
                      </button>
                      <button className="glass border border-white/10 px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:bg-white/5">
                        Assign Creator
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  function renderPitch() {
    return (
      <div className="space-y-6 pb-24 lg:pb-6">
        <div>
          <h2 className="syne text-xl font-bold text-white mb-1">Pitch Studio</h2>
          <p className="text-slate-500 text-sm">AI-generated brand pitch emails in seconds</p>
        </div>
        <div className="glass rounded-2xl p-6 space-y-4">
          <div>
            <label className="text-xs text-slate-500 mb-1.5 block">Select Creator</label>
            <select value={pitchCreator} onChange={e => setPitchCreator(e.target.value)}
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500/50">
              <option value="">Choose a creator...</option>
              {roster.map(r => <option key={r.id} value={r.full_name}>{r.full_name} — {r.niche}</option>)}
            </select>
          </div>
          <div>
            <label className="text-xs text-slate-500 mb-1.5 block">Brand Name</label>
            <input value={pitchBrand} onChange={e => setPitchBrand(e.target.value)}
              placeholder="e.g. Florée Beauty"
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500/50" />
          </div>
          <div>
            <label className="text-xs text-slate-500 mb-1.5 block">Campaign Details (optional)</label>
            <textarea value={pitchDetails} onChange={e => setPitchDetails(e.target.value)}
              placeholder="Budget range, deliverables, campaign goals..."
              rows={3}
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500/50 resize-none" />
          </div>
          <button onClick={generatePitch} disabled={pitchLoading || !pitchCreator || !pitchBrand}
            className="gradient-blue glow-blue-sm w-full py-3 rounded-xl text-sm font-semibold text-white flex items-center justify-center gap-2 disabled:opacity-40">
            {pitchLoading ? <RefreshCw size={14} className="animate-spin" /> : <Sparkles size={14} />}
            Generate Pitch Email
          </button>
        </div>

        {generatedPitch && (
          <div className="glass rounded-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="syne text-sm font-bold text-white">Generated Pitch</h3>
              <button onClick={() => navigator.clipboard.writeText(generatedPitch)}
                className="flex items-center gap-1.5 text-xs text-blue-400 hover:text-blue-300">
                <Copy size={12} /> Copy
              </button>
            </div>
            <pre className="text-sm text-slate-300 whitespace-pre-wrap leading-relaxed font-sans">{generatedPitch}</pre>
          </div>
        )}
      </div>
    );
  }

  function renderAI() {
    return (
      <div className="pb-24 lg:pb-6 flex flex-col h-full">
        <div className="mb-4">
          <h2 className="syne text-xl font-bold text-white mb-1">AI Manager</h2>
          <p className="text-slate-500 text-sm">Ask about your roster, deals, or get strategy insights</p>
        </div>
        <div className="glass rounded-2xl flex-1 flex flex-col overflow-hidden" style={{ minHeight: 480 }}>
          <div className="p-3 border-b border-white/5 flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl gradient-blue glow-blue-sm flex items-center justify-center">
              <Sparkles size={14} className="text-white" />
            </div>
            <div>
              <div className="text-sm font-semibold text-white">Signal AI</div>
              <div className="text-xs text-emerald-400 flex items-center gap-1"><span className="w-1.5 h-1.5 bg-emerald-400 rounded-full" /> Ready</div>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-3" style={{ maxHeight: 400 }}>
            {aiChat.map((m, i) => (
              <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-sm px-4 py-3 rounded-2xl text-sm leading-relaxed ${m.role === 'user' ? 'gradient-blue text-white' : 'glass text-slate-300'}`}>
                  {m.text}
                </div>
              </div>
            ))}
            {aiLoading && (
              <div className="flex justify-start">
                <div className="glass px-4 py-3 rounded-2xl flex items-center gap-2">
                  <div className="flex gap-1">
                    {[0,1,2].map(i => <span key={i} className="w-1.5 h-1.5 bg-blue-400 rounded-full animate-bounce" style={{ animationDelay: `${i * 0.15}s` }} />)}
                  </div>
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>
          <div className="p-3 border-t border-white/5">
            <div className="flex gap-2 mb-2">
              {['Who is my top creator?', 'Summarise the pipeline', 'Roster average score?'].map(q => (
                <button key={q} onClick={() => { setAiInput(q); }}
                  className="text-[10px] bg-white/5 border border-white/10 text-slate-400 px-2 py-1 rounded-lg hover:bg-white/10 whitespace-nowrap">
                  {q}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <input value={aiInput} onChange={e => setAiInput(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && sendAiMessage()}
                placeholder="Ask about your roster, deals, strategy..."
                className="flex-1 bg-white/5 border border-white/10 rounded-xl px-4 py-2 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500/50" />
              <button onClick={sendAiMessage} disabled={aiLoading || !aiInput.trim()}
                className="gradient-blue p-2.5 rounded-xl disabled:opacity-40">
                <Send size={14} className="text-white" />
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  function renderTasks() {
    const todo = tasks.filter(t => t.status === 'todo');
    const inProg = tasks.filter(t => t.status === 'in_progress');
    const done = tasks.filter(t => t.status === 'done');
    return (
      <div className="pb-24 lg:pb-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="syne text-xl font-bold text-white">Tasks</h2>
          <button onClick={() => setShowAddTask(true)} className="gradient-blue glow-blue-sm px-4 py-2 rounded-xl text-sm font-semibold text-white flex items-center gap-2">
            <Plus size={14} /> Assign Task
          </button>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {[{ label: 'To Do', items: todo }, { label: 'In Progress', items: inProg }, { label: 'Done', items: done }].map(col => (
            <div key={col.label}>
              <div className="flex items-center gap-2 mb-3">
                <span className="text-sm font-semibold text-white">{col.label}</span>
                <span className="text-xs bg-white/5 text-slate-400 px-2 py-0.5 rounded-full">{col.items.length}</span>
              </div>
              <div className="space-y-2">
                {col.items.map(t => (
                  <div key={t.id} className={`glass rounded-2xl p-3 ${t.is_ai_generated ? 'border-l-2 border-violet-500' : ''}`}>
                    <div className="text-sm text-slate-300 mb-1">{t.title}</div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-full border ${
                        t.priority === 'high' ? 'bg-rose-500/15 text-rose-400 border-rose-500/30' :
                        t.priority === 'medium' ? 'bg-amber-500/15 text-amber-400 border-amber-500/30' :
                        'bg-slate-500/15 text-slate-400 border-slate-500/30'
                      }`}>{t.priority}</span>
                      {t.is_ai_generated && <span className="text-[10px] text-violet-400 flex items-center gap-0.5"><Sparkles size={8} /> AI</span>}
                    </div>
                  </div>
                ))}
                {col.items.length === 0 && <div className="glass rounded-2xl p-4 text-center text-xs text-slate-600">Nothing here</div>}
              </div>
            </div>
          ))}
        </div>

        <AnimatePresence>
          {showAddTask && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/70 z-50 flex items-end lg:items-center justify-center p-4"
              onClick={() => setShowAddTask(false)}>
              <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}
                className="glass rounded-2xl p-6 w-full max-w-lg space-y-4" onClick={e => e.stopPropagation()}>
                <div className="flex items-center justify-between">
                  <h3 className="syne text-lg font-bold text-white">Assign Task</h3>
                  <button onClick={() => setShowAddTask(false)} className="glass p-2 rounded-xl"><X size={14} className="text-slate-400" /></button>
                </div>
                {[
                  { key: 'title', label: 'Task Title', placeholder: 'e.g. Upload first draft' },
                  { key: 'description', label: 'Description', placeholder: 'Optional details' },
                  { key: 'due_date', label: 'Due Date', placeholder: '' },
                ].map(f => (
                  <div key={f.key}>
                    <label className="text-xs text-slate-500 mb-1 block">{f.label}</label>
                    <input type={f.key === 'due_date' ? 'datetime-local' : 'text'}
                      value={(newTask as any)[f.key]} onChange={e => setNewTask(p => ({ ...p, [f.key]: e.target.value }))}
                      placeholder={f.placeholder}
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500/50" />
                  </div>
                ))}
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">Priority</label>
                  <div className="flex gap-2">
                    {['low','medium','high'].map(p => (
                      <button key={p} onClick={() => setNewTask(prev => ({ ...prev, priority: p }))}
                        className={`flex-1 py-2 rounded-xl text-sm capitalize border transition-colors ${newTask.priority === p ? 'border-blue-500 bg-blue-500/20 text-blue-400' : 'border-white/10 text-slate-500'}`}>
                        {p}
                      </button>
                    ))}
                  </div>
                </div>
                <button onClick={addTask} className="gradient-blue glow-blue-sm w-full py-3 rounded-xl text-sm font-semibold text-white">Assign Task</button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  function renderTraining() {
    return (
      <div className="space-y-4 pb-24 lg:pb-6">
        <div className="flex items-center justify-between">
          <h2 className="syne text-xl font-bold text-white">Training Modules</h2>
          <button onClick={() => setShowAddModule(true)} className="gradient-blue glow-blue-sm px-4 py-2 rounded-xl text-sm font-semibold text-white flex items-center gap-2">
            <Plus size={14} /> Add Module
          </button>
        </div>
        {training.map(m => (
          <div key={m.id} className="glass glass-hover rounded-2xl p-4 flex items-center gap-4">
            <div className={`w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 ${m.is_completed ? 'gradient-blue' : 'bg-white/5'}`}>
              {m.is_completed
                ? <CheckCircle size={18} className="text-white" />
                : (() => {
                    const trMap: Record<string, React.ComponentType<any>> = {
                      brand_deals: Briefcase, content_creation: Video,
                      analytics: BarChart2, mindset: Lightbulb, platform_growth: TrendingUp,
                    };
                    const TrIc = trMap[m.category] || BookOpen;
                    return <TrIc size={18} className="text-slate-400" />;
                  })()
              }
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold text-white">{m.title}</div>
              <div className="flex items-center gap-3 mt-0.5 text-xs text-slate-500">
                <span className="flex items-center gap-1"><Clock size={10} /> {m.duration_minutes}min</span>
                <span className="capitalize">{m.difficulty}</span>
                <span className="text-blue-400">+{m.points}pts</span>
              </div>
            </div>
            <span className={`text-[10px] px-2 py-1 rounded-full flex-shrink-0 ${m.is_completed ? 'bg-emerald-500/15 text-emerald-400' : 'bg-slate-500/15 text-slate-400'}`}>
              {m.is_completed ? 'Completed' : 'Pending'}
            </span>
          </div>
        ))}
        <AnimatePresence>
          {showAddModule && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/70 z-50 flex items-end lg:items-center justify-center p-4"
              onClick={() => setShowAddModule(false)}>
              <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}
                className="glass rounded-2xl p-6 w-full max-w-lg space-y-4" onClick={e => e.stopPropagation()}>
                <div className="flex items-center justify-between">
                  <h3 className="syne text-lg font-bold text-white">New Training Module</h3>
                  <button onClick={() => setShowAddModule(false)} className="glass p-2 rounded-xl"><X size={14} className="text-slate-400" /></button>
                </div>
                {[
                  { key: 'title', label: 'Title', placeholder: 'Module title' },
                  { key: 'description', label: 'Description', placeholder: 'What will creators learn?' },
                  { key: 'duration_minutes', label: 'Duration (minutes)', placeholder: '15' },
                  { key: 'points', label: 'Points awarded', placeholder: '50' },
                ].map(f => (
                  <div key={f.key}>
                    <label className="text-xs text-slate-500 mb-1 block">{f.label}</label>
                    <input value={(newModule as any)[f.key]} onChange={e => setNewModule(p => ({ ...p, [f.key]: e.target.value }))}
                      placeholder={f.placeholder} type={['duration_minutes','points'].includes(f.key) ? 'number' : 'text'}
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500/50" />
                  </div>
                ))}
                <button onClick={addModule} className="gradient-blue glow-blue-sm w-full py-3 rounded-xl text-sm font-semibold text-white">Create Module</button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  function renderAnalytics() {
    return (
      <div className="space-y-6 pb-24 lg:pb-6">
        <h2 className="syne text-xl font-bold text-white">Analytics</h2>
        <div className="glass rounded-2xl p-5">
          <h3 className="syne text-sm font-bold text-white mb-4">Roster Follower Growth</h3>
          <ResponsiveContainer width="100%" height={200}>
            <AreaChart data={DEMO_ANALYTICS}>
              <defs>
                <linearGradient id="ig2" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#ec4899" stopOpacity={0.3} />
                  <stop offset="100%" stopColor="#ec4899" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="tt2" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.3} />
                  <stop offset="100%" stopColor="#3b82f6" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
              <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={v => fmt(v)} />
              <Tooltip contentStyle={{ background: '#0f1729', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 12, color: '#f1f5f9' }} formatter={(v: any) => fmt(v)} />
              <Area type="monotone" dataKey="ig_followers" name="Instagram" stroke="#ec4899" fill="url(#ig2)" strokeWidth={2} />
              <Area type="monotone" dataKey="tt_followers" name="TikTok" stroke="#3b82f6" fill="url(#tt2)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {[
            { label: 'Total Roster Followers', value: fmt((84200+129000)+(52800+78000)+(31500+45000)+(18900+95000)), color: 'text-blue-400', icon: Users },
            { label: 'Avg Brand Score', value: '61.75', color: 'text-violet-400', icon: Star },
            { label: 'Active Deals', value: activeDeals.toString(), color: 'text-emerald-400', icon: Briefcase },
            { label: 'Total Deal Value', value: fmtGBP(totalRevenue), color: 'text-amber-400', icon: DollarSign },
          ].map(s => (
            <div key={s.label} className="glass glass-hover rounded-2xl p-4">
              <div className={`mb-2 ${s.color}`}><s.icon size={18} /></div>
              <div className={`syne text-xl font-bold ${s.color}`}>{s.value}</div>
              <div className="text-xs text-slate-500 mt-1">{s.label}</div>
            </div>
          ))}
        </div>
        <div className="glass rounded-2xl p-5">
          <h3 className="syne text-sm font-bold text-white mb-4">Monthly Deal Revenue</h3>
          <ResponsiveContainer width="100%" height={160}>
            <BarChart data={DEMO_EARNINGS.map(e => ({ month: e.date.slice(0,7), amount: e.amount, name: e.brand_name }))}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
              <XAxis dataKey="month" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={v => `£${v}`} />
              <Tooltip contentStyle={{ background: '#0f1729', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 12, color: '#f1f5f9' }} formatter={(v: any) => [`£${v}`, 'Revenue']} />
              <Bar dataKey="amount" fill="#3b82f6" radius={[4,4,0,0]} />
            </BarChart>
          </ResponsiveContainer>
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
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-pink-500 to-rose-600 flex items-center justify-center text-xs font-bold text-white">M</div>
            <div>
              <div className="text-sm font-semibold text-white">Maya Thompson</div>
              <div className="text-xs text-emerald-400">● Active recently</div>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-3" style={{ maxHeight: 400 }}>
            {messages.length === 0 && <div className="text-center text-slate-600 text-sm mt-8">Send a message to Maya</div>}
            {messages.map(msg => (
              <div key={msg.id} className={`flex ${msg.sender_id === user.id ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-xs px-4 py-2.5 rounded-2xl text-sm ${msg.sender_id === user.id ? 'gradient-blue text-white' : 'glass text-slate-300'}`}>
                  {msg.body}
                </div>
              </div>
            ))}
          </div>
          <div className="p-3 border-t border-white/5 flex gap-2">
            <input value={msgInput} onChange={e => setMsgInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && sendMessage()}
              placeholder="Message Maya..."
              className="flex-1 bg-white/5 border border-white/10 rounded-xl px-4 py-2 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500/50" />
            <button onClick={sendMessage} disabled={!msgInput.trim()} className="gradient-blue p-2.5 rounded-xl disabled:opacity-40">
              <Send size={14} className="text-white" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  function renderSettings() {
    return (
      <div className="space-y-5 pb-24 lg:pb-6">
        <h2 className="syne text-xl font-bold text-white">Settings</h2>
        <div className="glass rounded-2xl p-5 text-center">
          <div className="w-16 h-16 rounded-full bg-gradient-to-br from-blue-500 to-violet-600 flex items-center justify-center text-2xl font-bold text-white syne mx-auto mb-3">
            {user.full_name.charAt(0)}
          </div>
          <div className="syne text-lg font-bold text-white">{user.full_name}</div>
          <div className="text-slate-500 text-sm">@{user.username}</div>
          <div className="mt-2">
            <span className="text-xs bg-blue-500/15 text-blue-400 border border-blue-500/30 px-2 py-0.5 rounded-full">{user.access_level}</span>
          </div>
        </div>
        <div className="glass rounded-2xl p-5">
          <h3 className="syne text-sm font-bold text-white mb-4">Account Details</h3>
          <div className="space-y-2">
            {[
              { label: 'Email', value: user.email },
              { label: 'Role', value: user.role },
              { label: 'Access Level', value: user.access_level },
            ].map(s => (
              <div key={s.label} className="flex items-center justify-between py-2.5 border-b border-white/5 last:border-0">
                <span className="text-xs text-slate-500">{s.label}</span>
                <span className="text-sm text-slate-300 capitalize">{s.value}</span>
              </div>
            ))}
          </div>
        </div>
        <button onClick={onLogout}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border border-rose-500/30 text-rose-400 text-sm font-semibold hover:bg-rose-500/10 transition-colors">
          <LogOut size={14} /> Sign Out
        </button>
      </div>
    );
  }

  const TAB_CONTENT: Record<Tab, () => React.ReactNode> = {
    overview: renderOverview,
    roster: renderRoster,
    deals: renderDeals,
    pipeline: renderPipeline,
    pitch: renderPitch,
    ai: renderAI,
    tasks: renderTasks,
    training: renderTraining,
    analytics: renderAnalytics,
    messages: renderMessages,
    settings: renderSettings,
  };

  /* ── Layout ─────────────────────────────────────────────────── */
  return (
    <div className="min-h-screen flex" style={{ background: '#060912' }}>
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex flex-col w-60 border-r border-white/5 glass p-4 gap-1 fixed inset-y-0 left-0 z-20 overflow-y-auto">
        <div className="px-3 py-4 mb-2">
          <div className="syne text-xl font-bold text-white">Signal<span className="text-blue-400">.</span></div>
          <div className="text-xs text-slate-600 mt-0.5">Agency HQ</div>
        </div>
        {NAV_TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-all text-left ${tab === t.id ? 'gradient-blue text-white font-semibold glow-blue-sm' : 'text-slate-400 hover:text-white hover:bg-white/5'}`}>
            <t.icon size={16} />
            {t.label}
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
          <div className="hidden lg:block syne text-base font-semibold text-white capitalize">{NAV_TABS.find(t => t.id === tab)?.label}</div>
          <div className="lg:hidden flex-1 text-center syne font-semibold text-white capitalize">{NAV_TABS.find(t => t.id === tab)?.mobileLabel}</div>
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
          <div className="flex overflow-x-auto">
            {NAV_TABS.slice(0, 8).map(t => (
              <button key={t.id} onClick={() => setTab(t.id)}
                className={`flex-shrink-0 flex flex-col items-center gap-0.5 px-3 pt-2 pb-3 min-w-[60px] text-[10px] transition-colors ${tab === t.id ? 'text-blue-400' : 'text-slate-600'}`}>
                <t.icon size={18} />
                {t.mobileLabel}
              </button>
            ))}
          </div>
        </nav>
      </div>
    </div>
  );
}
