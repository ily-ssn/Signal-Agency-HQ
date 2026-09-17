import React from 'react';
import { motion } from 'motion/react';

interface Props {
  icon?: React.ElementType;
  title: string;
  description?: string;
  action?: { label: string; onClick: () => void };
}

export default function EmptyState({ icon: Icon, title, description, action }: Props) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.25, 0.1, 0.25, 1] }}
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        paddingTop: '4rem',
        paddingBottom: '4rem',
        gap: '0.75rem',
      }}
    >
      {Icon && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '4rem',
            height: '4rem',
            borderRadius: '1rem',
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border)',
            marginBottom: '0.25rem',
          }}
        >
          <Icon size={40} style={{ color: 'var(--text-faint)' }} />
        </div>
      )}

      <p
        style={{
          margin: 0,
          fontSize: '0.875rem',
          fontWeight: 600,
          color: 'var(--text-secondary)',
          textAlign: 'center',
        }}
      >
        {title}
      </p>

      {description && (
        <p
          style={{
            margin: 0,
            fontSize: '0.75rem',
            color: 'var(--text-faint)',
            maxWidth: '20rem',
            textAlign: 'center',
            lineHeight: 1.5,
          }}
        >
          {description}
        </p>
      )}

      {action && (
        <button
          onClick={action.onClick}
          style={{
            marginTop: '0.25rem',
            padding: '0.5rem 1rem',
            borderRadius: '0.75rem',
            border: '1px solid rgba(207,247,35,0.3)',
            background: 'var(--accent-dim)',
            color: 'var(--accent-text)',
            fontSize: '0.75rem',
            fontWeight: 600,
            cursor: 'pointer',
            transition: 'opacity 0.15s',
          }}
          onMouseEnter={(e) => ((e.currentTarget as HTMLButtonElement).style.opacity = '0.8')}
          onMouseLeave={(e) => ((e.currentTarget as HTMLButtonElement).style.opacity = '1')}
        >
          {action.label}
        </button>
      )}
    </motion.div>
  );
}
