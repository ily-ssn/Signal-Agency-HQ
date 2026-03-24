import React, { useMemo, useState } from 'react';
import AdminDashboard from './components/admin/AdminDashboard';
import InfluencerDashboard from './components/influencer/InfluencerDashboard';
import Login from './components/Login';
import { Profile } from './types';

const ADMINS: Record<string, Profile> = {
  shaynesignal: {
    id: 'admin-shayne',
    full_name: 'Shayne Lewis',
    username: 'shaynesignal',
    email: 'shayne@luxenovastudios.com',
    role: 'admin',
    access_level: 'owner',
    theme_preference: 'dark',
  },
  craigsignal: {
    id: 'admin-craig',
    full_name: 'Craig Henderson',
    username: 'craigsignal',
    email: 'craigh859@gmail.com',
    role: 'admin',
    access_level: 'admin',
    theme_preference: 'dark',
  },
};

const DEMO_INFLUENCER: Profile = {
  id: 'influencer-maya',
  full_name: 'Maya Thompson',
  username: 'mayasignal',
  email: 'maya.demo@signalagency.app',
  role: 'influencer',
  access_level: 'influencer',
  theme_preference: 'dark',
};

export default function App() {
  const [user, setUser] = useState<Profile | null>(null);

  const currentUser = useMemo(() => user, [user]);

  if (!currentUser) {
    return <Login onLogin={setUser} admins={Object.values(ADMINS)} demoInfluencer={DEMO_INFLUENCER} />;
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      {currentUser.role === 'admin' ? (
        <AdminDashboard user={currentUser} onLogout={() => setUser(null)} />
      ) : (
        <InfluencerDashboard user={currentUser} onLogout={() => setUser(null)} />
      )}
    </div>
  );
}
