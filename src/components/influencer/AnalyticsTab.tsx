import React from 'react';
import { motion } from 'motion/react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area, BarChart, Bar } from 'recharts';
import { Influencer } from '../../types';
import { TrendingUp, Users, Activity, Eye, Heart, MessageCircle, Share2, Instagram, Youtube, Video, ArrowUpRight, ArrowDownRight } from 'lucide-react';

const mockGrowthData = [
  { name: 'Week 1', followers: 140000, views: 400000 },
  { name: 'Week 2', followers: 141500, views: 420000 },
  { name: 'Week 3', followers: 143200, views: 435000 },
  { name: 'Week 4', followers: 145000, views: 480000 },
];

const mockPlatformData = [
  { name: 'Instagram', engagement: 4.2, views: 120000 },
  { name: 'TikTok', engagement: 6.8, views: 280000 },
  { name: 'YouTube', engagement: 5.1, views: 50000 },
];

const mockSocialTracker = [
  { platform: 'Instagram', handle: '@johndoe', followers: '45.2K', growth: '+1.2K', trend: 'up', icon: Instagram, color: 'pink' },
  { platform: 'TikTok', handle: '@johndoe_tt', followers: '120.5K', growth: '+5.4K', trend: 'up', icon: Video, color: 'indigo' },
  { platform: 'YouTube', handle: 'John Doe Vlogs', followers: '12.8K', growth: '-50', trend: 'down', icon: Youtube, color: 'red' },
];

interface Props {
  user: Influencer;
}

export default function AnalyticsTab({ user }: Props) {
  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-8 relative z-10">
      <div>
        <h2 className="text-2xl font-bold text-white mb-2">Analytics & Growth</h2>
        <p className="text-slate-400">Track your performance across all connected platforms.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        {[
          { label: 'Avg. Engagement', value: '5.4%', icon: Activity, color: 'emerald' },
          { label: 'Total Views (30d)', value: '450K', icon: Eye, color: 'indigo' },
          { label: 'Avg. Likes', value: '12.4K', icon: Heart, color: 'rose' },
          { label: 'Avg. Comments', value: '842', icon: MessageCircle, color: 'blue' },
        ].map((stat, i) => (
          <div key={i} className="bg-white/5 border border-white/10 rounded-2xl p-6 backdrop-blur-xl">
            <div className={`p-2 bg-${stat.color}-500/20 rounded-lg text-${stat.color}-400 w-fit mb-4`}>
              <stat.icon className="w-5 h-5" />
            </div>
            <div className="text-2xl font-bold text-white mb-1">{stat.value}</div>
            <div className="text-xs text-slate-400 uppercase tracking-widest">{stat.label}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Monthly Views Progress */}
        <div className="lg:col-span-2 bg-white/5 border border-white/10 rounded-[2rem] p-8 backdrop-blur-xl">
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-lg font-bold text-white">Monthly Views Progress</h3>
            <div className="px-3 py-1 bg-emerald-500/20 text-emerald-400 text-xs font-bold rounded-full flex items-center gap-1">
              <TrendingUp className="w-3 h-3" /> +12% vs last month
            </div>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={mockGrowthData}>
                <defs>
                  <linearGradient id="colorViews" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.4}/>
                    <stop offset="95%" stopColor="#4f46e5" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#ffffff10" vertical={false} />
                <XAxis dataKey="name" stroke="#ffffff50" axisLine={false} tickLine={false} tick={{fontSize: 12}} />
                <YAxis stroke="#ffffff50" axisLine={false} tickLine={false} tick={{fontSize: 12}} tickFormatter={(val) => `${val / 1000}k`} />
                <Tooltip 
                  contentStyle={{ backgroundColor: '#0f111a', borderColor: '#ffffff10', borderRadius: '12px', color: '#fff' }}
                  itemStyle={{ color: '#fff' }}
                />
                <Area type="monotone" dataKey="views" stroke="#4f46e5" strokeWidth={3} fillOpacity={1} fill="url(#colorViews)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Social Media Tracker */}
        <div className="bg-white/5 border border-white/10 rounded-[2rem] p-8 backdrop-blur-xl flex flex-col">
          <h3 className="text-lg font-bold text-white mb-6">Social Media Tracker</h3>
          <div className="space-y-4 flex-1">
            {mockSocialTracker.map((social, i) => (
              <div key={i} className="flex items-center justify-between p-4 rounded-xl bg-white/5 border border-white/5 hover:bg-white/10 transition-colors">
                <div className="flex items-center gap-4">
                  <div className={`w-10 h-10 rounded-full bg-${social.color}-500/20 flex items-center justify-center text-${social.color}-400`}>
                    <social.icon className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-white">{social.platform}</div>
                    <div className="text-xs text-slate-400">{social.handle}</div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-sm font-bold text-white">{social.followers}</div>
                  <div className={`text-xs font-medium flex items-center justify-end gap-1 ${social.trend === 'up' ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {social.trend === 'up' ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                    {social.growth}
                  </div>
                </div>
              </div>
            ))}
          </div>
          <button className="w-full mt-6 py-3 bg-white/5 hover:bg-white/10 text-white text-sm font-medium rounded-xl transition-colors border border-white/10">
            Connect New Account
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="bg-white/5 border border-white/10 rounded-[2rem] p-8 backdrop-blur-xl">
          <h3 className="text-lg font-bold text-white mb-6">Audience Growth</h3>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={mockGrowthData}>
                <defs>
                  <linearGradient id="colorFollowers" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#ffffff10" vertical={false} />
                <XAxis dataKey="name" stroke="#ffffff50" axisLine={false} tickLine={false} tick={{fontSize: 12}} />
                <YAxis stroke="#ffffff50" axisLine={false} tickLine={false} tick={{fontSize: 12}} tickFormatter={(val) => `${val / 1000}k`} />
                <Tooltip 
                  contentStyle={{ backgroundColor: '#0f111a', borderColor: '#ffffff10', borderRadius: '12px', color: '#fff' }}
                  itemStyle={{ color: '#fff' }}
                />
                <Area type="monotone" dataKey="followers" stroke="#8b5cf6" strokeWidth={3} fillOpacity={1} fill="url(#colorFollowers)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white/5 border border-white/10 rounded-[2rem] p-8 backdrop-blur-xl">
          <h3 className="text-lg font-bold text-white mb-6">Platform Performance</h3>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={mockPlatformData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#ffffff10" vertical={false} />
                <XAxis dataKey="name" stroke="#ffffff50" axisLine={false} tickLine={false} tick={{fontSize: 12}} />
                <YAxis stroke="#ffffff50" axisLine={false} tickLine={false} tick={{fontSize: 12}} tickFormatter={(val) => `${val / 1000}k`} />
                <Tooltip 
                  cursor={{fill: '#ffffff05'}}
                  contentStyle={{ backgroundColor: '#0f111a', borderColor: '#ffffff10', borderRadius: '12px', color: '#fff' }}
                />
                <Bar dataKey="views" fill="#4f46e5" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
