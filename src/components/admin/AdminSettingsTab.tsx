import React, { useState } from 'react';
import { motion } from 'motion/react';
import { User, Bell, Shield, CreditCard, Save, CheckCircle2 } from 'lucide-react';

export default function AdminSettingsTab() {
  const [activeSection, setActiveSection] = useState('profile');
  const [saved, setSaved] = useState(false);

  const handleSave = () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  const sections = [
    { id: 'profile', name: 'Agency Profile', icon: User },
    { id: 'notifications', name: 'Notifications', icon: Bell },
    { id: 'security', name: 'Security', icon: Shield },
    { id: 'billing', name: 'Billing & Plans', icon: CreditCard },
  ];

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Agency Settings</h2>
          <p className="text-sm text-slate-500">Manage your agency profile, team, and preferences.</p>
        </div>
        <button 
          onClick={handleSave}
          className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg transition-colors flex items-center gap-2 shadow-sm"
        >
          {saved ? <CheckCircle2 className="w-4 h-4" /> : <Save className="w-4 h-4" />}
          {saved ? 'Saved' : 'Save Changes'}
        </button>
      </div>

      <div className="flex flex-col md:flex-row gap-8">
        {/* Sidebar */}
        <div className="w-full md:w-64 shrink-0 space-y-1">
          {sections.map((section) => (
            <button
              key={section.id}
              onClick={() => setActiveSection(section.id)}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-colors ${activeSection === section.id ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}`}
            >
              <section.icon className={`w-5 h-5 ${activeSection === section.id ? 'text-indigo-600' : 'text-slate-400'}`} />
              {section.name}
            </button>
          ))}
        </div>

        {/* Content Area */}
        <div className="flex-1 bg-white border border-slate-200 rounded-2xl p-8 shadow-sm">
          {activeSection === 'profile' && (
            <div className="space-y-6">
              <h3 className="text-lg font-bold text-slate-900 mb-6">Agency Profile</h3>
              
              <div className="flex items-center gap-6 mb-8">
                <div className="w-24 h-24 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600 font-bold text-2xl border-4 border-white shadow-md">
                  SA
                </div>
                <div>
                  <button className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-medium rounded-lg transition-colors shadow-sm mb-2">
                    Upload Logo
                  </button>
                  <p className="text-xs text-slate-500">JPG, GIF or PNG. Max size of 800K</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Agency Name</label>
                  <input type="text" defaultValue="Signal Agency" className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-slate-900 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Contact Email</label>
                  <input type="email" defaultValue="hello@signalagency.com" className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-slate-900 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all" />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-2">Website</label>
                  <input type="url" defaultValue="https://signalagency.com" className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-slate-900 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all" />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-2">Bio</label>
                  <textarea rows={4} defaultValue="We represent the top 1% of digital creators globally." className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-slate-900 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all" />
                </div>
              </div>
            </div>
          )}

          {activeSection === 'notifications' && (
            <div className="space-y-6">
              <h3 className="text-lg font-bold text-slate-900 mb-6">Notification Preferences</h3>
              
              <div className="space-y-4">
                {[
                  { title: 'New Deal Inquiries', desc: 'Get notified when a brand submits a new inquiry.' },
                  { title: 'Contract Signatures', desc: 'Get notified when an influencer signs a contract.' },
                  { title: 'Weekly Reports', desc: 'Receive a weekly summary of agency performance.' },
                  { title: 'Influencer Milestones', desc: 'Get notified when an influencer hits a follower milestone.' },
                ].map((item, i) => (
                  <div key={i} className="flex items-center justify-between p-4 rounded-xl border border-slate-100 hover:bg-slate-50 transition-colors">
                    <div>
                      <h4 className="text-sm font-medium text-slate-900">{item.title}</h4>
                      <p className="text-xs text-slate-500">{item.desc}</p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input type="checkbox" value="" className="sr-only peer" defaultChecked={i < 3} />
                      <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-indigo-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
                    </label>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeSection === 'security' && (
            <div className="space-y-6">
              <h3 className="text-lg font-bold text-slate-900 mb-6">Security Settings</h3>
              
              <div className="space-y-6">
                <div>
                  <h4 className="text-sm font-medium text-slate-900 mb-2">Change Password</h4>
                  <div className="space-y-4">
                    <input type="password" placeholder="Current Password" className="w-full max-w-md bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-slate-900 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all" />
                    <input type="password" placeholder="New Password" className="w-full max-w-md bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-slate-900 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all" />
                    <button className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-medium rounded-lg transition-colors shadow-sm">
                      Update Password
                    </button>
                  </div>
                </div>

                <div className="pt-6 border-t border-slate-100">
                  <h4 className="text-sm font-medium text-slate-900 mb-2">Two-Factor Authentication</h4>
                  <p className="text-sm text-slate-500 mb-4">Add an extra layer of security to your account.</p>
                  <button className="px-4 py-2 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-sm font-medium rounded-lg transition-colors">
                    Enable 2FA
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeSection === 'billing' && (
            <div className="space-y-6">
              <h3 className="text-lg font-bold text-slate-900 mb-6">Billing & Plans</h3>
              
              <div className="p-6 rounded-2xl border border-indigo-100 bg-indigo-50 relative overflow-hidden">
                <div className="absolute top-0 right-0 p-4">
                  <span className="px-3 py-1 bg-indigo-100 text-indigo-700 text-xs font-bold rounded-full uppercase tracking-wider">Active Plan</span>
                </div>
                <h4 className="text-xl font-bold text-indigo-900 mb-2">Agency Pro</h4>
                <p className="text-indigo-700 text-sm mb-6">Unlimited influencers, advanced analytics, and custom branding.</p>
                <div className="flex items-end gap-2 mb-6">
                  <span className="text-4xl font-bold text-indigo-900">$299</span>
                  <span className="text-indigo-700 mb-1">/month</span>
                </div>
                <button className="px-4 py-2 bg-white text-indigo-600 hover:bg-indigo-50 text-sm font-medium rounded-lg transition-colors shadow-sm">
                  Manage Subscription
                </button>
              </div>

              <div className="pt-6">
                <h4 className="text-sm font-medium text-slate-900 mb-4">Payment Methods</h4>
                <div className="flex items-center justify-between p-4 rounded-xl border border-slate-200">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-8 bg-slate-100 rounded flex items-center justify-center border border-slate-200">
                      <CreditCard className="w-5 h-5 text-slate-400" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-slate-900">Visa ending in 4242</p>
                      <p className="text-xs text-slate-500">Expires 12/25</p>
                    </div>
                  </div>
                  <button className="text-sm text-indigo-600 hover:text-indigo-700 font-medium">Edit</button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
