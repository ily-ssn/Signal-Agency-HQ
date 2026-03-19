import React, { useState } from 'react';
import { motion } from 'motion/react';
import { User, Bell, Shield, CreditCard, Save, CheckCircle2, Instagram, Youtube, Video, Link as LinkIcon } from 'lucide-react';
import { Influencer } from '../../types';

interface Props {
  user: Influencer;
}

export default function InfluencerSettingsTab({ user }: Props) {
  const [activeSection, setActiveSection] = useState('profile');
  const [saved, setSaved] = useState(false);

  const handleSave = () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  const sections = [
    { id: 'profile', name: 'My Profile', icon: User },
    { id: 'socials', name: 'Connected Accounts', icon: LinkIcon },
    { id: 'notifications', name: 'Notifications', icon: Bell },
    { id: 'security', name: 'Security', icon: Shield },
    { id: 'payouts', name: 'Payout Details', icon: CreditCard },
  ];

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-8 relative z-10">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold text-white mb-2">Settings</h2>
          <p className="text-slate-400">Manage your profile, connected accounts, and preferences.</p>
        </div>
        <button 
          onClick={handleSave}
          className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-bold rounded-xl transition-colors flex items-center gap-2 shadow-[0_0_20px_rgba(79,70,229,0.3)]"
        >
          {saved ? <CheckCircle2 className="w-4 h-4" /> : <Save className="w-4 h-4" />}
          {saved ? 'Saved' : 'Save Changes'}
        </button>
      </div>

      <div className="flex flex-col md:flex-row gap-8">
        {/* Sidebar */}
        <div className="w-full md:w-64 shrink-0 space-y-2">
          {sections.map((section) => (
            <button
              key={section.id}
              onClick={() => setActiveSection(section.id)}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold transition-all ${activeSection === section.id ? 'bg-indigo-600 text-white shadow-[0_0_15px_rgba(79,70,229,0.3)]' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`}
            >
              <section.icon className={`w-5 h-5 ${activeSection === section.id ? 'text-white' : 'text-slate-500'}`} />
              {section.name}
            </button>
          ))}
        </div>

        {/* Content Area */}
        <div className="flex-1 bg-white/5 border border-white/10 rounded-[2rem] p-8 backdrop-blur-xl">
          {activeSection === 'profile' && (
            <div className="space-y-6">
              <h3 className="text-lg font-bold text-white mb-6">Public Profile</h3>
              
              <div className="flex items-center gap-6 mb-8">
                <img src={user.avatar} alt={user.name} className="w-24 h-24 rounded-full object-cover border-4 border-white/10" />
                <div>
                  <button className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white text-sm font-medium rounded-lg transition-colors border border-white/10 mb-2">
                    Change Avatar
                  </button>
                  <p className="text-xs text-slate-400">JPG, GIF or PNG. Max size of 800K</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">Display Name</label>
                  <input type="text" defaultValue={user.name} className="w-full bg-black/20 border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">Email Address</label>
                  <input type="email" defaultValue={user.email} className="w-full bg-black/20 border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all" />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-slate-300 mb-2">Bio</label>
                  <textarea rows={4} defaultValue="Lifestyle & Fashion creator based in LA." className="w-full bg-black/20 border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all" />
                </div>
              </div>
            </div>
          )}

          {activeSection === 'socials' && (
            <div className="space-y-6">
              <h3 className="text-lg font-bold text-white mb-6">Connected Accounts</h3>
              <p className="text-sm text-slate-400 mb-6">Connect your social media accounts to enable automatic analytics tracking and AI insights.</p>
              
              <div className="space-y-4">
                {[
                  { name: 'Instagram', icon: Instagram, connected: true, handle: '@johndoe', color: 'pink' },
                  { name: 'TikTok', icon: Video, connected: true, handle: '@johndoe_tt', color: 'indigo' },
                  { name: 'YouTube', icon: Youtube, connected: false, handle: '', color: 'red' },
                ].map((social, i) => (
                  <div key={i} className="flex items-center justify-between p-4 rounded-xl bg-black/20 border border-white/10">
                    <div className="flex items-center gap-4">
                      <div className={`w-10 h-10 rounded-full bg-${social.color}-500/20 flex items-center justify-center text-${social.color}-400`}>
                        <social.icon className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-sm font-bold text-white">{social.name}</div>
                        {social.connected ? (
                          <div className="text-xs text-emerald-400">Connected as {social.handle}</div>
                        ) : (
                          <div className="text-xs text-slate-500">Not connected</div>
                        )}
                      </div>
                    </div>
                    <button className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors ${social.connected ? 'bg-white/5 hover:bg-white/10 text-white border border-white/10' : 'bg-indigo-600 hover:bg-indigo-500 text-white'}`}>
                      {social.connected ? 'Disconnect' : 'Connect'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeSection === 'notifications' && (
            <div className="space-y-6">
              <h3 className="text-lg font-bold text-white mb-6">Notification Preferences</h3>
              
              <div className="space-y-4">
                {[
                  { title: 'New Brand Deals', desc: 'Get notified when your manager pitches a new deal.' },
                  { title: 'Task Reminders', desc: 'Get notified about upcoming deliverables and deadlines.' },
                  { title: 'AI Insights', desc: 'Receive weekly AI-generated performance insights.' },
                  { title: 'Agency Announcements', desc: 'Important updates from Signal Agency.' },
                ].map((item, i) => (
                  <div key={i} className="flex items-center justify-between p-4 rounded-xl bg-black/20 border border-white/10">
                    <div>
                      <h4 className="text-sm font-bold text-white">{item.title}</h4>
                      <p className="text-xs text-slate-400">{item.desc}</p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input type="checkbox" value="" className="sr-only peer" defaultChecked={i < 3} />
                      <div className="w-11 h-6 bg-white/10 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-500"></div>
                    </label>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeSection === 'security' && (
            <div className="space-y-6">
              <h3 className="text-lg font-bold text-white mb-6">Security Settings</h3>
              
              <div className="space-y-6">
                <div>
                  <h4 className="text-sm font-bold text-white mb-4">Change Password</h4>
                  <div className="space-y-4">
                    <input type="password" placeholder="Current Password" className="w-full max-w-md bg-black/20 border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all" />
                    <input type="password" placeholder="New Password" className="w-full max-w-md bg-black/20 border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all" />
                    <button className="px-6 py-2.5 bg-white/10 hover:bg-white/20 text-white text-sm font-bold rounded-xl transition-colors border border-white/10">
                      Update Password
                    </button>
                  </div>
                </div>

                <div className="pt-6 border-t border-white/10">
                  <h4 className="text-sm font-bold text-white mb-2">Two-Factor Authentication</h4>
                  <p className="text-sm text-slate-400 mb-4">Add an extra layer of security to your account.</p>
                  <button className="px-6 py-2.5 bg-indigo-600/20 text-indigo-400 hover:bg-indigo-600/30 text-sm font-bold rounded-xl transition-colors border border-indigo-500/30">
                    Enable 2FA
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeSection === 'payouts' && (
            <div className="space-y-6">
              <h3 className="text-lg font-bold text-white mb-6">Payout Details</h3>
              <p className="text-sm text-slate-400 mb-6">Manage how you receive payments for your brand deals.</p>
              
              <div className="p-6 rounded-2xl border border-indigo-500/30 bg-indigo-500/10 relative overflow-hidden">
                <div className="absolute top-0 right-0 p-4">
                  <span className="px-3 py-1 bg-emerald-500/20 text-emerald-400 text-xs font-bold rounded-full uppercase tracking-wider">Default</span>
                </div>
                <h4 className="text-lg font-bold text-white mb-1">Bank Transfer (ACH)</h4>
                <p className="text-slate-400 text-sm mb-6">Chase Bank **** 1234</p>
                <div className="flex items-center gap-4">
                  <button className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white text-sm font-medium rounded-lg transition-colors border border-white/10">
                    Edit Details
                  </button>
                </div>
              </div>

              <button className="w-full py-4 border border-dashed border-white/20 rounded-2xl text-slate-400 hover:text-white hover:border-white/40 hover:bg-white/5 transition-all flex items-center justify-center gap-2 font-medium text-sm">
                + Add New Payment Method
              </button>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
