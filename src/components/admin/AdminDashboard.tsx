import React, { useState } from 'react';
import { 
  Users, Briefcase, TrendingUp, Settings, LogOut, LayoutDashboard, Search, Plus, Bell, Activity, FileText, Target, DollarSign, MessageCircle, Eye, UserPlus, LineChart as LineChartIcon, Building2
} from 'lucide-react';
import { motion } from 'motion/react';
import { User } from '../../types';
import { cn } from '../../lib/utils';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar } from 'recharts';
import RosterTab from './RosterTab';
import DealsTab from './DealsTab';
import AdminAnalyticsTab from './AdminAnalyticsTab';
import AdminAIToolsTab from './AdminAIToolsTab';
import AdminSettingsTab from './AdminSettingsTab';
import AdminContractsTab from './AdminContractsTab';
import AdminCampaignsTab from './AdminCampaignsTab';
import AdminPaymentsTab from './AdminPaymentsTab';
import AdminMessagesTab from './AdminMessagesTab';
import AdminContentReviewTab from './AdminContentReviewTab';
import AdminTalentScoutingTab from './AdminTalentScoutingTab';
import AdminFinancialForecastingTab from './AdminFinancialForecastingTab';
import AdminBrandPortalTab from './AdminBrandPortalTab';

interface Props {
  user: User;
  runAI: (prompt: string) => Promise<string>;
  onLogout: () => void;
}

const mockRevenueData = [
  { name: 'Jan', revenue: 4000 },
  { name: 'Feb', revenue: 3000 },
  { name: 'Mar', revenue: 5000 },
  { name: 'Apr', revenue: 2780 },
  { name: 'May', revenue: 8890 },
  { name: 'Jun', revenue: 6390 },
];

export default function AdminDashboard({ user, runAI, onLogout }: Props) {
  const [activeTab, setActiveTab] = useState('overview');

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50 text-slate-900">
      {/* Sidebar */}
      <aside className="w-64 border-r border-slate-200 bg-white p-6 flex flex-col gap-8 z-20">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-600 to-purple-600 flex items-center justify-center font-black text-white">S</div>
          <span className="font-serif text-xl tracking-tight font-bold">Signal.</span>
        </div>
        <nav className="flex flex-col gap-1 flex-1">
          <div className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2 mt-4 px-3">Management</div>
          {[
            { id: 'overview', icon: LayoutDashboard, label: 'Overview' },
            { id: 'roster', icon: Users, label: 'Influencer Roster' },
            { id: 'scouting', icon: UserPlus, label: 'Talent Scouting' },
            { id: 'brands', icon: Building2, label: 'Brand Portal' },
            { id: 'deals', icon: Briefcase, label: 'Brand Deals' },
            { id: 'campaigns', icon: Target, label: 'Campaigns' },
            { id: 'contracts', icon: FileText, label: 'Contracts' },
            { id: 'payments', icon: DollarSign, label: 'Payments' },
            { id: 'messages', icon: MessageCircle, label: 'Messages' },
            { id: 'review', icon: Eye, label: 'Content Review' },
          ].map((item) => (
            <button 
              key={item.id} 
              onClick={() => setActiveTab(item.id)}
              className={cn(
                "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-left transition-all",
                activeTab === item.id ? "bg-indigo-50 text-indigo-600" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              )}
            >
              <item.icon className="w-4 h-4" />
              {item.label}
            </button>
          ))}
          
          <div className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2 mt-6 px-3">Intelligence</div>
          {[
            { id: 'analytics', icon: TrendingUp, label: 'Agency Analytics' },
            { id: 'forecast', icon: LineChartIcon, label: 'Financial Forecast' },
            { id: 'ai-tools', icon: Activity, label: 'AI Tools' },
            { id: 'settings', icon: Settings, label: 'Settings' },
          ].map((item) => (
            <button 
              key={item.id} 
              onClick={() => setActiveTab(item.id)}
              className={cn(
                "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-left transition-all",
                activeTab === item.id ? "bg-indigo-50 text-indigo-600" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              )}
            >
              <item.icon className="w-4 h-4" />
              {item.label}
            </button>
          ))}
        </nav>
        <div className="mt-auto pt-6 border-t border-slate-200">
          <div className="flex items-center gap-3 mb-4 px-2">
            <img src={user.avatar} alt={user.name} className="w-9 h-9 rounded-full object-cover border border-slate-200" />
            <div className="flex-1 min-w-0">
              <div className="text-sm font-bold text-slate-900 truncate">{user.name}</div>
              <div className="text-xs text-slate-500 truncate">Admin</div>
            </div>
          </div>
          <button onClick={onLogout} className="flex items-center gap-2 text-xs font-bold text-slate-500 hover:text-slate-900 transition-colors w-full px-2 py-2 rounded-lg hover:bg-slate-100">
            <LogOut className="w-4 h-4" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto bg-slate-50">
        <header className="bg-white border-b border-slate-200 px-8 py-4 flex items-center justify-between sticky top-0 z-10">
          <div className="flex items-center gap-4 flex-1">
            <div className="relative w-96">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input 
                type="text" 
                placeholder="Search influencers, brands, or deals..." 
                className="w-full pl-10 pr-4 py-2 bg-slate-100 border-none rounded-lg text-sm focus:ring-2 focus:ring-indigo-500/20 outline-none"
              />
            </div>
          </div>
          <div className="flex items-center gap-4">
            <button className="p-2 text-slate-400 hover:text-slate-600 relative">
              <Bell className="w-5 h-5" />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full border-2 border-white" />
            </button>
            <button className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors">
              <Plus className="w-4 h-4" /> Add Influencer
            </button>
          </div>
        </header>

        <div className="p-8">
          {activeTab === 'overview' && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-8">
              <div>
                <h1 className="text-2xl font-bold text-slate-900 mb-1">Agency Overview</h1>
                <p className="text-sm text-slate-500">Here's what's happening across your roster today.</p>
              </div>

              {/* KPI Cards */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                {[
                  { label: 'Total Roster', value: '42', trend: '+3 this month', color: 'indigo' },
                  { label: 'Active Deals', value: '18', trend: '$45k pipeline', color: 'purple' },
                  { label: 'Total Reach', value: '12.4M', trend: '+1.2M this month', color: 'emerald' },
                  { label: 'Revenue (YTD)', value: '$124k', trend: '+24% vs last year', color: 'blue' },
                ].map((stat, i) => (
                  <div key={i} className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                    <div className="text-sm font-medium text-slate-500 mb-2">{stat.label}</div>
                    <div className="text-3xl font-bold text-slate-900 mb-1">{stat.value}</div>
                    <div className={`text-xs font-medium text-${stat.color}-600`}>{stat.trend}</div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* Revenue Chart */}
                <div className="lg:col-span-2 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                  <h2 className="text-base font-bold text-slate-900 mb-6">Revenue Growth</h2>
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={mockRevenueData}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                        <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fontSize: 12, fill: '#64748b'}} />
                        <YAxis axisLine={false} tickLine={false} tick={{fontSize: 12, fill: '#64748b'}} tickFormatter={(value) => `$${value}`} />
                        <Tooltip 
                          cursor={{fill: '#f8fafc'}}
                          contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                        />
                        <Bar dataKey="revenue" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Recent Activity */}
                <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                  <h2 className="text-base font-bold text-slate-900 mb-6">Recent Activity</h2>
                  <div className="space-y-6">
                    {[
                      { user: 'Sarah J.', action: 'signed a new deal with', target: 'Gymshark', time: '2h ago' },
                      { user: 'Mike T.', action: 'updated their', target: 'media kit', time: '4h ago' },
                      { user: 'Elena R.', action: 'reached', target: '1M followers on TikTok', time: '5h ago' },
                      { user: 'System', action: 'generated', target: '12 new pitch emails', time: '1d ago' },
                    ].map((act, i) => (
                      <div key={i} className="flex gap-4">
                        <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center flex-shrink-0 text-slate-500 text-xs font-bold">
                          {act.user.charAt(0)}
                        </div>
                        <div>
                          <p className="text-sm text-slate-700">
                            <span className="font-bold text-slate-900">{act.user}</span> {act.action} <span className="font-medium text-indigo-600">{act.target}</span>
                          </p>
                          <p className="text-xs text-slate-400 mt-1">{act.time}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                  <button className="w-full mt-6 py-2 text-sm font-medium text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors">
                    View All Activity
                  </button>
                </div>
              </div>
            </motion.div>
          )}
          
          {activeTab === 'roster' && <RosterTab />}
          {activeTab === 'scouting' && <AdminTalentScoutingTab />}
          {activeTab === 'brands' && <AdminBrandPortalTab />}
          {activeTab === 'deals' && <DealsTab />}
          {activeTab === 'campaigns' && <AdminCampaignsTab />}
          {activeTab === 'contracts' && <AdminContractsTab />}
          {activeTab === 'payments' && <AdminPaymentsTab />}
          {activeTab === 'messages' && <AdminMessagesTab />}
          {activeTab === 'review' && <AdminContentReviewTab />}
          {activeTab === 'analytics' && <AdminAnalyticsTab />}
          {activeTab === 'forecast' && <AdminFinancialForecastingTab />}
          {activeTab === 'ai-tools' && <AdminAIToolsTab runAI={runAI} />}
          {activeTab === 'settings' && <AdminSettingsTab />}
          
          {!['overview', 'roster', 'deals', 'campaigns', 'contracts', 'payments', 'messages', 'review', 'analytics', 'ai-tools', 'settings'].includes(activeTab) && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-center justify-center h-64 text-slate-500">
              {activeTab.charAt(0).toUpperCase() + activeTab.slice(1)} Module Coming Soon
            </motion.div>
          )}
        </div>
      </main>
    </div>
  );
}
