import React from 'react';
import type { Profile } from '../../types';

interface Props { user: Profile }

export default function CreatorDailyBrief({ user }: Props) {
  return (
    <div className="page-pad">
      <h1 className="syne text-xl font-black" style={{ color: 'var(--text-primary)' }}>Daily Brief</h1>
      <p className="text-xs mt-1" style={{ color: 'var(--text-faint)' }}>Your personalized daily intelligence is loading.</p>
      <div className="mobile-nav-pad" />
    </div>
  );
}
