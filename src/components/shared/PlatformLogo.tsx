import React from 'react';
import { t } from '../../lib/i18n';

interface Props {
  platform: string;
  size?: number;
  className?: string;
}

// Real SVG brand logos for all major platforms
export default function PlatformLogo({ platform, size = 16, className }: Props) {
  const s = size;
  const p = platform?.toLowerCase();

  if (p === 'instagram') {
    return (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none" className={className}>
        <defs>
          <radialGradient id="ig-grad" cx="30%" cy="107%" r="130%">
            <stop offset="0%" stopColor="#fdf497" />
            <stop offset="5%" stopColor="#fdf497" />
            <stop offset="45%" stopColor="#fd5949" />
            <stop offset="60%" stopColor="#d6249f" />
            <stop offset="90%" stopColor="#285AEB" />
          </radialGradient>
        </defs>
        <rect width="24" height="24" rx="5.5" fill="url(#ig-grad)" />
        <rect x="6.5" y="6.5" width="11" height="11" rx="3" stroke="white" strokeWidth="1.5" fill="none" />
        <circle cx="12" cy="12" r="2.8" stroke="white" strokeWidth="1.5" fill="none" />
        <circle cx="16.3" cy="7.7" r="0.8" fill="white" />
      </svg>
    );
  }

  if (p === 'tiktok') {
    return (
      <svg width={s} height={s} viewBox="0 0 24 24" className={className}>
        <rect width="24" height="24" rx="5.5" fill="#010101" />
        <path
          d="M16.5 5.5c.3 1.7 1.3 2.8 3 3v2.8c-1.1.1-2.1-.2-3-0.8v5.5c0 2.8-2.2 4.5-4.8 4-2.2-.4-3.7-2.4-3.4-4.6.3-2.1 2.1-3.6 4.2-3.5v2.9c-1 .1-1.6.8-1.5 1.6.1.8.9 1.4 1.7 1.2.9-.2 1.4-.9 1.4-1.8V5.5h2.4z"
          fill="white"
        />
        <path
          d="M15.5 4.5c.3 1.7 1.3 2.8 3 3v2.8c-1.1.1-2.1-.2-3-0.8v5.5c0 2.8-2.2 4.5-4.8 4-2.2-.4-3.7-2.4-3.4-4.6.3-2.1 2.1-3.6 4.2-3.5v2.9c-1 .1-1.6.8-1.5 1.6.1.8.9 1.4 1.7 1.2.9-.2 1.4-.9 1.4-1.8V4.5h2.4z"
          fill="#69C9D0"
        />
        <path
          d="M15.8 4.5c.3 1.7 1.3 2.8 3 3v2.8c-1.1.1-2.1-.2-3-0.8v5.5c0 2.8-2.2 4.5-4.8 4-2.2-.4-3.7-2.4-3.4-4.6.3-2.1 2.1-3.6 4.2-3.5v2.9c-1 .1-1.6.8-1.5 1.6.1.8.9 1.4 1.7 1.2.9-.2 1.4-.9 1.4-1.8V4.5h2.4z"
          fill="#EE1D52"
          opacity="0.7"
        />
      </svg>
    );
  }

  if (p === 'youtube') {
    return (
      <svg width={s} height={s} viewBox="0 0 24 24" className={className}>
        <rect width="24" height="24" rx="5.5" fill="#FF0000" />
        <path
          d="M19.8 8.2c-.2-.8-.8-1.4-1.6-1.6C16.8 6.3 12 6.3 12 6.3s-4.8 0-6.2.3c-.8.2-1.4.8-1.6 1.6C3.9 9.6 3.9 12 3.9 12s0 2.4.3 3.8c.2.8.8 1.4 1.6 1.6 1.4.3 6.2.3 6.2.3s4.8 0 6.2-.3c.8-.2 1.4-.8 1.6-1.6.3-1.4.3-3.8.3-3.8s0-2.4-.3-3.8z"
          fill="white"
          opacity="0.95"
        />
        <polygon points="10.2,9.5 10.2,14.5 14.8,12" fill="#FF0000" />
      </svg>
    );
  }

  if (p === 'x' || p === 'twitter') {
    return (
      <svg width={s} height={s} viewBox="0 0 24 24" className={className}>
        <rect width="24" height="24" rx="5.5" fill="#000000" />
        <path
          d="M17.75 5h-2.31L12 9.23 8.56 5H4l5.93 7.9L4.12 19h2.31l3.7-4.52L13.63 19H18l-6.08-8.04L17.75 5z"
          fill="white"
        />
      </svg>
    );
  }

  if (p === 'threads') {
    return (
      <svg width={s} height={s} viewBox="0 0 24 24" className={className}>
        <rect width="24" height="24" rx="5.5" fill="#000000" />
        <path
          d="M15.4 10.8c-.1-.1-.3-.1-.4-.2-.9-3.5-5.5-3.3-6.1.2-.2 1.1 0 2 .6 2.7.8 1 2.1 1.3 3 .9.5-.2.8-.6 1-.9.4.2.7.5.8.9.2.9-.5 1.9-2 2.2-1.2.3-2.3 0-3-.9-.8-1-1-2.6-.5-4.1 1-3 4.3-4.2 7-3.3 1.3.4 2.2 1.3 2.5 2.5z"
          fill="white"
        />
        <path
          d="M12 7.5c-.5 0-1.1.1-1.6.3 1.5.2 2.5 1.1 2.8 2.4.1.4.1.8.1 1.3 0 1.5-.8 2.6-2 3.1 1.7-.1 3-1.4 3-3.1 0-2.2-1-4-2.3-4z"
          fill="white"
          opacity="0.7"
        />
      </svg>
    );
  }

  if (p === 'linkedin') {
    return (
      <svg width={s} height={s} viewBox="0 0 24 24" className={className}>
        <rect width="24" height="24" rx="5.5" fill="#0A66C2" />
        <path
          d="M7.5 9.5h-2v7h2v-7zm-1-3.2c-.6 0-1.1.5-1.1 1.1s.5 1.1 1.1 1.1 1.1-.5 1.1-1.1-.5-1.1-1.1-1.1zm5 3.2H9.5v7h2v-3.6c0-1 .2-2 1.3-2 1.2 0 1.2 1.1 1.2 2.1v3.5h2V12.7c0-2-1.1-3.2-2.8-3.2-.8 0-1.6.4-2 1.1v-.9z"
          fill="white"
        />
      </svg>
    );
  }

  if (p === 'multi') {
    return (
      <svg width={s} height={s} viewBox="0 0 24 24" className={className}>
        <rect width="24" height="24" rx="5.5" fill="var(--accent)" />
        <circle cx="8" cy="8" r="2" fill="var(--on-accent)" opacity="0.92" />
        <circle cx="16" cy="8" r="2" fill="var(--on-accent)" opacity="0.92" />
        <circle cx="8" cy="16" r="2" fill="var(--on-accent)" opacity="0.92" />
        <circle cx="16" cy="16" r="2" fill="var(--on-accent)" opacity="0.92" />
      </svg>
    );
  }

  // Fallback — grey square with first letter
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" className={className}>
      <rect width="24" height="24" rx="5.5" style={{ fill: 'var(--lt-wash-hi, rgba(255,255,255,0.1))' }} />
      <text x="12" y="16" textAnchor="middle" fontSize="11" style={{ fill: 'var(--lt-text, white)' }} fontFamily="sans-serif" fontWeight="bold">
        {(platform?.[0] ?? '?').toUpperCase()}
      </text>
    </svg>
  );
}

// Inline badge variant — logo + label in a pill
export function PlatformBadge({ platform, size = 14 }: { platform: string; size?: number }) {
  const labels: Record<string, string> = {
    instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube',
    x: 'X', twitter: 'X', threads: 'Threads', linkedin: 'LinkedIn', multi: t('Multi'),
  };
  const label = labels[platform?.toLowerCase()] ?? platform;
  return (
    <span
      className="inline-flex items-center gap-1.5 text-[10px] font-bold px-2 py-0.5 rounded-full"
      style={{ background: 'var(--lt-wash, rgba(255,255,255,0.06))', color: 'var(--text-secondary)', border: '1px solid var(--lt-line, rgba(255,255,255,0.07))' }}
    >
      <PlatformLogo platform={platform} size={size} />
      {label}
    </span>
  );
}
