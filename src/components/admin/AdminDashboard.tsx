import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, PieChart, Pie, Cell,
} from 'recharts';
import { motion, AnimatePresence } from 'motion/react';
import {
  LayoutDashboard, Users, Briefcase, CheckCircle2, BarChart2, BookOpen,
  MessageCircle, Settings, Bell, LogOut, Sparkles, Plus, X, Send,
  TrendingUp, DollarSign, Star, Clock, ChevronRight, Instagram,
  Zap, Trophy, Upload, CheckCircle, ArrowUpRight, Filter, Search,
  Edit2, Trash2, MoreHorizontal, Eye, Camera, UserPlus,
} from 'lucide-react';
import {
  Profile, InfluencerProfile, Deal, Task, AppNotification, Message, TrainingModule,
} from '../../types';
import {
  DEMO_INFLUENCER, DEMO_DEALS, DEMO_TASKS, DEMO_NOTIFICATIONS,
  DEMO_TRAINING_MODULES, DEMO_ANALYTICS, DEMO_EARNINGS, DEMO_INFLUENCERS_ROSTER,
} from '../../data/demoSeed';
import { supabase } from '../../lib/supabaseClient';
import { cn } from '../../lib/utils';

/* ── TikTok icon ─────────────────────────────────────────────── */
const TikTokIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor">
    <path d="M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-2.88 2.5 2.89 2.89 0 01-2.89-2.89 2.89 2.89 0 012.89-2.89c.28 0 .54.04.79.1V9.01a6.27 6.27 0 00-.79-.05 6.34 6.34 0 00-6.34 6.34 6.34 6.34 0 006.34 6.34 6.34 6.34 0 006.33-6.34V8.89a8.18 8.18 0 004.78 1.52V7.01a4.85 4.85 0 01-1.01-.32z" />
  </svg>
);

/* ── Types ───────────────────────────────────────────────────── */
interface Props { user: Profile; onLogout: () => void; }

type Tab = 'overview' | 'roster' | 'deals' | 'tasks' | 'training' | 'analytics' | 'messages' | 'settings';

interface RosterInfluencer {
  id: string;
  full_name: string;
  niche: string;
  location: string;
  instagram_handle: string;
  instagram_followers: number;
  tiktok_handle: string;
  tiktok_followers: number;
  status: string;
  score: number;
}

const NAV_TABS: Array<{ id: Tab; label: string; icon: React.ComponentType<any>; mobileLabel: string }> = [
  { id: 'overview',  label: 'Overview',  icon: LayoutDashboard, mobileLabel: 'Home' },
  { id: 'roster',    label: 'Roster',    icon: Users,           mobileLabel: 'Team' },
  { id: 'deals',     label: 'Deals',     icon: Briefcase,       mobileLabel: 'Deals' },
  { id: 'tasks',     label: 'Tasks',     icon: CheckCircle2,    mobileLabel: 'Tasks' },
  { id: 'training',  label: 'Training',  icon: BookOpen,        mobileLabel: 'Train' },
  { id: 'analytics', label: 'Analytics', icon: BarChart2,       mobileLabel: 'Stats' },
  { id: 'messages',  label: 'Messages',  icon: MessageCircle,   mobileLabel: 'Chat' },
  { id: 'settings',  label: 'Settings',  icon: Settings,        mobileLabel: 'More' },
];

const statusColors: Record<string, string> = {
  active: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  lead: 'bg-blue-100 text-blue-700 border-blue-200',
  negotiating: 'bg-amber-100 text-amber-700 border-amber-200',
  paused: 'bg-slate-100 text-slate-600 border-slate-200',
};
const campaignColors: Record<string, string> = {
  draft: 'bg-slate-100 text-slate-600',
  assigned: 'bg-blue-100 text-blue-700',
  in_progress: 'bg-violet-100 text-violet-700',
  submitted: 'bg-indigo-100 text-indigo-700',
  completed: 'bg-emerald-100 text-emerald-700',
};
const priorityColors: Record<string, string> = {
  high: 'bg-rose-100 text-rose-600 border-rose-200',
  medium: 'bg-amber-100 text-amber-600 border-amber-200',
  low: 'bg-slate-100 text-slate-500 border-slate-200',
};
const payColors: Record<string, string> = {
  paid: 'bg-emerald-100 text-emerald-700',
  pending: 'bg-amber-100 text-amber-700',
  partial: 'bg-blue-100 text-blue-700',
};

function readLocal<T>(key: string, fb: T): T {
  try { const r = localStorage.getItem(key); return r ? (JSON.parse(r) as T) : fb; } catch { return fb; }
}

const fmt = (n: number) => n >= 1000 ? `${(n / 1000).toFixed(1)}K` : String(n);
const fmtGBP = (n: number) => `£${n.toLocaleString('en-GB')}`;

const LK = {
  roster:   'signal_admin_roster',
  deals:    'signal_admin_deals',
  tasks:    'signal_admin_tasks',
  notifs:   'signal_admin_notifs',
  messages: 'signal_admin_messages',
  training: 'signal_admin_training',
};

const PIE_COLORS = ['#10B981', '#6366F1', '#F59E0B', '#3B82F6', '#EC4899'];

/* ═══════════════════════════════════════════════════════════════
   MAIN COMPONENT
═══════════════════════════════════════════════════════════════ */
export default function AdminDashboard({ user, onLogout }: Props) {
  /* ── Core state ─────────────────────────────────────────────── */
  const [tab, setTab] = useState<Tab>('overview');
  const [roster, setRoster] = useState<RosterInfluencer[]>([]);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [notifs, setNotifs] = useState<AppNotification[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [training, setTraining] = useState<TrainingModule[]>(DEMO_TRAINING_MODULES);

  /* ── UI state ───────────────────────────────────────────────── */
  const [showAddInfluencer, setShowAddInfluencer] = useState(false);
  const [showAddDeal, setShowAddDeal] = useState(false);
  const [showAddTask, setShowAddTask] = useState(false);
  const [showAddModule, setShowAddModule] = useState(false);
  const [searchRoster, setSearchRoster] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [selectedInfluencer, setSelectedInfluencer] = useState<RosterInfluencer | null>(null);
  const [msgBody, setMsgBody] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiOutput, setAiOutput] = useState('');

  /* ── Form state: add influencer ─────────────────────────────── */
  const [newInfName, setNewInfName] = useState('');
  const [newInfNiche, setNewInfNiche] = useState('');
  const [newInfLocation, setNewInfLocation] = useState('');
  const [newInfIg, setNewInfIg] = useState('');
  const [newInfTt, setNewInfTt] = useState('');

  /* ── Form state: add deal ───────────────────────────────────── */
  const [newDealBrand, setNewDealBrand] = useState('');
  const [newDealPlatform, setNewDealPlatform] = useState('');
  const [newDealAmount, setNewDealAmount] = useState('');
  const [newDealDeliverables, setNewDealDeliverables] = useState('');
  const [newDealDeadline, setNewDealDeadline] = useState('');
  const [newDealInfluencer, setNewDealInfluencer] = useState('');
  const [newDealNotes, setNewDealNotes] = useState('');

  /* ── Form state: add task ───────────────────────────────────── */
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDesc, setNewTaskDesc] = useState('');
  const [newTaskPriority, setNewTaskPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [newTaskDue, setNewTaskDue] = useState('');
  const [newTaskInfluencer, setNewTaskInfluencer] = useState('');

  /* ── Form state: add training module ─────────────────────────── */
  const [newModTitle, setNewModTitle] = useState('');
  const [newModDesc, setNewModDesc] = useState('');
  const [newModCategory, setNewModCategory] = useState('content_creation');
  const [newModType, setNewModType] = useState('video');
  const [newModDuration, setNewModDuration] = useState('15');
  const [newModPoints, setNewModPoints] = useState('50');

  const chatBottomRef = useRef<HTMLDivElement>(null);
  const unread = useMemo(() => notifs.filter((n) => !n.is_read).length, [notifs]);
  const unreadMsg = useMemo(() => messages.filter((m) => m.sender_id !== user.id && !m.is_read).length, [messages, user.id]);

  /* ── Bootstrap ──────────────────────────────────────────────── */
  useEffect(() => {
    const seedRoster: RosterInfluencer[] = [
      {
        id: 'inf-1', full_name: DEMO_INFLUENCER.full_name, niche: DEMO_INFLUENCER.niche,
        location: DEMO_INFLUENCER.location, instagram_handle: DEMO_INFLUENCER.instagram_handle,
        instagram_followers: DEMO_INFLUENCER.instagram_followers, tiktok_handle: DEMO_INFLUENCER.tiktok_handle,
        tiktok_followers: DEMO_INFLUENCER.tiktok_followers, status: 'active', score: 74,
      },
      ...DEMO_INFLUENCERS_ROSTER,
    ];
    const seedDeals: Deal[] = DEMO_DEALS.map((d, i) => ({
      id: `deal-${i + 1}`, influencer_id: 'inf-1',
      brand_name: d.brand_name, platform: d.platform, deliverables: d.deliverables,
      deadline: d.deadline, amount: d.amount, payment_status: d.payment_status as any,
      campaign_status: d.campaign_status as any, notes: d.notes, proof_required: d.proof_required,
    }));
    const seedTasks: Task[] = DEMO_TASKS.map((t, i) => ({
      id: `task-${i + 1}`, assigned_to: 'inf-1', assigned_by: user.id,
      related_deal_id: 'deal-1', title: t.title, description: t.description,
      due_date: t.due_date, priority: t.priority as any, status: t.status as any,
      requires_proof: t.requires_proof, completed_at: null,
    }));
    const seedNotifs: AppNotification[] = DEMO_NOTIFICATIONS.map((n, i) => ({
      id: `notif-${i + 1}`, user_id: user.id, title: n.title, message: n.message,
      type: n.type as any, is_read: false, related_entity_type: null,
      related_entity_id: null, created_at: new Date().toISOString(),
    }));
    const seedMessages: Message[] = [
      { id: 'msg-1', sender_id: 'inf-maya', recipient_id: user.id, body: 'First draft will be uploaded tomorrow morning 🙏', is_read: false, created_at: new Date(Date.now() - 3600000).toISOString() },
      { id: 'msg-2', sender_id: 'inf-maya', recipient_id: user.id, body: 'Can you clarify the colour grading direction for the Luma Skin reel?', is_read: true, created_at: new Date(Date.now() - 7200000).toISOString() },
    ];

    setRoster(readLocal(LK.roster, seedRoster));
    setDeals(readLocal(LK.deals, seedDeals));
    setTasks(readLocal(LK.tasks, seedTasks));
    setNotifs(readLocal(LK.notifs, seedNotifs));
    setMessages(readLocal(LK.messages, seedMessages));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.id]);

  useEffect(() => { localStorage.setItem(LK.roster, JSON.stringify(roster)); }, [roster]);
  useEffect(() => { localStorage.setItem(LK.deals, JSON.stringify(deals)); }, [deals]);
  useEffect(() => { localStorage.setItem(LK.tasks, JSON.stringify(tasks)); }, [tasks]);
  useEffect(() => { localStorage.setItem(LK.notifs, JSON.stringify(notifs)); }, [notifs]);
  useEffect(() => { localStorage.setItem(LK.messages, JSON.stringify(messages)); }, [messages]);

  useEffect(() => {
    if (tab === 'messages') setTimeout(() => chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
  }, [tab, messages]);

  /* ── Actions ─────────────────────────────────────────────────── */
  const pushNotif = useCallback((title: string, message: string, type: 'info' | 'success' | 'warning' = 'info') => {
    setNotifs((prev) => [{ id: `notif-${Date.now()}`, user_id: user.id, title, message, type, is_read: false, related_entity_type: null, related_entity_id: null, created_at: new Date().toISOString() }, ...prev]);
  }, [user.id]);

  const addInfluencer = useCallback(() => {
    if (!newInfName.trim()) return;
    const entry: RosterInfluencer = {
      id: `inf-${Date.now()}`, full_name: newInfName, niche: newInfNiche || 'Lifestyle',
      location: newInfLocation || 'UK', instagram_handle: newInfIg || '@handle',
      instagram_followers: 0, tiktok_handle: newInfTt || '@handle', tiktok_followers: 0,
      status: 'lead', score: 20,
    };
    setRoster((p) => [entry, ...p]);
    pushNotif('Influencer added ✅', `${newInfName} has been added to your roster.`, 'success');
    setNewInfName(''); setNewInfNiche(''); setNewInfLocation(''); setNewInfIg(''); setNewInfTt('');
    setShowAddInfluencer(false);
  }, [newInfName, newInfNiche, newInfLocation, newInfIg, newInfTt, pushNotif]);

  const addDeal = useCallback(() => {
    if (!newDealBrand.trim() || !newDealPlatform.trim()) return;
    const deal: Deal = {
      id: `deal-${Date.now()}`, influencer_id: newDealInfluencer || roster[0]?.id || null,
      brand_name: newDealBrand, platform: newDealPlatform,
      deliverables: newDealDeliverables || 'To be confirmed', deadline: newDealDeadline || null,
      amount: parseFloat(newDealAmount) || 0, payment_status: 'pending',
      campaign_status: 'draft', notes: newDealNotes || null, proof_required: true,
    };
    setDeals((p) => [deal, ...p]);
    pushNotif('Deal created 🤝', `${newDealBrand} deal has been created.`, 'success');
    setNewDealBrand(''); setNewDealPlatform(''); setNewDealAmount(''); setNewDealDeliverables('');
    setNewDealDeadline(''); setNewDealInfluencer(''); setNewDealNotes('');
    setShowAddDeal(false);
  }, [newDealBrand, newDealPlatform, newDealAmount, newDealDeliverables, newDealDeadline, newDealInfluencer, newDealNotes, roster, pushNotif]);

  const addTask = useCallback(() => {
    if (!newTaskTitle.trim()) return;
    const task: Task = {
      id: `task-${Date.now()}`, assigned_to: newTaskInfluencer || roster[0]?.id || 'unassigned',
      assigned_by: user.id, related_deal_id: deals[0]?.id || null,
      title: newTaskTitle, description: newTaskDesc || '',
      due_date: newTaskDue || null, priority: newTaskPriority, status: 'todo',
      requires_proof: false, completed_at: null,
    };
    setTasks((p) => [task, ...p]);
    pushNotif('Task assigned 📋', `"${newTaskTitle}" assigned.`, 'success');
    setNewTaskTitle(''); setNewTaskDesc(''); setNewTaskDue(''); setNewTaskInfluencer('');
    setShowAddTask(false);
  }, [newTaskTitle, newTaskDesc, newTaskDue, newTaskInfluencer, newTaskPriority, roster, deals, user.id, pushNotif]);

  const addModule = useCallback(() => {
    if (!newModTitle.trim()) return;
    const mod: TrainingModule = {
      id: `mod-${Date.now()}`, title: newModTitle, description: newModDesc,
      category: newModCategory as any, duration_minutes: parseInt(newModDuration) || 15,
      difficulty: 'intermediate', emoji: '📚', content_type: newModType as any,
      is_completed: false, completed_at: null, points: parseInt(newModPoints) || 50,
      order_index: training.length + 1,
    };
    setTraining((p) => [...p, mod]);
    pushNotif('Module created 📚', `"${newModTitle}" module added.`, 'success');
    setNewModTitle(''); setNewModDesc('');
    setShowAddModule(false);
  }, [newModTitle, newModDesc, newModCategory, newModType, newModDuration, newModPoints, training.length, pushNotif]);

  const toggleTask = useCallback((id: string) => {
    setTasks((p) => p.map((t) =>
      t.id !== id ? t : { ...t, status: t.status === 'done' ? 'todo' : 'done', completed_at: t.status === 'done' ? null : new Date().toISOString() }
    ));
  }, []);

  const updateDealStatus = useCallback((id: string, status: string) => {
    setDeals((p) => p.map((d) => d.id !== id ? d : { ...d, campaign_status: status as any }));
  }, []);

  const sendMessage = useCallback(() => {
    if (!msgBody.trim()) return;
    const m: Message = { id: `msg-${Date.now()}`, sender_id: user.id, recipient_id: 'inf-maya', body: msgBody, is_read: false, created_at: new Date().toISOString() };
    setMessages((p) => [...p, m]);
    setMsgBody('');
    setTimeout(() => chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
  }, [msgBody, user.id]);

  const markAllRead = useCallback(() => {
    setNotifs((p) => p.map((n) => ({ ...n, is_read: true })));
  }, []);

  const generateAiAnalysis = useCallback(async () => {
    setAiLoading(true);
    const analyses = [
      `📊 **Roster Analysis**\n\nMaya Thompson is your top performer at 74 score — she's 11 points from Established tier. Priority action: assign the "TikTok Growth Masterclass" module to push her score up.\n\nJordan Blake (72) is close behind. Recommend scheduling 2 more brand deals this month.\n\nZara Ahmed (58) needs task completion improvement — she has 3 overdue tasks. Consider a check-in message.`,
      `💰 **Revenue Forecast**\n\nBased on current deal pipeline: £4,200 expected this month. With Jordan Blake's pending negotiation, that could reach £6,800.\n\nRecommend closing the Veloura Active deal before the 12th to hit monthly targets.\n\nMaya's engagement rate of 5.3% positions her for premium deals — brands in beauty/lifestyle typically pay £1,500–3,000 per reel at her level.`,
      `🎯 **Brand Deal Recommendations**\n\nFor Maya Thompson: Skincare, sustainable fashion, and lifestyle apps are ideal. Avoid tech and gaming — category mismatch hurts engagement.\n\nFor Jordan Blake: Protein supplements, activewear, fitness apps. High-conversion category for his audience.\n\nFor Liam Carter: Tech gadgets, gaming peripherals, software tools. Despite smaller IG, his TikTok reach (95K) makes him strong for tech brands.`,
      `📈 **Growth Opportunities**\n\n1. Maya's TikTok grew 11K last month — capitalise with a 3× posting push this week\n2. Jordan's Instagram is underperforming vs TikTok — suggest IG reels strategy session\n3. Zara's location (Birmingham) opens UK regional brand deals — source local campaigns\n4. Liam's gaming niche has low competition — push for exclusive gaming peripheral partnerships`,
    ];
    await new Promise((r) => setTimeout(r, 2000));
    setAiOutput(analyses[Math.floor(Math.random() * analyses.length)]);
    setAiLoading(false);
  }, []);

  /* ── Derived stats ─────────────────────────────────────────── */
  const totalRevenue = DEMO_EARNINGS.filter((e) => e.status === 'paid').reduce((s, e) => s + e.amount, 0);
  const pendingRevenue = DEMO_EARNINGS.filter((e) => e.status !== 'paid').reduce((s, e) => s + e.amount, 0);
  const openTasks = tasks.filter((t) => t.status !== 'done').length;
  const activeDeals = deals.filter((d) => !['completed', 'draft'].includes(d.campaign_status)).length;

  const filteredRoster = useMemo(() => {
    return roster.filter((inf) => {
      const matchSearch = inf.full_name.toLowerCase().includes(searchRoster.toLowerCase()) ||
        inf.niche.toLowerCase().includes(searchRoster.toLowerCase());
      const matchStatus = filterStatus === 'all' || inf.status === filterStatus;
      return matchSearch && matchStatus;
    });
  }, [roster, searchRoster, filterStatus]);

  const dealsByStatus = useMemo(() => {
    const counts: Record<string, number> = { draft: 0, assigned: 0, in_progress: 0, submitted: 0, completed: 0 };
    deals.forEach((d) => { counts[d.campaign_status] = (counts[d.campaign_status] || 0) + 1; });
    return Object.entries(counts).map(([name, value]) => ({ name: name.replace('_', ' '), value }));
  }, [deals]);

  const scoreColor = (s: number) =>
    s >= 80 ? 'text-emerald-600 bg-emerald-50 border-emerald-200' :
    s >= 60 ? 'text-violet-600 bg-violet-50 border-violet-200' :
    s >= 40 ? 'text-amber-600 bg-amber-50 border-amber-200' :
    'text-slate-600 bg-slate-50 border-slate-200';

  /* ═══════════════════════════════════════════════════════════
     RENDER
  ═══════════════════════════════════════════════════════════ */
  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* ── Desktop Sidebar ─────────────────────────────────────── */}
      <aside className="hidden md:flex md:flex-col w-64 shrink-0 bg-[#0A0F1E] border-r border-white/5 fixed h-full z-30">
        <div className="p-5 border-b border-white/5">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-blue-600 flex items-center justify-center font-black text-white shadow-lg shadow-indigo-500/30">
              S
            </div>
            <div>
              <div className="text-white font-bold text-sm">Signal Agency</div>
              <div className="text-white/35 text-[10px] tracking-widest uppercase">Admin Console</div>
            </div>
          </div>
        </div>

        <div className="p-4 border-b border-white/5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-indigo-400 to-blue-400 flex items-center justify-center font-bold text-white text-sm shadow-lg">
              {user.full_name.charAt(0)}
            </div>
            <div className="min-w-0">
              <div className="text-white text-sm font-semibold truncate">{user.full_name}</div>
              <div className={cn('text-[11px] font-semibold px-2 py-0.5 rounded-full inline-block mt-0.5', user.access_level === 'owner' ? 'bg-amber-900/40 text-amber-300' : 'bg-blue-900/40 text-blue-300')}>
                {user.access_level === 'owner' ? '👑 Owner' : '⚡ Admin'}
              </div>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-0.5 overflow-y-auto">
          {NAV_TABS.map((t) => {
            const Icon = t.icon;
            const badge = t.id === 'messages' ? unreadMsg : t.id === 'overview' ? unread : 0;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={cn(
                  'w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150',
                  tab === t.id
                    ? 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-lg shadow-indigo-500/20'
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

      {/* ── Main ─────────────────────────────────────────────────── */}
      <div className="flex-1 md:ml-64 flex flex-col min-h-screen">
        {/* Mobile top bar */}
        <header className="md:hidden sticky top-0 z-20 bg-white border-b border-slate-100 px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500 to-blue-600 flex items-center justify-center font-black text-white text-xs">S</div>
            <span className="font-bold text-slate-900 text-sm">Signal Admin</span>
          </div>
          <div className="flex gap-2">
            <button onClick={() => setTab('overview')} className="relative p-2 rounded-xl hover:bg-slate-100">
              <Bell className="w-5 h-5 text-slate-600" />
              {unread > 0 && <span className="absolute top-1 right-1 w-2 h-2 bg-rose-500 rounded-full" />}
            </button>
            <button onClick={onLogout} className="p-2 rounded-xl hover:bg-slate-100">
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
              {/* ══════════════════════ OVERVIEW ══════════════════════ */}
              {tab === 'overview' && (
                <div className="space-y-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h1 className="text-xl font-black">Command Centre</h1>
                      <p className="text-slate-500 text-sm mt-0.5">Good to see you, {user.full_name.split(' ')[0]}</p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => { setTab('roster'); setShowAddInfluencer(true); }}
                        className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-3 py-2 rounded-xl transition"
                      >
                        <UserPlus className="w-3.5 h-3.5" /> Add Creator
                      </button>
                      <button
                        onClick={() => { setTab('deals'); setShowAddDeal(true); }}
                        className="flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold px-3 py-2 rounded-xl transition"
                      >
                        <Plus className="w-3.5 h-3.5" /> New Deal
                      </button>
                    </div>
                  </div>

                  {/* Revenue banner */}
                  <div className="rounded-3xl bg-gradient-to-br from-indigo-600 via-blue-600 to-indigo-700 p-6 text-white relative overflow-hidden shadow-xl shadow-indigo-200">
                    <div className="absolute inset-0 overflow-hidden">
                      <div className="absolute -top-20 -right-20 w-64 h-64 bg-white/10 rounded-full blur-3xl" />
                    </div>
                    <div className="relative z-10 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-indigo-200 text-sm font-medium">Total Revenue</p>
                        <p className="text-4xl font-black mt-1">{fmtGBP(totalRevenue + pendingRevenue)}</p>
                        <div className="flex items-center gap-4 mt-3">
                          <div>
                            <p className="text-xs text-indigo-200">Paid out</p>
                            <p className="font-black text-lg">{fmtGBP(totalRevenue)}</p>
                          </div>
                          <div className="w-px h-8 bg-white/20" />
                          <div>
                            <p className="text-xs text-indigo-200">Pending</p>
                            <p className="font-black text-lg">{fmtGBP(pendingRevenue)}</p>
                          </div>
                        </div>
                      </div>
                      <div className="text-6xl font-black opacity-10 shrink-0">£</div>
                    </div>
                  </div>

                  {/* Stats grid */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    {[
                      { label: 'Creators', value: roster.length, icon: Users, color: 'text-indigo-500', bg: 'bg-indigo-50', action: () => setTab('roster') },
                      { label: 'Active Deals', value: activeDeals, icon: Briefcase, color: 'text-violet-500', bg: 'bg-violet-50', action: () => setTab('deals') },
                      { label: 'Open Tasks', value: openTasks, icon: CheckCircle2, color: 'text-amber-500', bg: 'bg-amber-50', action: () => setTab('tasks') },
                      { label: 'Unread Alerts', value: unread, icon: Bell, color: 'text-rose-500', bg: 'bg-rose-50', action: markAllRead },
                    ].map((s, i) => (
                      <motion.button
                        key={s.label}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.06 }}
                        onClick={s.action}
                        className="rounded-2xl bg-white border border-slate-100 shadow-sm p-4 text-left hover:shadow-md transition-all duration-200"
                      >
                        <div className={cn('w-8 h-8 rounded-xl flex items-center justify-center mb-3', s.bg)}>
                          <s.icon className={cn('w-4 h-4', s.color)} />
                        </div>
                        <div className="text-2xl font-black text-slate-900">{s.value}</div>
                        <div className="text-xs text-slate-500 mt-0.5">{s.label}</div>
                      </motion.button>
                    ))}
                  </div>

                  {/* AI Analysis + recent notifications */}
                  <div className="grid gap-4 md:grid-cols-2">
                    {/* AI */}
                    <div className="rounded-3xl bg-gradient-to-br from-slate-900 to-slate-800 p-5 text-white">
                      <div className="flex items-center gap-3 mb-4">
                        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-500 flex items-center justify-center">
                          <Sparkles className="w-4 h-4" />
                        </div>
                        <div>
                          <h3 className="font-bold text-sm">AI Agency Insights</h3>
                          <p className="text-white/50 text-xs">Gemini-powered analysis</p>
                        </div>
                      </div>
                      <AnimatePresence>
                        {aiOutput && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            className="mb-4 rounded-2xl bg-white/10 border border-white/10 p-4 text-sm text-white/85 leading-relaxed whitespace-pre-line max-h-40 overflow-y-auto"
                          >
                            {aiOutput}
                          </motion.div>
                        )}
                      </AnimatePresence>
                      <button
                        onClick={generateAiAnalysis}
                        disabled={aiLoading}
                        className="flex items-center gap-2 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white text-sm font-semibold px-4 py-2.5 rounded-xl transition disabled:opacity-60"
                      >
                        {aiLoading ? (
                          <>
                            <div className="flex gap-0.5">
                              {[0, 1, 2].map((i) => <div key={i} className="w-1.5 h-1.5 rounded-full bg-white/70 animate-bounce" style={{ animationDelay: `${i * 0.15}s` }} />)}
                            </div>
                            Analysing roster...
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-4 h-4" />
                            {aiOutput ? 'Refresh Analysis' : 'Generate AI Insights'}
                          </>
                        )}
                      </button>
                    </div>

                    {/* Notifications */}
                    <div className="rounded-3xl bg-white border border-slate-100 shadow-sm p-5">
                      <div className="flex items-center justify-between mb-4">
                        <h3 className="font-bold text-sm">Recent Alerts</h3>
                        {unread > 0 && (
                          <button onClick={markAllRead} className="text-xs font-semibold text-indigo-600 hover:text-indigo-700">
                            Mark all read
                          </button>
                        )}
                      </div>
                      <div className="space-y-2">
                        {notifs.slice(0, 4).map((n) => (
                          <div key={n.id} className={cn('flex gap-3 p-3 rounded-2xl transition', n.is_read ? 'bg-slate-50' : 'bg-indigo-50 border border-indigo-100')}>
                            <div className={cn('w-2 h-2 rounded-full mt-1.5 shrink-0', n.type === 'success' ? 'bg-emerald-500' : n.type === 'warning' ? 'bg-amber-500' : 'bg-indigo-500')} />
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-semibold text-slate-800">{n.title}</p>
                              <p className="text-xs text-slate-500 mt-0.5 truncate">{n.message}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Recent activity */}
                  <div className="rounded-3xl bg-white border border-slate-100 shadow-sm p-5">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="font-bold text-sm">Deal Pipeline</h3>
                      <button onClick={() => setTab('deals')} className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 flex items-center gap-1">
                        Manage <ChevronRight className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="space-y-2">
                      {deals.slice(0, 4).map((d) => (
                        <div key={d.id} className="flex items-center gap-3 p-3 rounded-2xl bg-slate-50">
                          <div className="w-10 h-10 rounded-2xl bg-indigo-100 flex items-center justify-center font-bold text-indigo-700 text-sm shrink-0">
                            {d.brand_name.charAt(0)}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-slate-900">{d.brand_name}</p>
                            <p className="text-xs text-slate-500 truncate">{d.platform}</p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-sm font-black text-slate-900">{fmtGBP(d.amount)}</p>
                            <span className={cn('text-[10px] font-bold px-1.5 py-0.5 rounded-lg capitalize', campaignColors[d.campaign_status])}>
                              {d.campaign_status.replace('_', ' ')}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* ══════════════════════ ROSTER ══════════════════════ */}
              {tab === 'roster' && (
                <div className="space-y-5">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div>
                      <h1 className="text-xl font-black">Creator Roster</h1>
                      <p className="text-slate-500 text-sm mt-0.5">{roster.length} creators managed</p>
                    </div>
                    <button
                      onClick={() => setShowAddInfluencer(true)}
                      className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold px-4 py-2.5 rounded-2xl transition shadow-lg shadow-indigo-100"
                    >
                      <UserPlus className="w-4 h-4" /> Add Creator
                    </button>
                  </div>

                  {/* Search + filter */}
                  <div className="flex gap-3 flex-wrap">
                    <div className="relative flex-1 min-w-[180px]">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input
                        className="w-full rounded-2xl border border-slate-200 bg-white pl-9 pr-4 py-2.5 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-50 transition"
                        placeholder="Search creators..."
                        value={searchRoster}
                        onChange={(e) => setSearchRoster(e.target.value)}
                      />
                    </div>
                    <select
                      className="rounded-2xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-400 transition"
                      value={filterStatus}
                      onChange={(e) => setFilterStatus(e.target.value)}
                    >
                      <option value="all">All status</option>
                      <option value="active">Active</option>
                      <option value="lead">Lead</option>
                      <option value="negotiating">Negotiating</option>
                      <option value="paused">Paused</option>
                    </select>
                  </div>

                  {/* Add influencer form */}
                  <AnimatePresence>
                    {showAddInfluencer && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="rounded-3xl bg-indigo-50 border border-indigo-200 p-5"
                      >
                        <div className="flex items-center justify-between mb-4">
                          <h3 className="font-bold text-indigo-900">Add New Creator</h3>
                          <button onClick={() => setShowAddInfluencer(false)} className="text-indigo-400 hover:text-indigo-600">
                            <X className="w-5 h-5" />
                          </button>
                        </div>
                        <div className="grid gap-3 md:grid-cols-2">
                          {[
                            { label: 'Full Name *', val: newInfName, set: setNewInfName, placeholder: 'e.g. Maya Thompson' },
                            { label: 'Niche', val: newInfNiche, set: setNewInfNiche, placeholder: 'e.g. Beauty / Lifestyle' },
                            { label: 'Location', val: newInfLocation, set: setNewInfLocation, placeholder: 'e.g. London, UK' },
                            { label: 'Instagram Handle', val: newInfIg, set: setNewInfIg, placeholder: '@handle' },
                            { label: 'TikTok Handle', val: newInfTt, set: setNewInfTt, placeholder: '@handle' },
                          ].map((f) => (
                            <div key={f.label}>
                              <label className="block text-xs font-bold text-indigo-700 uppercase tracking-wide mb-1">{f.label}</label>
                              <input
                                className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-500 transition"
                                value={f.val}
                                onChange={(e) => f.set(e.target.value)}
                                placeholder={f.placeholder}
                              />
                            </div>
                          ))}
                        </div>
                        <button
                          onClick={addInfluencer}
                          className="mt-4 flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm px-5 py-2.5 rounded-2xl transition"
                        >
                          <Plus className="w-4 h-4" /> Add to Roster
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Roster cards */}
                  <div className="grid gap-4 md:grid-cols-2">
                    {filteredRoster.map((inf, i) => (
                      <motion.div
                        key={inf.id}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.05 }}
                        className="rounded-3xl bg-white border border-slate-100 shadow-sm p-5 hover:shadow-md transition-all duration-200"
                      >
                        <div className="flex items-start gap-4 mb-4">
                          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-400 to-violet-500 flex items-center justify-center font-black text-white text-xl shadow-lg shrink-0">
                            {inf.full_name.charAt(0)}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="font-black text-slate-900">{inf.full_name}</h3>
                              <span className={cn('text-[10px] font-bold px-2 py-0.5 rounded-xl border capitalize', statusColors[inf.status])}>
                                {inf.status}
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5">{inf.niche} · {inf.location}</p>
                          </div>
                          <div className={cn('shrink-0 rounded-2xl border px-2.5 py-1 text-sm font-black', scoreColor(inf.score))}>
                            {inf.score}
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-2 mb-4">
                          <div className="flex items-center gap-1.5 bg-pink-50 border border-pink-100 rounded-xl px-2.5 py-1">
                            <Instagram className="w-3 h-3 text-pink-600" />
                            <span className="text-xs font-semibold text-pink-700">{fmt(inf.instagram_followers)}</span>
                          </div>
                          <div className="flex items-center gap-1.5 bg-slate-100 rounded-xl px-2.5 py-1">
                            <TikTokIcon className="w-3 h-3 text-slate-700" />
                            <span className="text-xs font-semibold text-slate-700">{fmt(inf.tiktok_followers)}</span>
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 mb-1">
                              <span className="text-[10px] text-slate-400">Deal score</span>
                              <span className="text-[10px] font-bold text-slate-600">{inf.score}/100</span>
                            </div>
                            <div className="bg-slate-100 rounded-full h-1.5">
                              <div
                                className="h-1.5 rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all duration-500"
                                style={{ width: `${inf.score}%` }}
                              />
                            </div>
                          </div>
                        </div>

                        <div className="flex gap-2">
                          <button
                            onClick={() => { setTab('messages'); }}
                            className="flex-1 flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl py-2 transition"
                          >
                            <MessageCircle className="w-3.5 h-3.5" /> Message
                          </button>
                          <button
                            onClick={() => { setTab('tasks'); setShowAddTask(true); setNewTaskInfluencer(inf.id); }}
                            className="flex-1 flex items-center justify-center gap-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-xl py-2 transition"
                          >
                            <Plus className="w-3.5 h-3.5" /> Assign Task
                          </button>
                          <button
                            onClick={() => { setTab('deals'); setShowAddDeal(true); setNewDealInfluencer(inf.id); }}
                            className="flex-1 flex items-center justify-center gap-1.5 text-xs font-semibold text-violet-700 bg-violet-50 hover:bg-violet-100 rounded-xl py-2 transition"
                          >
                            <Briefcase className="w-3.5 h-3.5" /> Deal
                          </button>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                </div>
              )}

              {/* ══════════════════════ DEALS ══════════════════════ */}
              {tab === 'deals' && (
                <div className="space-y-5">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div>
                      <h1 className="text-xl font-black">Brand Deals</h1>
                      <p className="text-slate-500 text-sm mt-0.5">{deals.length} total · {activeDeals} active</p>
                    </div>
                    <button
                      onClick={() => setShowAddDeal(true)}
                      className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold px-4 py-2.5 rounded-2xl transition"
                    >
                      <Plus className="w-4 h-4" /> Create Deal
                    </button>
                  </div>

                  <AnimatePresence>
                    {showAddDeal && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="rounded-3xl bg-indigo-50 border border-indigo-200 p-5"
                      >
                        <div className="flex items-center justify-between mb-4">
                          <h3 className="font-bold text-indigo-900">Create New Deal</h3>
                          <button onClick={() => setShowAddDeal(false)}><X className="w-5 h-5 text-indigo-400" /></button>
                        </div>
                        <div className="grid gap-3 md:grid-cols-2">
                          <div>
                            <label className="text-xs font-bold text-indigo-700 uppercase tracking-wide block mb-1">Brand Name *</label>
                            <input className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-500 transition" value={newDealBrand} onChange={(e) => setNewDealBrand(e.target.value)} placeholder="e.g. Luma Skin" />
                          </div>
                          <div>
                            <label className="text-xs font-bold text-indigo-700 uppercase tracking-wide block mb-1">Platform *</label>
                            <input className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-500 transition" value={newDealPlatform} onChange={(e) => setNewDealPlatform(e.target.value)} placeholder="e.g. Instagram Reel" />
                          </div>
                          <div>
                            <label className="text-xs font-bold text-indigo-700 uppercase tracking-wide block mb-1">Amount (£)</label>
                            <input className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-500 transition" value={newDealAmount} onChange={(e) => setNewDealAmount(e.target.value)} placeholder="0" type="number" />
                          </div>
                          <div>
                            <label className="text-xs font-bold text-indigo-700 uppercase tracking-wide block mb-1">Deadline</label>
                            <input className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-500 transition" value={newDealDeadline} onChange={(e) => setNewDealDeadline(e.target.value)} type="date" />
                          </div>
                          <div>
                            <label className="text-xs font-bold text-indigo-700 uppercase tracking-wide block mb-1">Assign To</label>
                            <select className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-500 transition" value={newDealInfluencer} onChange={(e) => setNewDealInfluencer(e.target.value)}>
                              <option value="">Select creator...</option>
                              {roster.map((r) => <option key={r.id} value={r.id}>{r.full_name}</option>)}
                            </select>
                          </div>
                          <div>
                            <label className="text-xs font-bold text-indigo-700 uppercase tracking-wide block mb-1">Deliverables</label>
                            <input className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-500 transition" value={newDealDeliverables} onChange={(e) => setNewDealDeliverables(e.target.value)} placeholder="e.g. 1 reel, 3 stories" />
                          </div>
                          <div className="md:col-span-2">
                            <label className="text-xs font-bold text-indigo-700 uppercase tracking-wide block mb-1">Notes</label>
                            <textarea className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-500 transition min-h-[80px] resize-none" value={newDealNotes} onChange={(e) => setNewDealNotes(e.target.value)} placeholder="Campaign direction, do's and don'ts..." />
                          </div>
                        </div>
                        <button onClick={addDeal} className="mt-4 flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm px-5 py-2.5 rounded-2xl transition">
                          <Plus className="w-4 h-4" /> Create Deal
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Deals list */}
                  <div className="space-y-3">
                    {deals.map((deal, i) => (
                      <motion.div
                        key={deal.id}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.04 }}
                        className="rounded-3xl bg-white border border-slate-100 shadow-sm p-5"
                      >
                        <div className="flex items-start gap-4 mb-3">
                          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-100 to-violet-100 flex items-center justify-center font-black text-indigo-700 text-xl shrink-0">
                            {deal.brand_name.charAt(0)}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="font-black text-slate-900">{deal.brand_name}</h3>
                              <span className={cn('text-[10px] font-bold px-2 py-0.5 rounded-xl capitalize', campaignColors[deal.campaign_status])}>
                                {deal.campaign_status.replace('_', ' ')}
                              </span>
                              <span className={cn('text-[10px] font-bold px-2 py-0.5 rounded-xl capitalize', payColors[deal.payment_status])}>
                                {deal.payment_status}
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5">{deal.platform}</p>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="font-black text-slate-900">{fmtGBP(deal.amount)}</div>
                            {deal.deadline && (
                              <p className="text-[10px] text-slate-400 mt-0.5 flex items-center gap-1 justify-end">
                                <Clock className="w-3 h-3" />
                                {new Date(deal.deadline).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                              </p>
                            )}
                          </div>
                        </div>
                        <p className="text-xs text-slate-600 mb-3">{deal.deliverables}</p>
                        {deal.notes && <p className="text-xs text-slate-400 italic mb-3">"{deal.notes}"</p>}
                        <div className="flex gap-2 flex-wrap">
                          {['assigned', 'in_progress', 'submitted', 'completed'].map((s) => (
                            <button
                              key={s}
                              onClick={() => updateDealStatus(deal.id, s)}
                              className={cn(
                                'text-[10px] font-bold px-3 py-1.5 rounded-xl transition capitalize',
                                deal.campaign_status === s ? campaignColors[s] : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                              )}
                            >
                              {s.replace('_', ' ')}
                            </button>
                          ))}
                        </div>
                      </motion.div>
                    ))}
                  </div>
                </div>
              )}

              {/* ══════════════════════ TASKS ══════════════════════ */}
              {tab === 'tasks' && (
                <div className="space-y-5">
                  <div className="flex items-center justify-between flex-wrap gap-3">
                    <div>
                      <h1 className="text-xl font-black">Tasks</h1>
                      <p className="text-slate-500 text-sm mt-0.5">{openTasks} open · {tasks.filter((t) => t.status === 'done').length} done</p>
                    </div>
                    <button
                      onClick={() => setShowAddTask(true)}
                      className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold px-4 py-2.5 rounded-2xl transition"
                    >
                      <Plus className="w-4 h-4" /> Assign Task
                    </button>
                  </div>

                  <AnimatePresence>
                    {showAddTask && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="rounded-3xl bg-indigo-50 border border-indigo-200 p-5"
                      >
                        <div className="flex items-center justify-between mb-4">
                          <h3 className="font-bold text-indigo-900">Assign New Task</h3>
                          <button onClick={() => setShowAddTask(false)}><X className="w-5 h-5 text-indigo-400" /></button>
                        </div>
                        <div className="grid gap-3 md:grid-cols-2">
                          <div className="md:col-span-2">
                            <label className="text-xs font-bold text-indigo-700 uppercase tracking-wide block mb-1">Task Title *</label>
                            <input className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-500 transition" value={newTaskTitle} onChange={(e) => setNewTaskTitle(e.target.value)} placeholder="e.g. Upload first content draft" />
                          </div>
                          <div className="md:col-span-2">
                            <label className="text-xs font-bold text-indigo-700 uppercase tracking-wide block mb-1">Description</label>
                            <textarea className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-500 transition min-h-[80px] resize-none" value={newTaskDesc} onChange={(e) => setNewTaskDesc(e.target.value)} placeholder="Additional instructions..." />
                          </div>
                          <div>
                            <label className="text-xs font-bold text-indigo-700 uppercase tracking-wide block mb-1">Priority</label>
                            <select className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-500 transition" value={newTaskPriority} onChange={(e) => setNewTaskPriority(e.target.value as any)}>
                              <option value="high">High</option>
                              <option value="medium">Medium</option>
                              <option value="low">Low</option>
                            </select>
                          </div>
                          <div>
                            <label className="text-xs font-bold text-indigo-700 uppercase tracking-wide block mb-1">Due Date</label>
                            <input className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-500 transition" value={newTaskDue} onChange={(e) => setNewTaskDue(e.target.value)} type="datetime-local" />
                          </div>
                          <div>
                            <label className="text-xs font-bold text-indigo-700 uppercase tracking-wide block mb-1">Assign To</label>
                            <select className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-500 transition" value={newTaskInfluencer} onChange={(e) => setNewTaskInfluencer(e.target.value)}>
                              <option value="">Select creator...</option>
                              {roster.map((r) => <option key={r.id} value={r.id}>{r.full_name}</option>)}
                            </select>
                          </div>
                        </div>
                        <button onClick={addTask} className="mt-4 flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm px-5 py-2.5 rounded-2xl transition">
                          <Plus className="w-4 h-4" /> Assign Task
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <div className="space-y-2">
                    {tasks.map((task) => (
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
                              task.status === 'done' ? 'bg-emerald-500 border-emerald-500' : 'border-slate-300 hover:border-indigo-500'
                            )}
                          >
                            {task.status === 'done' && <CheckCircle className="w-4 h-4 text-white" />}
                          </button>
                          <div className="flex-1 min-w-0">
                            <p className={cn('text-sm font-semibold', task.status === 'done' && 'line-through text-slate-400')}>{task.title}</p>
                            {task.description && <p className="text-xs text-slate-500 mt-0.5 truncate">{task.description}</p>}
                            <div className="flex flex-wrap gap-2 mt-2">
                              <span className={cn('text-[10px] font-bold px-2 py-0.5 rounded-lg border capitalize', priorityColors[task.priority])}>
                                {task.priority}
                              </span>
                              {task.due_date && (
                                <span className="text-[10px] text-slate-500 flex items-center gap-1">
                                  <Clock className="w-3 h-3" />
                                  {new Date(task.due_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                                </span>
                              )}
                              <span className="text-[10px] text-slate-400">
                                → {roster.find((r) => r.id === task.assigned_to)?.full_name || 'Unassigned'}
                              </span>
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                </div>
              )}

              {/* ══════════════════════ TRAINING ══════════════════════ */}
              {tab === 'training' && (
                <div className="space-y-5">
                  <div className="flex items-center justify-between flex-wrap gap-3">
                    <div>
                      <h1 className="text-xl font-black">Training Hub</h1>
                      <p className="text-slate-500 text-sm mt-0.5">Create and manage training modules for your creators</p>
                    </div>
                    <button
                      onClick={() => setShowAddModule(true)}
                      className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold px-4 py-2.5 rounded-2xl transition"
                    >
                      <Plus className="w-4 h-4" /> New Module
                    </button>
                  </div>

                  <AnimatePresence>
                    {showAddModule && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="rounded-3xl bg-indigo-50 border border-indigo-200 p-5"
                      >
                        <div className="flex items-center justify-between mb-4">
                          <h3 className="font-bold text-indigo-900">Create Training Module</h3>
                          <button onClick={() => setShowAddModule(false)}><X className="w-5 h-5 text-indigo-400" /></button>
                        </div>
                        <div className="grid gap-3 md:grid-cols-2">
                          <div className="md:col-span-2">
                            <label className="text-xs font-bold text-indigo-700 uppercase tracking-wide block mb-1">Module Title *</label>
                            <input className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-500 transition" value={newModTitle} onChange={(e) => setNewModTitle(e.target.value)} placeholder="e.g. How to Negotiate Brand Deals" />
                          </div>
                          <div className="md:col-span-2">
                            <label className="text-xs font-bold text-indigo-700 uppercase tracking-wide block mb-1">Description</label>
                            <textarea className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-500 transition min-h-[80px] resize-none" value={newModDesc} onChange={(e) => setNewModDesc(e.target.value)} placeholder="What will creators learn..." />
                          </div>
                          <div>
                            <label className="text-xs font-bold text-indigo-700 uppercase tracking-wide block mb-1">Category</label>
                            <select className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-500 transition" value={newModCategory} onChange={(e) => setNewModCategory(e.target.value)}>
                              <option value="content_creation">Content Creation</option>
                              <option value="brand_deals">Brand Deals</option>
                              <option value="analytics">Analytics</option>
                              <option value="mindset">Mindset</option>
                              <option value="platform_growth">Platform Growth</option>
                            </select>
                          </div>
                          <div>
                            <label className="text-xs font-bold text-indigo-700 uppercase tracking-wide block mb-1">Content Type</label>
                            <select className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-500 transition" value={newModType} onChange={(e) => setNewModType(e.target.value)}>
                              <option value="video">Video</option>
                              <option value="article">Article</option>
                              <option value="quiz">Quiz</option>
                              <option value="challenge">Challenge</option>
                            </select>
                          </div>
                          <div>
                            <label className="text-xs font-bold text-indigo-700 uppercase tracking-wide block mb-1">Duration (mins)</label>
                            <input className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-500 transition" value={newModDuration} onChange={(e) => setNewModDuration(e.target.value)} type="number" />
                          </div>
                          <div>
                            <label className="text-xs font-bold text-indigo-700 uppercase tracking-wide block mb-1">Points Reward</label>
                            <input className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-500 transition" value={newModPoints} onChange={(e) => setNewModPoints(e.target.value)} type="number" />
                          </div>
                        </div>
                        <button onClick={addModule} className="mt-4 flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm px-5 py-2.5 rounded-2xl transition">
                          <Plus className="w-4 h-4" /> Create Module
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Stats */}
                  <div className="grid grid-cols-3 gap-3">
                    <div className="rounded-2xl bg-white border border-slate-100 shadow-sm p-4 text-center">
                      <div className="text-2xl font-black text-slate-900">{training.length}</div>
                      <div className="text-xs text-slate-500 mt-0.5">Total Modules</div>
                    </div>
                    <div className="rounded-2xl bg-emerald-50 border border-emerald-100 p-4 text-center">
                      <div className="text-2xl font-black text-emerald-700">{training.filter((m) => m.is_completed).length}</div>
                      <div className="text-xs text-emerald-600 mt-0.5">Completed</div>
                    </div>
                    <div className="rounded-2xl bg-amber-50 border border-amber-100 p-4 text-center">
                      <div className="text-2xl font-black text-amber-700">{training.filter((m) => !m.is_completed).length}</div>
                      <div className="text-xs text-amber-600 mt-0.5">Pending</div>
                    </div>
                  </div>

                  {/* Module list */}
                  <div className="space-y-3">
                    {training.map((mod, i) => (
                      <motion.div
                        key={mod.id}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.04 }}
                        className={cn(
                          'rounded-2xl bg-white border p-4 flex items-center gap-4',
                          mod.is_completed ? 'border-emerald-200' : 'border-slate-100 shadow-sm'
                        )}
                      >
                        <div className="text-2xl shrink-0">{mod.emoji}</div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-semibold text-sm text-slate-900">{mod.title}</p>
                            {mod.is_completed && <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0" />}
                          </div>
                          <div className="flex flex-wrap gap-2 mt-1">
                            <span className="text-[10px] text-slate-500">{mod.content_type} · {mod.duration_minutes}m</span>
                            <span className="text-[10px] font-bold text-violet-600">+{mod.points}pts</span>
                          </div>
                        </div>
                        <div className={cn('shrink-0 text-xs font-bold px-2.5 py-1 rounded-xl', mod.is_completed ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600')}>
                          {mod.is_completed ? 'Done' : 'Pending'}
                        </div>
                      </motion.div>
                    ))}
                  </div>
                </div>
              )}

              {/* ══════════════════════ ANALYTICS ══════════════════════ */}
              {tab === 'analytics' && (
                <div className="space-y-5">
                  <div>
                    <h1 className="text-xl font-black">Agency Analytics</h1>
                    <p className="text-slate-500 text-sm mt-0.5">Roster performance and revenue insights</p>
                  </div>

                  {/* Summary cards */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    {[
                      { label: 'Total Revenue', value: fmtGBP(totalRevenue + pendingRevenue), icon: DollarSign, bg: 'bg-emerald-50', color: 'text-emerald-600' },
                      { label: 'Total Creators', value: String(roster.length), icon: Users, bg: 'bg-indigo-50', color: 'text-indigo-600' },
                      { label: 'Total Followers', value: fmt(roster.reduce((s, r) => s + r.instagram_followers + r.tiktok_followers, 0)), icon: TrendingUp, bg: 'bg-violet-50', color: 'text-violet-600' },
                      { label: 'Avg Deal Score', value: String(Math.round(roster.reduce((s, r) => s + r.score, 0) / Math.max(roster.length, 1))), icon: Star, bg: 'bg-amber-50', color: 'text-amber-600' },
                    ].map((s) => (
                      <div key={s.label} className="rounded-2xl bg-white border border-slate-100 shadow-sm p-4">
                        <div className={cn('w-8 h-8 rounded-xl flex items-center justify-center mb-3', s.bg)}>
                          <s.icon className={cn('w-4 h-4', s.color)} />
                        </div>
                        <div className="text-xl font-black text-slate-900">{s.value}</div>
                        <div className="text-xs text-slate-500 mt-0.5">{s.label}</div>
                      </div>
                    ))}
                  </div>

                  {/* Revenue chart */}
                  <div className="rounded-3xl bg-white border border-slate-100 shadow-sm p-5">
                    <h3 className="font-bold text-sm mb-4">Follower Growth (Roster)</h3>
                    <ResponsiveContainer width="100%" height={180}>
                      <AreaChart data={DEMO_ANALYTICS} margin={{ top: 5, right: 5, bottom: 0, left: -20 }}>
                        <defs>
                          <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#6366F1" stopOpacity={0.3} />
                            <stop offset="95%" stopColor="#6366F1" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                        <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} tickFormatter={(v) => `${v / 1000}K`} />
                        <Tooltip formatter={(v: any) => fmt(v)} contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0' }} />
                        <Area type="monotone" dataKey="ig_followers" stroke="#6366F1" strokeWidth={2} fill="url(#revGrad)" name="Instagram" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>

                  {/* Deal status pie + creator scores */}
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="rounded-3xl bg-white border border-slate-100 shadow-sm p-5">
                      <h3 className="font-bold text-sm mb-4">Deal Status Breakdown</h3>
                      <div className="flex items-center gap-4">
                        <ResponsiveContainer width={120} height={120}>
                          <PieChart>
                            <Pie data={dealsByStatus} cx="50%" cy="50%" innerRadius={35} outerRadius={55} dataKey="value" paddingAngle={3}>
                              {dealsByStatus.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                            </Pie>
                          </PieChart>
                        </ResponsiveContainer>
                        <div className="flex-1 space-y-2">
                          {dealsByStatus.map((d, i) => (
                            <div key={d.name} className="flex items-center gap-2">
                              <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: PIE_COLORS[i % PIE_COLORS.length] }} />
                              <span className="text-xs text-slate-600 flex-1 capitalize">{d.name}</span>
                              <span className="text-xs font-bold text-slate-700">{d.value}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="rounded-3xl bg-white border border-slate-100 shadow-sm p-5">
                      <h3 className="font-bold text-sm mb-4">Creator Deal Scores</h3>
                      <div className="space-y-3">
                        {roster.map((r) => (
                          <div key={r.id} className="flex items-center gap-3">
                            <div className="w-7 h-7 rounded-full bg-gradient-to-br from-indigo-400 to-violet-500 flex items-center justify-center font-bold text-white text-xs shrink-0">
                              {r.full_name.charAt(0)}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-semibold text-slate-700 truncate">{r.full_name}</p>
                              <div className="flex items-center gap-2 mt-0.5">
                                <div className="flex-1 bg-slate-100 rounded-full h-1.5">
                                  <div className="h-1.5 rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all" style={{ width: `${r.score}%` }} />
                                </div>
                                <span className="text-[10px] font-bold text-slate-600 shrink-0">{r.score}</span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ══════════════════════ MESSAGES ══════════════════════ */}
              {tab === 'messages' && (
                <div className="space-y-4">
                  <div>
                    <h1 className="text-xl font-black">Messages</h1>
                    <p className="text-slate-500 text-sm mt-0.5">Communicate with your creators</p>
                  </div>

                  <div className="rounded-3xl bg-white border border-slate-100 shadow-sm flex flex-col" style={{ height: 'calc(100vh - 280px)', minHeight: '400px' }}>
                    <div className="flex items-center gap-3 p-4 border-b border-slate-100">
                      <div className="w-10 h-10 rounded-full bg-gradient-to-br from-violet-400 to-pink-400 flex items-center justify-center font-bold text-white text-sm">
                        M
                      </div>
                      <div>
                        <p className="font-semibold text-sm text-slate-900">Maya Thompson</p>
                        <div className="flex items-center gap-1.5">
                          <div className="w-2 h-2 rounded-full bg-emerald-400" />
                          <p className="text-xs text-slate-500">Creator · Beauty / Lifestyle</p>
                        </div>
                      </div>
                    </div>

                    <div className="flex-1 overflow-y-auto p-4 space-y-3">
                      {messages.map((m) => {
                        const isMe = m.sender_id === user.id;
                        return (
                          <div key={m.id} className={cn('flex', isMe ? 'justify-end' : 'justify-start')}>
                            <div className={cn(
                              'max-w-[75%] rounded-2xl px-4 py-2.5 text-sm',
                              isMe
                                ? 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white rounded-br-md'
                                : 'bg-slate-100 text-slate-800 rounded-bl-md'
                            )}>
                              <p className="leading-relaxed">{m.body}</p>
                              <p className={cn('text-[10px] mt-1', isMe ? 'text-indigo-200' : 'text-slate-400')}>
                                {new Date(m.created_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                      <div ref={chatBottomRef} />
                    </div>

                    <div className="p-4 border-t border-slate-100">
                      <div className="flex gap-2">
                        <input
                          className="flex-1 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-50 transition"
                          placeholder="Message Maya..."
                          value={msgBody}
                          onChange={(e) => setMsgBody(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && sendMessage()}
                        />
                        <button
                          onClick={sendMessage}
                          disabled={!msgBody.trim()}
                          className="w-10 h-10 rounded-2xl bg-gradient-to-r from-indigo-600 to-blue-600 text-white flex items-center justify-center hover:from-indigo-700 hover:to-blue-700 disabled:opacity-50 transition"
                        >
                          <Send className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ══════════════════════ SETTINGS ══════════════════════ */}
              {tab === 'settings' && (
                <div className="space-y-5">
                  <div>
                    <h1 className="text-xl font-black">Settings</h1>
                    <p className="text-slate-500 text-sm mt-0.5">Agency configuration and preferences</p>
                  </div>

                  <div className="rounded-3xl bg-white border border-slate-100 shadow-sm p-5">
                    <h3 className="font-bold text-sm mb-4">Account</h3>
                    <div className="flex items-center gap-4 mb-5">
                      <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-indigo-400 to-blue-500 flex items-center justify-center font-black text-white text-2xl shadow-lg">
                        {user.full_name.charAt(0)}
                      </div>
                      <div>
                        <div className="font-black text-xl text-slate-900">{user.full_name}</div>
                        <div className="text-slate-500 text-sm">{user.email}</div>
                        <div className={cn('inline-flex items-center gap-1 mt-1 text-xs font-bold px-2.5 py-1 rounded-xl', user.access_level === 'owner' ? 'bg-amber-100 text-amber-700' : 'bg-indigo-100 text-indigo-700')}>
                          {user.access_level === 'owner' ? '👑 Owner Admin' : '⚡ Admin'}
                        </div>
                      </div>
                    </div>
                    <div className="rounded-2xl bg-slate-50 border border-slate-100 p-4 text-sm text-slate-600">
                      <p className="font-semibold text-slate-800 mb-1">Agency: Signal Agency HQ</p>
                      <p>Managing {roster.length} creators · {deals.length} total deals</p>
                    </div>
                  </div>

                  <div className="rounded-3xl bg-white border border-slate-100 shadow-sm p-5">
                    <h3 className="font-bold text-sm mb-4">Brand Deal Eligibility Criteria</h3>
                    <p className="text-xs text-slate-500 mb-4">These thresholds determine when a creator becomes eligible for brand deals.</p>
                    <div className="space-y-3">
                      {[
                        { label: 'Minimum total followers', value: '50,000', desc: 'Combined across all platforms' },
                        { label: 'Minimum engagement rate', value: '3%', desc: 'Average across last 30 posts' },
                        { label: 'Training completion', value: '3 modules', desc: 'Minimum modules to qualify' },
                        { label: 'Task completion rate', value: '70%', desc: 'Of assigned tasks completed' },
                      ].map((c) => (
                        <div key={c.label} className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 border border-slate-100">
                          <div>
                            <p className="text-sm font-semibold text-slate-800">{c.label}</p>
                            <p className="text-xs text-slate-500 mt-0.5">{c.desc}</p>
                          </div>
                          <div className="bg-indigo-100 text-indigo-700 text-sm font-black px-3 py-1.5 rounded-xl shrink-0">
                            {c.value}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <button
                    onClick={onLogout}
                    className="w-full rounded-2xl border-2 border-rose-200 bg-rose-50 text-rose-600 font-bold py-3.5 text-sm hover:bg-rose-100 transition flex items-center justify-center gap-2"
                  >
                    <LogOut className="w-4 h-4" />
                    Sign Out of Signal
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
                  tab === t.id ? 'text-indigo-600' : 'text-slate-400'
                )}
              >
                <div className="relative">
                  <Icon className="w-5 h-5" />
                  {badge > 0 && <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-rose-500 rounded-full" />}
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
