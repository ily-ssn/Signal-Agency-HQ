import React, { useMemo, useState } from 'react';
import {
  Bell,
  Briefcase,
  CheckCircle2,
  FileUp,
  LayoutDashboard,
  LogOut,
  MessageCircle,
  Send,
  User,
} from 'lucide-react';
import { motion } from 'motion/react';
import { Profile, Deal, Task, AppNotification, Message } from '../../types';
import { DEMO_DEALS, DEMO_TASKS, DEMO_NOTIFICATIONS } from '../../data/demoSeed';
import { cn } from '../../lib/utils';

interface Props {
  user: Profile;
  onLogout: () => void;
}

type InfluencerTab =
  | 'overview'
  | 'deals'
  | 'tasks'
  | 'notifications'
  | 'messages'
  | 'files'
  | 'profile';

const seedDeals: Deal[] = DEMO_DEALS.map((deal, index) => ({
  id: `deal-${index + 1}`,
  influencer_id: 'demo-influencer-1',
  brand_name: deal.brand_name,
  platform: deal.platform,
  deliverables: deal.deliverables,
  deadline: deal.deadline,
  amount: deal.amount,
  payment_status: deal.payment_status,
  campaign_status: deal.campaign_status,
  notes: deal.notes,
  proof_required: deal.proof_required,
}));

const seedTasks: Task[] = DEMO_TASKS.map((task, index) => ({
  id: `task-${index + 1}`,
  assigned_to: 'influencer-maya',
  assigned_by: 'admin-shayne',
  related_deal_id: seedDeals[0]?.id ?? null,
  title: task.title,
  description: task.description,
  due_date: task.due_date,
  priority: task.priority,
  status: task.status,
  requires_proof: task.requires_proof,
  completed_at: null,
}));

const seedNotifications: AppNotification[] = DEMO_NOTIFICATIONS.map((item, index) => ({
  id: `notif-${index + 1}`,
  user_id: 'influencer-maya',
  title: item.title,
  message: item.message,
  type: item.type,
  is_read: false,
  related_entity_type: null,
  related_entity_id: null,
  created_at: new Date().toISOString(),
}));

const seedMessages: Message[] = [
  {
    id: 'msg-1',
    sender_id: 'craigsignal',
    recipient_id: 'mayasignal',
    body: 'Please upload the first Luma Skin draft when ready.',
    is_read: false,
    created_at: new Date().toISOString(),
  },
];

const tabs: Array<{ id: InfluencerTab; label: string; icon: React.ComponentType<any> }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'deals', label: 'My Deals', icon: Briefcase },
  { id: 'tasks', label: 'My Tasks', icon: CheckCircle2 },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'messages', label: 'Messages', icon: MessageCircle },
  { id: 'files', label: 'Files', icon: FileUp },
  { id: 'profile', label: 'Profile', icon: User },
];

const card = 'rounded-2xl border border-slate-200 bg-white shadow-sm';
const input =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500';
const buttonPrimary =
  'inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700';
const buttonSecondary =
  'inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50';

export default function InfluencerDashboard({ user, onLogout }: Props) {
  const [activeTab, setActiveTab] = useState<InfluencerTab>('overview');
  const [tasks, setTasks] = useState<Task[]>(seedTasks);
  const [notifications, setNotifications] = useState<AppNotification[]>(seedNotifications);
  const [messages, setMessages] = useState<Message[]>(seedMessages);
  const [uploads, setUploads] = useState<string[]>([]);
  const [messageBody, setMessageBody] = useState('');
  const [bio, setBio] = useState(
    'Lifestyle creator focused on beauty routines, GRWM content, soft luxury visuals, and daily short-form content.'
  );

  const unreadNotifications = useMemo(
    () => notifications.filter((item) => !item.is_read).length,
    [notifications]
  );

  const addNotification = (title: string, message: string, type: 'info' | 'success' | 'warning' = 'info') => {
    setNotifications((prev) => [
      {
        id: `notif-${Date.now()}`,
        user_id: user.id,
        title,
        message,
        type,
        is_read: false,
        related_entity_type: null,
        related_entity_id: null,
        created_at: new Date().toISOString(),
      },
      ...prev,
    ]);
  };

  const toggleTask = (taskId: string) => {
    setTasks((prev) =>
      prev.map((task) =>
        task.id === taskId
          ? {
              ...task,
              status: task.status === 'done' ? 'todo' : 'done',
              completed_at: task.status === 'done' ? null : new Date().toISOString(),
            }
          : task
      )
    );
    addNotification('Task updated', 'Your task status was updated.', 'success');
  };

  const markAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((item) => ({ ...item, is_read: true })));
  };

  const sendMessage = () => {
    if (!messageBody.trim()) return;
    setMessages((prev) => [
      {
        id: `msg-${Date.now()}`,
        sender_id: user.username,
        recipient_id: 'craigsignal',
        body: messageBody,
        is_read: false,
        created_at: new Date().toISOString(),
      },
      ...prev,
    ]);
    addNotification('Message sent', 'Your message was sent to management.', 'info');
    setMessageBody('');
  };

  const uploadProof = () => {
    const fileName = `creator-proof-${uploads.length + 1}.png`;
    setUploads((prev) => [fileName, ...prev]);
    addNotification('Proof uploaded', `${fileName} was uploaded successfully.`, 'success');
  };

  const saveProfile = () => {
    addNotification('Profile updated', 'Your profile details were saved.', 'success');
  };

  return (
    <div className="flex min-h-screen bg-slate-100 text-slate-900">
      <aside className="hidden w-72 shrink-0 border-r border-slate-200 bg-[#0b1220] p-6 text-white md:flex md:flex-col">
        <div className="mb-8 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-600 text-lg font-black">
            S
          </div>
          <div>
            <div className="text-lg font-bold">Signal Agency</div>
            <div className="text-xs uppercase tracking-[0.24em] text-slate-400">Influencer Portal</div>
          </div>
        </div>

        <nav className="flex flex-1 flex-col gap-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'flex items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-medium transition',
                  activeTab === tab.id
                    ? 'bg-white text-slate-900'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                )}
              >
                <Icon className="h-4 w-4" />
                <span className="flex-1">{tab.label}</span>
                {tab.id === 'notifications' && unreadNotifications > 0 && (
                  <span className="rounded-full bg-blue-500 px-2 py-0.5 text-[10px] font-bold text-white">
                    {unreadNotifications}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="mt-6 rounded-2xl border border-white/10 bg-white/5 p-4">
          <div className="text-sm font-semibold">{user.full_name}</div>
          <div className="mt-1 text-xs text-slate-400">Influencer</div>
          <button onClick={onLogout} className="mt-4 inline-flex items-center gap-2 text-sm text-slate-300 hover:text-white">
            <LogOut className="h-4 w-4" />
            Sign out
          </button>
        </div>
      </aside>

      <main className="flex-1 p-5 md:p-8">
        <div className="mb-6">
          <h1 className="text-2xl font-bold">Welcome back, {user.full_name.split(' ')[0]}</h1>
          <p className="text-sm text-slate-500">Your creator workspace with working deal, task, proof, and message actions.</p>
        </div>

        {activeTab === 'overview' && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
            <div className="grid gap-4 md:grid-cols-4">
              {[
                { label: 'My Deals', value: seedDeals.length },
                { label: 'Open Tasks', value: tasks.filter((task) => task.status !== 'done').length },
                { label: 'Unread Alerts', value: unreadNotifications },
                { label: 'Uploads', value: uploads.length },
              ].map((stat) => (
                <div key={stat.label} className={card + ' p-5'}>
                  <div className="text-sm text-slate-500">{stat.label}</div>
                  <div className="mt-2 text-3xl font-bold">{stat.value}</div>
                </div>
              ))}
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <section className={card + ' p-5'}>
                <h2 className="mb-4 text-lg font-semibold">Upcoming Tasks</h2>
                <div className="space-y-3">
                  {tasks.slice(0, 3).map((task) => (
                    <div key={task.id} className="flex items-center justify-between rounded-xl bg-slate-50 p-4">
                      <div>
                        <div className="font-medium">{task.title}</div>
                        <div className="text-sm text-slate-500">{task.priority} priority</div>
                      </div>
                      <button onClick={() => toggleTask(task.id)} className={buttonSecondary}>
                        {task.status === 'done' ? 'Reopen' : 'Complete'}
                      </button>
                    </div>
                  ))}
                </div>
              </section>

              <section className={card + ' p-5'}>
                <h2 className="mb-4 text-lg font-semibold">Quick Actions</h2>
                <div className="flex flex-wrap gap-3">
                  <button onClick={uploadProof} className={buttonPrimary}>
                    <FileUp className="h-4 w-4" />
                    Upload Proof
                  </button>
                  <button onClick={() => setActiveTab('messages')} className={buttonSecondary}>
                    <MessageCircle className="h-4 w-4" />
                    Message Manager
                  </button>
                  <button onClick={() => setActiveTab('profile')} className={buttonSecondary}>
                    <User className="h-4 w-4" />
                    Update Profile
                  </button>
                </div>
              </section>
            </div>
          </motion.div>
        )}

        {activeTab === 'deals' && (
          <div className={card + ' overflow-hidden'}>
            <div className="border-b border-slate-200 p-5">
              <h2 className="text-lg font-semibold">My Deals</h2>
            </div>
            <div className="divide-y divide-slate-200">
              {seedDeals.map((deal) => (
                <div key={deal.id} className="flex flex-col gap-2 p-5 md:flex-row md:items-center md:justify-between">
                  <div>
                    <div className="font-semibold">{deal.brand_name}</div>
                    <div className="text-sm text-slate-500">
                      {deal.platform} · {deal.campaign_status} · ${deal.amount}
                    </div>
                  </div>
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                    {deal.payment_status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'tasks' && (
          <div className={card + ' overflow-hidden'}>
            <div className="border-b border-slate-200 p-5">
              <h2 className="text-lg font-semibold">My Tasks</h2>
            </div>
            <div className="divide-y divide-slate-200">
              {tasks.map((task) => (
                <div key={task.id} className="flex flex-col gap-3 p-5 md:flex-row md:items-center md:justify-between">
                  <div>
                    <div className="font-semibold">{task.title}</div>
                    <div className="text-sm text-slate-500">
                      {task.priority} priority {task.due_date ? `· due ${new Date(task.due_date).toLocaleString()}` : ''}
                    </div>
                  </div>
                  <button onClick={() => toggleTask(task.id)} className={buttonSecondary}>
                    {task.status === 'done' ? 'Reopen Task' : 'Mark Complete'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'notifications' && (
          <div className={card + ' overflow-hidden'}>
            <div className="flex items-center justify-between border-b border-slate-200 p-5">
              <h2 className="text-lg font-semibold">Notifications</h2>
              <button onClick={markAllNotificationsRead} className={buttonSecondary}>
                Mark all read
              </button>
            </div>
            <div className="divide-y divide-slate-200">
              {notifications.map((notification) => (
                <div key={notification.id} className="p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-semibold">{notification.title}</div>
                      <div className="mt-1 text-sm text-slate-500">{notification.message}</div>
                    </div>
                    {!notification.is_read && <span className="mt-1 h-2.5 w-2.5 rounded-full bg-blue-500" />}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'messages' && (
          <div className="space-y-6">
            <section className={card + ' p-5'}>
              <h2 className="mb-4 text-lg font-semibold">Send Message</h2>
              <textarea
                className={input + ' min-h-[120px]'}
                placeholder="Write a message to management..."
                value={messageBody}
                onChange={(e) => setMessageBody(e.target.value)}
              />
              <button onClick={sendMessage} className={buttonPrimary + ' mt-4'}>
                <Send className="h-4 w-4" />
                Send Message
              </button>
            </section>

            <section className={card + ' overflow-hidden'}>
              <div className="border-b border-slate-200 p-5">
                <h2 className="text-lg font-semibold">Recent Messages</h2>
              </div>
              <div className="divide-y divide-slate-200">
                {messages.map((message) => (
                  <div key={message.id} className="p-5">
                    <div className="text-sm font-semibold">
                      {message.sender_id} → {message.recipient_id}
                    </div>
                    <div className="mt-1 text-sm text-slate-600">{message.body}</div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {activeTab === 'files' && (
          <div className="space-y-6">
            <section className={card + ' p-5'}>
              <h2 className="mb-4 text-lg font-semibold">Proof & Files</h2>
              <p className="mb-4 text-sm text-slate-500">This upload button is wired into app state now. Supabase storage can be connected next.</p>
              <button onClick={uploadProof} className={buttonPrimary}>
                <FileUp className="h-4 w-4" />
                Upload Proof
              </button>
            </section>

            <section className={card + ' overflow-hidden'}>
              <div className="border-b border-slate-200 p-5">
                <h2 className="text-lg font-semibold">Uploaded Items</h2>
              </div>
              <div className="divide-y divide-slate-200">
                {uploads.length === 0 ? (
                  <div className="p-5 text-sm text-slate-500">No uploaded proof yet.</div>
                ) : (
                  uploads.map((item) => (
                    <div key={item} className="p-5 text-sm font-medium text-slate-700">
                      {item}
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        )}

        {activeTab === 'profile' && (
          <div className={card + ' p-5'}>
            <h2 className="text-lg font-semibold">Profile</h2>
            <div className="mt-4 grid gap-4">
              <input className={input} value={user.full_name} readOnly />
              <input className={input} value={user.email} readOnly />
              <textarea className={input + ' min-h-[140px]'} value={bio} onChange={(e) => setBio(e.target.value)} />
              <button onClick={saveProfile} className={buttonPrimary}>
                Save Profile
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
