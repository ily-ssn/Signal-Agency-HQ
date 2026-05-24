import React from 'react';
import type { Profile } from '../../types';

export default function MyTraining({ user }: { user: Profile }) {
  return (
    <div className="p-5 lg:p-8">
      <p className="text-xs font-black uppercase tracking-[0.2em] mb-1" style={{ color: 'var(--text-faint)' }}>Academy</p>
      <h1 className="syne text-2xl font-black" style={{ color: 'var(--text-primary)' }}>My Training</h1>
      <p className="mt-4 text-sm" style={{ color: 'var(--text-secondary)' }}>Loading...</p>
    </div>
  );
}
