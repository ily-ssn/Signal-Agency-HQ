import React, { useEffect, useMemo, useState } from 'react';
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
import { Profile, Deal, Task, AppNotification, Message, InfluencerProfile } from '../../types';
import { DEMO_DEALS, DEMO_TASKS, DEMO_NOTIFICATIONS } from '../../data/demoSeed';
import { supabase } from '../../lib/supabaseClient';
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

const baseInfluencerSeed: InfluencerProfile = {
  id: 'demo-influencer-1',
  profile_id: 'influencer-maya',
  niche: 'Beauty / Lifestyle',
  location: 'London, UK',
  bio: 'Lifestyle creator focused on beauty routines, GRWM content, soft luxury visuals, and daily short-form content.',
  status: 'active',
  manager_name: 'Craig Henderson',
  instagram_handle: '@mayathompson',
  instagram_followers: 84200,
  tiktok_handle: '@mayaeditsdaily',
  tiktok_followers: 129000,
  youtube_handle: null,
  youtube_followers: null,
};

const seedDeals: Deal[] = DEMO_DEALS.map((deal, index) => ({
  id: `deal-${index + 1}`,
  influencer_id: baseInfluencerSeed.id,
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
    sender_id: 'admin-craig',
    recipient_id: 'influencer-maya',
    body: 'Please upload the first Luma Skin draft when ready.',
    is_read: false,
    created_at: new Date().toISOString(),
  },
];

function readLocalJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export default function InfluencerDashboard({ user, onLogout }: Props) {
  const LOCAL_KEYS = {
    influencer: `signal_influencer_profile_${user.username}`,
    deals: `signal_influencer_deals_${user.username}`,
    tasks: `signal_influencer_tasks_${user.username}`,
    notifications: `signal_influencer_notifications_${user.username}`,
    messages: `signal_influencer_messages_${user.username}`,
    uploads: `signal_influencer_uploads_${user.username}`,
  };

  const [activeTab, setActiveTab] = useState<InfluencerTab>('overview');
  const [backendMode, setBackendMode] = useState<'supabase' | 'local'>('local');
  const [statusText, setStatusText] = useState('Loading workspace...');

  const [influencerProfile, setInfluencerProfile] = useState<InfluencerProfile>({
    ...baseInfluencerSeed,
    profile_id: user.id,
  });
  const [deals, setDeals] = useState<Deal[]>(seedDeals);
  const [tasks, setTasks] = useState<Task[]>(seedTasks);
  const [notifications, setNotifications] = useState<AppNotification[]>(seedNotifications);
  const [messages, setMessages] = useState<Message[]>(seedMessages);
  const [uploads, setUploads] = useState<string[]>([]);
  const [nameMap, setNameMap] = useState<Record<string, string>>({ [user.id]: user.full_name });
  const [adminRecipientId, setAdminRecipientId] = useState<string | null>(null);

  const [messageBody, setMessageBody] = useState('');
  const [fullName, setFullName] = useState(user.full_name);
  const [bio, setBio] = useState(baseInfluencerSeed.bio || '');
  const [location, setLocation] = useState(baseInfluencerSeed.location || '');
  const [niche, setNiche] = useState(baseInfluencerSeed.niche || '');

  const unreadNotifications = useMemo(
    () => notifications.filter((item) => !item.is_read).length,
    [notifications]
  );

  useEffect(() => {
    const loadData = async () => {
      try {
        const profilesRes = await supabase
          .from('profiles')
          .select('id, full_name, role, access_level')
          .order('created_at', { ascending: true });

        if (profilesRes.error) throw profilesRes.error;

        const nextNameMap: Record<string, string> = {};
        let firstAdminId: string | null = null;

        (profilesRes.data ?? []).forEach((row: any) => {
          nextNameMap[row.id] = row.full_name;
          if (!firstAdminId && row.role === 'admin') firstAdminId = row.id;
        });

        setNameMap((prev) => ({ ...prev, ...nextNameMap }));
        setAdminRecipientId(firstAdminId);

        const influencerRes = await supabase
          .from('influencers')
          .select('*')
          .eq('profile_id', user.id)
          .maybeSingle();

        if (influencerRes.error && influencerRes.status !== 406) throw influencerRes.error;

        const liveInfluencer = influencerRes.data as InfluencerProfile | null;

        if (liveInfluencer) {
          setInfluencerProfile(liveInfluencer);
          setBio(liveInfluencer.bio || '');
          setLocation(liveInfluencer.location || '');
          setNiche(liveInfluencer.niche || '');
        } else {
          setInfluencerProfile(readLocalJSON(LOCAL_KEYS.influencer, { ...baseInfluencerSeed, profile_id: user.id }));
        }

        const [dealsRes, tasksRes, notificationsRes, messagesRes] = await Promise.all([
          liveInfluencer
            ? supabase.from('deals').select('*').eq('influencer_id', liveInfluencer.id).order('created_at', { ascending: false })
            : Promise.resolve({ data: [], error: null } as any),
          supabase.from('tasks').select('*').eq('assigned_to', user.id).order('created_at', { ascending: false }),
          supabase.from('notifications').select('*').eq('user_id', user.id).order('created_at', { ascending: false }),
          supabase
            .from('messages')
            .select('*')
            .or(`sender_id.eq.${user.id},recipient_id.eq.${user.id}`)
            .order('created_at', { ascending: false }),
        ]);

        const hasHardError = [dealsRes, tasksRes, notificationsRes, messagesRes].some((res: any) => res.error);
        if (hasHardError) throw new Error('Supabase read blocked or unavailable');

        setDeals((dealsRes.data as Deal[])?.length ? (dealsRes.data as Deal[]) : readLocalJSON(LOCAL_KEYS.deals, seedDeals));
        setTasks((tasksRes.data as Task[])?.length ? (tasksRes.data as Task[]) : readLocalJSON(LOCAL_KEYS.tasks, seedTasks));
        setNotifications(
          (notificationsRes.data as AppNotification[])?.length
            ? (notificationsRes.data as AppNotification[])
            : readLocalJSON(LOCAL_KEYS.notifications, seedNotifications)
        );
        setMessages(
          (messagesRes.data as Message[])?.length ? (messagesRes.data as Message[]) : readLocalJSON(LOCAL_KEYS.messages, seedMessages)
        );
        setUploads(readLocalJSON(LOCAL_KEYS.uploads, []));
        setBackendMode('supabase');
        setStatusText('Connected to Supabase.');
      } catch {
        setInfluencerProfile(readLocalJSON(LOCAL_KEYS.influencer, { ...baseInfluencerSeed, profile_id: user.id }));
        setDeals(readLocalJSON(LOCAL_KEYS.deals, seedDeals));
        setTasks(readLocalJSON(LOCAL_KEYS.tasks, seedTasks));
        setNotifications(readLocalJSON(LOCAL_KEYS.notifications, seedNotifications));
        setMessages(readLocalJSON(LOCAL_KEYS.messages, seedMessages));
        setUploads(readLocalJSON(LOCAL_KEYS.uploads, []));
        setBackendMode('local');
        setStatusText('Demo mode: saving locally because live rows are not fully connected yet.');
      }
    };

    loadData();
  }, [user.id, user.username]);

  useEffect(() => {
    localStorage.setItem(LOCAL_KEYS.influencer, JSON.stringify(influencerProfile));
  }, [LOCAL_KEYS.influencer, influencerProfile]);

  useEffect(() => {
    localStorage.setItem(LOCAL_KEYS.deals, JSON.stringify(deals));
  }, [LOCAL_KEYS.deals, deals]);

  useEffect(() => {
    localStorage.setItem(LOCAL_KEYS.tasks, JSON.stringify(tasks));
  }, [LOCAL_KEYS.tasks, tasks]);

  useEffect(() => {
    localStorage.setItem(LOCAL_KEYS.notifications, JSON.stringify(notifications));
  }, [LOCAL_KEYS.notifications, notifications]);

  useEffect(() => {
    localStorage.setItem(LOCAL_KEYS.messages, JSON.stringify(messages));
  }, [LOCAL_KEYS.messages, messages]);

  useEffect(() => {
    localStorage.setItem(LOCAL_KEYS.uploads, JSON.stringify(uploads));
  }, [LOCAL_KEYS.uploads, uploads]);

  const createNotification = async (
    title: string,
    message: string,
    type: 'info' | 'success' | 'warning' = 'info'
  ) => {
    const localNotification: AppNotification = {
      id: `notif-${Date.now()}`,
      user_id: user.id,
      title,
      message,
      type,
      is_read: false,
      related_entity_type: null,
      related_entity_id: null,
      created_at: new Date().toISOString(),
    };

    setNotifications((prev) => [localNotification, ...prev]);

    if (backendMode !== 'supabase') return;

    const { data, error } = await supabase
      .from('notifications')
      .insert({
        user_id: user.id,
        title,
        message,
        type,
        is_read: false,
      })
      .select()
      .single();

    if (!error && data) {
      setNotifications((prev) => [data as AppNotification, ...prev.filter((item) => item.id !== localNotification.id)]);
    }
  };

  const toggleTask = async (taskId: string) => {
    const current = tasks.find((task) => task.id === taskId);
    if (!current) return;

    const nextStatus = current.status === 'done' ? 'todo' : 'done';
    const nextCompletedAt = current.status === 'done' ? null : new Date().toISOString();

    setTasks((prev) =>
      prev.map((task) =>
        task.id === taskId ? { ...task, status: nextStatus, completed_at: nextCompletedAt } : task
      )
    );

    if (backendMode === 'supabase' && !taskId.startsWith('task-')) {
      const { error } = await supabase
        .from('tasks')
        .update({ status: nextStatus, completed_at: nextCompletedAt })
        .eq('id', taskId);

      if (error) {
        setBackendMode('local');
        setStatusText('Task status changed locally because Supabase blocked the update.');
      }
    }

    await createNotification('Task updated', 'Your task status was updated.', 'success');
  };

  const markAllNotificationsRead = async () => {
    setNotifications((prev) => prev.map((item) => ({ ...item, is_read: true })));

    if (backendMode === 'supabase') {
      const ids = notifications.filter((item) => !item.is_read && !item.id.startsWith('notif-')).map((item) => item.id);
      if (ids.length) {
        const { error } = await supabase.from('notifications').update({ is_read: true }).in('id', ids);
        if (error) {
          setBackendMode('local');
          setStatusText('Notifications updated locally because Supabase blocked the write.');
        }
      }
    }
  };

  const sendMessage = async () => {
    if (!messageBody.trim()) return;

    const localMessage: Message = {
      id: `msg-${Date.now()}`,
      sender_id: user.id,
      recipient_id: adminRecipientId || user.id,
      body: messageBody,
      is_read: false,
      created_at: new Date().toISOString(),
    };

    setMessages((prev) => [localMessage, ...prev]);

    if (backendMode === 'supabase') {
      const { data, error } = await supabase
        .from('messages')
        .insert({
          sender_id: user.id,
          recipient_id: adminRecipientId || user.id,
          body: messageBody,
          is_read: false,
        })
        .select()
        .single();

      if (!error && data) {
        setMessages((prev) => [data as Message, ...prev.filter((row) => row.id !== localMessage.id)]);
      } else {
        setBackendMode('local');
        setStatusText('Messages saved locally because Supabase blocked the write.');
      }
    }

    await createNotification('Message sent', 'Your message was sent to management.', 'info');
    setMessageBody('');
  };

  const uploadProof = async () => {
    const fileName = `creator-proof-${uploads.length + 1}.png`;
    setUploads((prev) => [fileName, ...prev]);

    if (backendMode === 'supabase') {
      const { error } = await supabase.from('files').insert({
        uploader_id: user.id,
        related_type: 'proof',
        related_id: deals[0]?.id || null,
        file_name: fileName,
        file_url: `local://${fileName}`,
        file_category: 'proof',
      });

      if (error) {
        setBackendMode('local');
        setStatusText('Proof log saved locally because Supabase blocked the write.');
      }
    }

    await createNotification('Proof uploaded', `${fileName} was uploaded successfully.`, 'success');
  };

  const saveProfile = async () => {
    const nextProfile: InfluencerProfile = {
      ...influencerProfile,
      profile_id: user.id,
      niche,
      location,
      bio,
    };

    setInfluencerProfile(nextProfile);

    if (backendMode === 'supabase') {
      const profileUpdate = await supabase
        .from('profiles')
        .update({ full_name: fullName })
        .eq('id', user.id);

      if (profileUpdate.error) {
        setBackendMode('local');
        setStatusText('Profile saved locally because Supabase blocked the profile update.');
      }

      if (influencerProfile.id && !influencerProfile.id.startsWith('demo-')) {
        const { error } = await supabase
          .from('influencers')
          .update({
            niche,
            location,
            bio,
          })
          .eq('id', influencerProfile.id);

        if (error) {
          setBackendMode('local');
          setStatusText('Influencer details saved locally because Supabase blocked the update.');
        }
      } else {
        const { data, error } = await supabase
          .from('influencers')
          .insert({
            profile_id: user.id,
            niche,
            location,
            bio,
            status: influencerProfile.status || 'active',
            manager_name: influencerProfile.manager_name || null,
            instagram_handle: influencerProfile.instagram_handle || null,
            instagram_followers: influencerProfile.instagram_followers || 0,
            tiktok_handle: influencerProfile.tiktok_handle || null,
            tiktok_followers: influencerProfile.tiktok_followers || 0,
            youtube_handle: influencerProfile.youtube_handle || null,
            youtube_followers: influencerProfile.youtube_followers || 0,
          })
          .select()
          .single();

        if (!error && data) {
          setInfluencerProfile(data as InfluencerProfile);
        } else {
          setBackendMode('local');
          setStatusText('Influencer details saved locally because Supabase blocked the insert.');
        }
      }
    }

    setNameMap((prev) => ({ ...prev, [user.id]: fullName }));
    await createNotification('Profile updated', 'Your profile details were saved.', 'success');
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
          <div className="text-sm font-semibold">{fullName}</div>
          <div className="mt-1 text-xs text-slate-400">Influencer</div>
          <button onClick={onLogout} className="mt-4 inline-flex items-center gap-2 text-sm text-slate-300 hover:text-white">
            <LogOut className="h-4 w-4" />
            Sign out
          </button>
        </div>
      </aside>

      <main className="flex-1 p-5 md:p-8">
        <div className="mb-4 rounded-2xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-800">
          <span className="font-semibold">{backendMode === 'supabase' ? 'Live backend mode.' : 'Demo/local mode.'}</span>{' '}
          {statusText}
        </div>

        <div className="mb-6">
          <h1 className="text-2xl font-bold">Welcome back, {fullName.split(' ')[0]}</h1>
          <p className="text-sm text-slate-500">
            Your creator workspace with working deal, task, proof, message, and profile actions.
          </p>
        </div>

        {activeTab === 'overview' && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
            <div className="grid gap-4 md:grid-cols-4">
              {[
                { label: 'My Deals', value: deals.length },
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
              {deals.length === 0 ? (
                <div className="p-5 text-sm text-slate-500">No deals assigned yet.</div>
              ) : (
                deals.map((deal) => (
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
                ))
              )}
            </div>
          </div>
        )}

        {activeTab === 'tasks' && (
          <div className={card + ' overflow-hidden'}>
            <div className="border-b border-slate-200 p-5">
              <h2 className="text-lg font-semibold">My Tasks</h2>
            </div>
            <div className="divide-y divide-slate-200">
              {tasks.length === 0 ? (
                <div className="p-5 text-sm text-slate-500">No tasks assigned yet.</div>
              ) : (
                tasks.map((task) => (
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
                ))
              )}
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
              {notifications.length === 0 ? (
                <div className="p-5 text-sm text-slate-500">No notifications yet.</div>
              ) : (
                notifications.map((notification) => (
                  <div key={notification.id} className="p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="font-semibold">{notification.title}</div>
                        <div className="mt-1 text-sm text-slate-500">{notification.message}</div>
                      </div>
                      {!notification.is_read && <span className="mt-1 h-2.5 w-2.5 rounded-full bg-blue-500" />}
                    </div>
                  </div>
                ))
              )}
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
                {messages.length === 0 ? (
                  <div className="p-5 text-sm text-slate-500">No messages yet.</div>
                ) : (
                  messages.map((message) => (
                    <div key={message.id} className="p-5">
                      <div className="text-sm font-semibold">
                        {(nameMap[message.sender_id] || message.sender_id)} → {(nameMap[message.recipient_id] || message.recipient_id)}
                      </div>
                      <div className="mt-1 text-sm text-slate-600">{message.body}</div>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        )}

        {activeTab === 'files' && (
          <div className="space-y-6">
            <section className={card + ' p-5'}>
              <h2 className="mb-4 text-lg font-semibold">Proof & Files</h2>
              <p className="mb-4 text-sm text-slate-500">
                This upload button now writes a file record and notification. Storage bucket wiring can come next.
              </p>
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
              <input className={input} value={fullName} onChange={(e) => setFullName(e.target.value)} />
              <input className={input} value={user.email} readOnly />
              <input className={input} value={niche} onChange={(e) => setNiche(e.target.value)} placeholder="Niche" />
              <input className={input} value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Location" />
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
