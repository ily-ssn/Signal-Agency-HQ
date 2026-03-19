import React, { useState } from 'react';
import { 
  TrendingUp, Target, CheckCircle2, Zap, MessageCircle, Activity, Calendar, Sparkles, Users, LogOut, LayoutDashboard, Briefcase, BarChart3, Settings, FileText, DollarSign, Building2, FileSpreadsheet
} from 'lucide-react';
import { motion } from 'motion/react';
import { Influencer } from '../../types';
import { cn } from '../../lib/utils';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area } from 'recharts';
import AnalyticsTab from './AnalyticsTab';
import AIToolsTab from './AIToolsTab';
import BrandDealsTab from './BrandDealsTab';
import InfluencerSettingsTab from './InfluencerSettingsTab';
import MediaKitTab from './MediaKitTab';
import TasksTab from './TasksTab';
import InfluencerContractsTab from './InfluencerContractsTab';
import InfluencerCampaignsTab from './InfluencerCampaignsTab';
import InfluencerPaymentsTab from './InfluencerPaymentsTab';
import InfluencerMessagesTab from './InfluencerMessagesTab';
import InfluencerContentPlannerTab from './InfluencerContentPlannerTab';
import InfluencerBrandCRMTab from './InfluencerBrandCRMTab';
import InfluencerInvoicingTab from './InfluencerInvoicingTab';

interface Props {
  user: Influencer;
  runAI: (prompt: string, context?: string) => Promise<string>;
  onLogout: () => void;
}

const mockChartData = [
  { name: 'Mon', views: 4000, engagement: 2400 },
  { name: 'Tue', views: 3000, engagement: 1398 },
  { name: 'Wed', views: 2000, engagement: 9800 },
  { name: 'Thu', views: 2780, engagement: 3908 },
  { name: 'Fri', views: 1890, engagement: 4800 },
  { name: 'Sat', views: 2390, engagement: 3800 },
  { name: 'Sun', views: 3490, engagement: 4300 },
];

export default function InfluencerDashboard({ user, runAI, onLogout }: Props) {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [aiInsight, setAiInsight] = useState<string | null>(null);
  const [loadingInsight, setLoadingInsight] = useState(false);

  const stats = {
    totalFollowers: (user.ig_followers || 0) + (user.tiktok_followers || 0) + (user.youtube_followers || 0),
    reach30d: 450000,
    activeDeals: 3,
    pendingTasks: 4,
    eligibility: user.eligibility_score
  };

  const handleGenerateInsight = async () => {
    setLoadingInsight(true);
    const insight = await runAI(`Generate a quick, actionable insight for ${user.name} based on their niche (${user.niche}) and current follower count (${stats.totalFollowers}). Keep it under 2 sentences.`);
    setAiInsight(insight);
    setLoadingInsight(false);
  };

  return (
    <div className="flex h-screen overflow-hidden bg-[#0a0a0f]">
      {/* Sidebar */}
      <aside className="w-64 border-r border-white/5 bg-[#050505] p-6 flex flex-col gap-8 z-20">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center font-black text-white">S</div>
          <span className="font-serif text-xl tracking-tight text-white">Signal.</span>
        </div>
        <nav className="flex flex-col gap-2 flex-1">
          {[
            { id: 'dashboard', icon: LayoutDashboard, label: 'Dashboard' },
            { id: 'analytics', icon: BarChart3, label: 'Analytics' },
            { id: 'deals', icon: Briefcase, label: 'Brand Deals' },
            { id: 'crm', icon: Building2, label: 'Brand CRM' },
            { id: 'campaigns', icon: Target, label: 'Campaigns' },
            { id: 'contracts', icon: FileText, label: 'Contracts' },
            { id: 'invoicing', icon: FileSpreadsheet, label: 'Invoicing & Tax' },
            { id: 'payments', icon: DollarSign, label: 'Payments' },
            { id: 'messages', icon: MessageCircle, label: 'Messages' },
            { id: 'content', icon: Calendar, label: 'Content Planner' },
            { id: 'tasks', icon: CheckCircle2, label: 'Action Plan' },
            { id: 'mediakit', icon: Sparkles, label: 'Media Kit' },
            { id: 'ai', icon: Sparkles, label: 'AI Tools' },
            { id: 'settings', icon: Settings, label: 'Settings' },
          ].map((item) => (
            <button 
              key={item.id} 
              onClick={() => setActiveTab(item.id)}
              className={cn(
                "flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium text-left transition-all",
                activeTab === item.id ? "bg-indigo-500/10 text-indigo-400 border border-indigo-500/20" : "text-slate-400 hover:text-white hover:bg-white/5"
              )}
            >
              <item.icon className="w-4 h-4" />
              {item.label}
            </button>
          ))}
        </nav>
        <div className="mt-auto pt-6 border-t border-white/5">
          <div className="flex items-center gap-3 mb-4">
            <img src={user.avatar} alt={user.name} className="w-10 h-10 rounded-full object-cover border border-white/10" />
            <div className="flex-1 min-w-0">
              <div className="text-sm font-bold text-white truncate">{user.name}</div>
              <div className="text-xs text-slate-500 truncate">{user.niche}</div>
            </div>
          </div>
          <button onClick={onLogout} className="flex items-center gap-2 text-xs font-bold text-slate-500 hover:text-white transition-colors w-full px-2 py-2 rounded-lg hover:bg-white/5">
            <LogOut className="w-4 h-4" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto p-10 relative">
        {/* Background Glows */}
        <div className="absolute top-0 left-1/4 w-[500px] h-[500px] bg-indigo-600/10 rounded-full blur-[120px] pointer-events-none" />
        <div className="absolute bottom-0 right-1/4 w-[500px] h-[500px] bg-purple-600/10 rounded-full blur-[120px] pointer-events-none" />

        <header className="flex justify-between items-end mb-12 relative z-10">
          <div>
            <div className="text-xs font-bold tracking-widest text-indigo-400 uppercase mb-2">Creator Portal</div>
            <h1 className="font-serif text-4xl tracking-tight text-white">Welcome back, {user.name.split(' ')[0]}.</h1>
          </div>
          <div className="flex gap-4">
            <button className="flex items-center gap-2 px-5 py-2.5 rounded-full bg-white/5 border border-white/10 text-sm text-white hover:bg-white/10 transition-colors">
              <Calendar className="w-4 h-4" /> Schedule
            </button>
          </div>
        </header>

        {activeTab === 'dashboard' && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-8 relative z-10">
            {/* Top Stats Grid */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              <div className="bg-white/5 border border-white/10 rounded-3xl p-6 backdrop-blur-xl">
                <div className="flex items-center justify-between mb-4">
                  <div className="p-2 bg-indigo-500/20 rounded-lg text-indigo-400"><Users className="w-5 h-5" /></div>
                  <span className="text-xs font-bold text-emerald-400">+12%</span>
                </div>
                <div className="text-3xl font-bold text-white mb-1">{(stats.totalFollowers / 1000).toFixed(1)}k</div>
                <div className="text-xs text-slate-400 uppercase tracking-widest">Total Audience</div>
              </div>

              <div className="bg-white/5 border border-white/10 rounded-3xl p-6 backdrop-blur-xl">
                <div className="flex items-center justify-between mb-4">
                  <div className="p-2 bg-purple-500/20 rounded-lg text-purple-400"><Activity className="w-5 h-5" /></div>
                  <span className="text-xs font-bold text-emerald-400">+5.4%</span>
                </div>
                <div className="text-3xl font-bold text-white mb-1">{(stats.reach30d / 1000).toFixed(1)}k</div>
                <div className="text-xs text-slate-400 uppercase tracking-widest">30-Day Reach</div>
              </div>

              <div className="bg-white/5 border border-white/10 rounded-3xl p-6 backdrop-blur-xl">
                <div className="flex items-center justify-between mb-4">
                  <div className="p-2 bg-emerald-500/20 rounded-lg text-emerald-400"><Target className="w-5 h-5" /></div>
                </div>
                <div className="text-3xl font-bold text-white mb-1">{stats.activeDeals}</div>
                <div className="text-xs text-slate-400 uppercase tracking-widest">Active Pitches</div>
              </div>

              <div className="bg-gradient-to-br from-indigo-600 to-purple-700 rounded-3xl p-6 shadow-xl shadow-indigo-900/20 relative overflow-hidden">
                <div className="absolute right-0 top-0 w-32 h-32 bg-white/10 rounded-full blur-2xl" />
                <div className="relative z-10">
                  <div className="text-xs font-bold text-white/70 uppercase tracking-widest mb-4">Eligibility Score</div>
                  <div className="text-5xl font-serif text-white mb-2">{stats.eligibility}%</div>
                  <div className="text-sm font-medium text-white/90">Brand Deals Unlocked ✦</div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              {/* Tasks & Workflow */}
              <div className="lg:col-span-2 space-y-8">
                <div className="bg-white/5 border border-white/10 rounded-[2rem] p-8 backdrop-blur-xl">
                  <div className="flex justify-between items-center mb-8">
                    <h2 className="text-lg font-bold text-white">Your Action Plan</h2>
                    <button onClick={() => setActiveTab('tasks')} className="px-4 py-1.5 bg-white/10 hover:bg-white/20 rounded-full text-xs font-bold text-white transition-colors">
                      View All
                    </button>
                  </div>
                  <div className="space-y-4">
                    {[
                      { task: 'Upload latest TikTok analytics screenshot', type: 'Admin', due: 'Today' },
                      { task: 'Review pitch deck for Gymshark', type: 'Deals', due: 'Tomorrow' },
                      { task: 'Post 2 Instagram Reels', type: 'Content', due: 'In 3 days' },
                    ].map((t, i) => (
                      <div key={i} className="flex items-center justify-between p-4 rounded-2xl bg-white/5 border border-white/5 hover:bg-white/10 transition-colors group cursor-pointer">
                        <div className="flex items-center gap-4">
                          <div className="w-6 h-6 rounded-full border-2 border-slate-600 group-hover:border-indigo-400 transition-colors" />
                          <div>
                            <div className="text-sm font-medium text-white">{t.task}</div>
                            <div className="text-xs text-slate-500 mt-1">{t.type}</div>
                          </div>
                        </div>
                        <div className="text-xs text-slate-400">{t.due}</div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Performance Chart */}
                <div className="bg-white/5 border border-white/10 rounded-[2rem] p-8 backdrop-blur-xl">
                  <h2 className="text-lg font-bold text-white mb-6">Weekly Performance</h2>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={mockChartData}>
                        <defs>
                          <linearGradient id="colorViews" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3}/>
                            <stop offset="95%" stopColor="#6366f1" stopOpacity={0}/>
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#ffffff10" vertical={false} />
                        <XAxis dataKey="name" stroke="#ffffff50" axisLine={false} tickLine={false} tick={{fontSize: 12}} />
                        <YAxis stroke="#ffffff50" axisLine={false} tickLine={false} tick={{fontSize: 12}} />
                        <Tooltip 
                          contentStyle={{ backgroundColor: '#0f111a', borderColor: '#ffffff10', borderRadius: '12px', color: '#fff' }}
                          itemStyle={{ color: '#fff' }}
                        />
                        <Area type="monotone" dataKey="views" stroke="#6366f1" strokeWidth={3} fillOpacity={1} fill="url(#colorViews)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              {/* Right Sidebar Widgets */}
              <div className="space-y-8">
                {/* AI Insights Panel */}
                <div className="bg-indigo-500/10 border border-indigo-500/20 rounded-[2rem] p-8 backdrop-blur-xl">
                  <div className="flex items-center gap-3 mb-6">
                    <div className="w-10 h-10 bg-indigo-500/20 rounded-xl flex items-center justify-center text-indigo-400">
                      <Sparkles className="w-5 h-5" />
                    </div>
                    <h3 className="text-lg font-bold text-indigo-100">Signal AI</h3>
                  </div>
                  <p className="text-sm text-indigo-200/80 leading-relaxed mb-6 min-h-[60px]">
                    {loadingInsight ? "Analyzing your performance data..." : (aiInsight || "Ready to generate insights based on your latest metrics.")}
                  </p>
                  <button 
                    onClick={handleGenerateInsight}
                    disabled={loadingInsight}
                    className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold uppercase tracking-widest transition-colors disabled:opacity-50"
                  >
                    {loadingInsight ? "Generating..." : "Generate Insight"}
                  </button>
                </div>

                {/* Pulse Check */}
                <div className="bg-white/5 border border-white/10 rounded-[2rem] p-8 backdrop-blur-xl">
                  <h3 className="text-sm font-bold text-white mb-4 flex items-center gap-2">
                    <Zap className="w-4 h-4 text-amber-400" /> Pulse Check
                  </h3>
                  <p className="text-xs text-slate-400 mb-6">How are you feeling about your workload today?</p>
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      { label: 'Inspired', emoji: '✨' },
                      { label: 'Good', emoji: '🔥' },
                      { label: 'Stressed', emoji: '🌪️' },
                      { label: 'Burnt Out', emoji: '🔋' },
                    ].map((mood, i) => (
                      <button key={i} className="p-3 bg-white/5 border border-white/10 rounded-xl flex flex-col items-center gap-2 hover:bg-white/10 hover:border-indigo-500/50 transition-all">
                        <span className="text-xl">{mood.emoji}</span>
                        <span className="text-[10px] font-medium text-slate-300">{mood.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Team Contact */}
                <div className="bg-white/5 border border-white/10 rounded-[2rem] p-8 backdrop-blur-xl">
                  <h3 className="text-sm font-bold text-white mb-4 flex items-center gap-2">
                    <MessageCircle className="w-4 h-4 text-emerald-400" /> Your Management Team
                  </h3>
                  <div className="flex items-center gap-4 mb-6">
                    <img src="https://i.pravatar.cc/150?u=shayne" alt="Manager" className="w-12 h-12 rounded-full object-cover border border-white/10" />
                    <div>
                      <div className="text-sm font-bold text-white">Shayne Lewis</div>
                      <div className="text-xs text-slate-400">Lead Talent Manager</div>
                    </div>
                  </div>
                  <button className="w-full py-3 bg-white/10 hover:bg-white/20 text-white transition-colors rounded-xl text-xs font-bold uppercase tracking-widest text-center">
                    Message Shayne
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {activeTab === 'analytics' && <AnalyticsTab user={user} />}
        {activeTab === 'deals' && <BrandDealsTab user={user} />}
        {activeTab === 'crm' && <InfluencerBrandCRMTab />}
        {activeTab === 'campaigns' && <InfluencerCampaignsTab />}
        {activeTab === 'contracts' && <InfluencerContractsTab />}
        {activeTab === 'invoicing' && <InfluencerInvoicingTab />}
        {activeTab === 'payments' && <InfluencerPaymentsTab />}
        {activeTab === 'messages' && <InfluencerMessagesTab />}
        {activeTab === 'content' && <InfluencerContentPlannerTab />}
        {activeTab === 'tasks' && <TasksTab />}
        {activeTab === 'mediakit' && <MediaKitTab user={user} />}
        {activeTab === 'ai' && <AIToolsTab user={user} runAI={runAI} />}
        {activeTab === 'settings' && <InfluencerSettingsTab user={user} />}
      </main>
    </div>
  );
}
