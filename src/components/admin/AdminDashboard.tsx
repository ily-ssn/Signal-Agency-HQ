import React, { useMemo, useState } from 'react';
import {
  Bell,
  Briefcase,
  CheckCircle2,
  FileUp,
  LayoutDashboard,
  LogOut,
  MessageCircle,
  Plus,
  Send,
  Settings,
  Users,
} from 'lucide-react';
import { motion } from 'motion/react';
import { Profile, InfluencerProfile, Deal, Task, AppNotification, Message } from '../../types';
import { DEMO_INFLUENCER, DEMO_DEALS, DEMO_TASKS, DEMO_NOTIFICATIONS } from '../../data/demoSeed';
import { cn } from '../../lib/utils';

interface Props {
  user: Profile;
  onLogout: () => void;
}

type AdminTab =
  | 'overview'
  | 'influencers'
  | 'deals'
  | 'tasks'
  | 'notifications'
  | 'messages'
  | 'files'
  | 'settings';

const seedInfluencer: InfluencerProfile = {
  id: 'demo-influencer-1',
  profile_id: 'demo-profile-1',
  niche: DEMO_INFLUENCER.niche,
  location: DEMO_INFLUENCER.location,
  bio: DEMO_INFLUENCER.bio,
  status: 'active',
  manager_name: DEMO_INFLUENCER.manager_name,
  instagram_handle: DEMO_INFLUENCER.instagram_handle,
  instagram_followers: DEMO_INFLUENCER.instagram_followers,
  tiktok_handle: DEMO_INFLUENCER.tiktok_handle,
  tiktok_followers: DEMO_INFLUENCER.tiktok_followers,
};

const seedDeals: Deal[] = DEMO_DEALS.map((deal, index) => ({
  id: `deal-${index + 1}`,
  influencer_id: seedInfluencer.id,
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
  assigned_to: seedInfluencer.profile_id,
  assigned_by: 'admin-seed',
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
  user_id: 'admin-seed',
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
    recipient_id: 'shaynesignal',
    body: 'Demo influencer profile is ready for review.',
    is_read: false,
    created_at: new Date().toISOString(),
  },
  {
    id: 'msg-2',
    sender_id: 'mayasignal',
    recipient_id: 'shaynesignal',
    body: 'First draft will be uploaded tomorrow morning.',
    is_read: false,
    created_at: new Date().toISOString(),
  },
];

const tabs: Array<{ id: AdminTab; label: string; icon: React.ComponentType<any> }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'influencers', label: 'Influencers', icon: Users },
  { id: 'deals', label: 'Deals', icon: Briefcase },
  { id: 'tasks', label: 'Tasks', icon: CheckCircle2 },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'messages', label: 'Messages', icon: MessageCircle },
  { id: 'files', label: 'Files', icon: FileUp },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const card = 'rounded-2xl border border-slate-200 bg-white shadow-sm';
const input =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500';
const buttonPrimary =
  'inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700';
const buttonSecondary =
  'inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50';

export default function AdminDashboard({ user, onLogout }: Props) {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [influencers, setInfluencers] = useState<InfluencerProfile[]>([seedInfluencer]);
  const [deals, setDeals] = useState<Deal[]>(seedDeals);
  const [tasks, setTasks] = useState<Task[]>(seedTasks);
  const [notifications, setNotifications] = useState<AppNotification[]>(seedNotifications);
  const [messages, setMessages] = useState<Message[]>(seedMessages);
  const [uploads, setUploads] = useState<string[]>([]);

  const [newInfluencerName, setNewInfluencerName] = useState('');
  const [newInfluencerNiche, setNewInfluencerNiche] = useState('');
  const [newInfluencerLocation, setNewInfluencerLocation] = useState('');

  const [newDealBrand, setNewDealBrand] = useState('');
  const [newDealPlatform, setNewDealPlatform] = useState('');
  const [newDealAmount, setNewDealAmount] = useState('');
  const [newDealDeliverables, setNewDealDeliverables] = useState('');

  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskPriority, setNewTaskPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [newTaskDueDate, setNewTaskDueDate] = useState('');

  const [newMessageBody, setNewMessageBody] = useState('');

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

  const handleAddInfluencer = () => {
    if (!newInfluencerName.trim()) return;
    const created: InfluencerProfile = {
      id: `influencer-${Date.now()}`,
      profile_id: `profile-${Date.now()}`,
      niche: newInfluencerNiche || 'Lifestyle',
      location: newInfluencerLocation || 'Not set',
      bio: '',
      status: 'lead',
      manager_name: user.full_name,
      instagram_handle: null,
      instagram_followers: 0,
      tiktok_handle: null,
      tiktok_followers: 0,
      youtube_handle: null,
      youtube_followers: 0,
    };
    setInfluencers((prev) => [created, ...prev]);
    addNotification('Influencer added', `${newInfluencerName} was added to the roster.`, 'success');
    setNewInfluencerName('');
    setNewInfluencerNiche('');
    setNewInfluencerLocation('');
  };

  const handleCreateDeal = () => {
    if (!newDealBrand.trim() || !newDealPlatform.trim()) return;
    const created: Deal = {
      id: `deal-${Date.now()}`,
      influencer_id: influencers[0]?.id ?? null,
      brand_name: newDealBrand,
      platform: newDealPlatform,
      deliverables: newDealDeliverables || 'Deliverables to be confirmed',
      deadline: null,
      amount: Number(newDealAmount || 0),
      payment_status: 'pending',
      campaign_status: 'draft',
      notes: null,
      proof_required: true,
    };
    setDeals((prev) => [created, ...prev]);
    addNotification('Deal created', `${newDealBrand} was added to deals.`, 'success');
    setNewDealBrand('');
    setNewDealPlatform('');
    setNewDealAmount('');
    setNewDealDeliverables('');
  };

  const handleAssignTask = () => {
    if (!newTaskTitle.trim()) return;
    const created: Task = {
      id: `task-${Date.now()}`,
      assigned_to: influencers[0]?.profile_id ?? 'demo-profile-1',
      assigned_by: user.id,
      related_deal_id: deals[0]?.id ?? null,
      title: newTaskTitle,
      description: '',
      due_date: newTaskDueDate || null,
      priority: newTaskPriority,
      status: 'todo',
      requires_proof: true,
      completed_at: null,
    };
    setTasks((prev) => [created, ...prev]);
    addNotification('Task assigned', `${newTaskTitle} was assigned.`, 'success');
    setNewTaskTitle('');
    setNewTaskPriority('medium');
    setNewTaskDueDate('');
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
  };

  const markAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((item) => ({ ...item, is_read: true })));
  };

  const handleSendMessage = () => {
    if (!newMessageBody.trim()) return;
    setMessages((prev) => [
      {
        id: `msg-${Date.now()}`,
        sender_id: user.username,
        recipient_id: 'mayasignal',
        body: newMessageBody,
        is_read: false,
        created_at: new Date().toISOString(),
      },
      ...prev,
    ]);
    addNotification('Message sent', 'Your message was sent successfully.', 'info');
    setNewMessageBody('');
  };

  const handleFakeUpload = () => {
    const fileName = `proof-upload-${uploads.length + 1}.png`;
    setUploads((prev) => [fileName, ...prev]);
    addNotification('File uploaded', `${fileName} was added to files.`, 'success');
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
            <div className="text-xs uppercase tracking-[0.24em] text-slate-400">Admin Console</div>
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
          <div className="mt-1 text-xs text-slate-400">
            {user.access_level === 'owner' ? 'Owner Admin' : 'Admin'}
          </div>
          <button onClick={onLogout} className="mt-4 inline-flex items-center gap-2 text-sm text-slate-300 hover:text-white">
            <LogOut className="h-4 w-4" />
            Sign out
          </button>
        </div>
      </aside>

      <main className="flex-1 p-5 md:p-8">
        <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-2xl font-bold">Signal Agency</h1>
            <p className="text-sm text-slate-500">Admin dashboard with working core actions.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button onClick={handleAddInfluencer} className={buttonPrimary}>
              <Plus className="h-4 w-4" />
              Add Influencer
            </button>
            <button onClick={handleCreateDeal} className={buttonSecondary}>
              <Briefcase className="h-4 w-4" />
              Create Deal
            </button>
            <button onClick={handleAssignTask} className={buttonSecondary}>
              <CheckCircle2 className="h-4 w-4" />
              Assign Task
            </button>
          </div>
        </div>

        {activeTab === 'overview' && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
            <div className="grid gap-4 md:grid-cols-4">
              {[
                { label: 'Influencers', value: influencers.length },
                { label: 'Deals', value: deals.length },
                { label: 'Open Tasks', value: tasks.filter((task) => task.status !== 'done').length },
                { label: 'Unread Alerts', value: unreadNotifications },
              ].map((stat) => (
                <div key={stat.label} className={card + ' p-5'}>
                  <div className="text-sm text-slate-500">{stat.label}</div>
                  <div className="mt-2 text-3xl font-bold">{stat.value}</div>
                </div>
              ))}
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <section className={card + ' p-5'}>
                <h2 className="mb-4 text-lg font-semibold">Quick Add Influencer</h2>
                <div className="grid gap-3">
                  <input
                    className={input}
                    placeholder="Influencer name"
                    value={newInfluencerName}
                    onChange={(e) => setNewInfluencerName(e.target.value)}
                  />
                  <input
                    className={input}
                    placeholder="Niche"
                    value={newInfluencerNiche}
                    onChange={(e) => setNewInfluencerNiche(e.target.value)}
                  />
                  <input
                    className={input}
                    placeholder="Location"
                    value={newInfluencerLocation}
                    onChange={(e) => setNewInfluencerLocation(e.target.value)}
                  />
                  <button onClick={handleAddInfluencer} className={buttonPrimary}>
                    <Users className="h-4 w-4" />
                    Save Influencer
                  </button>
                </div>
              </section>

              <section className={card + ' p-5'}>
                <h2 className="mb-4 text-lg font-semibold">Quick Create Deal</h2>
                <div className="grid gap-3">
                  <input
                    className={input}
                    placeholder="Brand name"
                    value={newDealBrand}
                    onChange={(e) => setNewDealBrand(e.target.value)}
                  />
                  <input
                    className={input}
                    placeholder="Platform"
                    value={newDealPlatform}
                    onChange={(e) => setNewDealPlatform(e.target.value)}
                  />
                  <input
                    className={input}
                    placeholder="Amount"
                    value={newDealAmount}
                    onChange={(e) => setNewDealAmount(e.target.value)}
                  />
                  <textarea
                    className={input + ' min-h-[100px]'}
                    placeholder="Deliverables"
                    value={newDealDeliverables}
                    onChange={(e) => setNewDealDeliverables(e.target.value)}
                  />
                  <button onClick={handleCreateDeal} className={buttonPrimary}>
                    <Briefcase className="h-4 w-4" />
                    Save Deal
                  </button>
                </div>
              </section>
            </div>
          </motion.div>
        )}

        {activeTab === 'influencers' && (
          <div className={card + ' overflow-hidden'}>
            <div className="border-b border-slate-200 p-5">
              <h2 className="text-lg font-semibold">Influencer Roster</h2>
            </div>
            <div className="divide-y divide-slate-200">
              {influencers.map((influencer) => (
                <div key={influencer.id} className="flex flex-col gap-2 p-5 md:flex-row md:items-center md:justify-between">
                  <div>
                    <div className="font-semibold">{influencer.manager_name ? DEMO_INFLUENCER.full_name : 'Unnamed Influencer'}</div>
                    <div className="text-sm text-slate-500">
                      {influencer.niche || 'No niche'} · {influencer.location || 'No location'}
                    </div>
                  </div>
                  <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                    {influencer.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'deals' && (
          <div className={card + ' overflow-hidden'}>
            <div className="border-b border-slate-200 p-5">
              <h2 className="text-lg font-semibold">Deals</h2>
            </div>
            <div className="divide-y divide-slate-200">
              {deals.map((deal) => (
                <div key={deal.id} className="flex flex-col gap-2 p-5 md:flex-row md:items-center md:justify-between">
                  <div>
                    <div className="font-semibold">{deal.brand_name}</div>
                    <div className="text-sm text-slate-500">
                      {deal.platform} · ${deal.amount} · {deal.campaign_status}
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
          <div className="space-y-6">
            <section className={card + ' p-5'}>
              <h2 className="mb-4 text-lg font-semibold">Assign Task</h2>
              <div className="grid gap-3 md:grid-cols-3">
                <input
                  className={input}
                  placeholder="Task title"
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                />
                <select
                  className={input}
                  value={newTaskPriority}
                  onChange={(e) => setNewTaskPriority(e.target.value as 'low' | 'medium' | 'high')}
                >
                  <option value="low">Low priority</option>
                  <option value="medium">Medium priority</option>
                  <option value="high">High priority</option>
                </select>
                <input
                  className={input}
                  type="datetime-local"
                  value={newTaskDueDate}
                  onChange={(e) => setNewTaskDueDate(e.target.value)}
                />
              </div>
              <button onClick={handleAssignTask} className={buttonPrimary + ' mt-4'}>
                <Plus className="h-4 w-4" />
                Add Task
              </button>
            </section>

            <section className={card + ' overflow-hidden'}>
              <div className="border-b border-slate-200 p-5">
                <h2 className="text-lg font-semibold">Task List</h2>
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
            </section>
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
                placeholder="Write a message to an influencer..."
                value={newMessageBody}
                onChange={(e) => setNewMessageBody(e.target.value)}
              />
              <button onClick={handleSendMessage} className={buttonPrimary + ' mt-4'}>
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
              <h2 className="mb-4 text-lg font-semibold">Files</h2>
              <p className="mb-4 text-sm text-slate-500">Storage can be wired next. This button already triggers app state and notifications.</p>
              <button onClick={handleFakeUpload} className={buttonPrimary}>
                <FileUp className="h-4 w-4" />
                Upload Proof / File
              </button>
            </section>

            <section className={card + ' overflow-hidden'}>
              <div className="border-b border-slate-200 p-5">
                <h2 className="text-lg font-semibold">Uploaded Items</h2>
              </div>
              <div className="divide-y divide-slate-200">
                {uploads.length === 0 ? (
                  <div className="p-5 text-sm text-slate-500">No uploaded files yet.</div>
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

        {activeTab === 'settings' && (
          <div className={card + ' p-5'}>
            <h2 className="text-lg font-semibold">Settings</h2>
            <p className="mt-2 text-sm text-slate-500">
              Owner/admin permissions are recognized here. Deeper settings can be wired next.
            </p>
            <div className="mt-4 rounded-xl bg-slate-100 p-4 text-sm text-slate-700">
              Signed in as <span className="font-semibold">{user.full_name}</span> ({user.access_level})
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
