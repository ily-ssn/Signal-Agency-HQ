import React from 'react';

interface Props { children: React.ReactNode; fallback?: React.ReactNode }
interface State { hasError: boolean; message: string }

export default class ErrorBoundary extends React.Component<Props, State> {
  declare props: Props;
  declare state: State;

  constructor(p: Props) {
    super(p);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(err: Error): State {
    return { hasError: true, message: err.message };
  }

  componentDidCatch(err: Error, info: React.ErrorInfo) {
    console.error('[Signal] Render error:', err, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) return this.props.fallback;
      return (
        <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-base,var(--bg-base))', padding: 24, gap: 16 }}>
          <div style={{ width: 44, height: 44, borderRadius: 12, background: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, fontWeight: 900, color: 'var(--on-accent)', fontFamily: 'Syne,sans-serif' }}>S</div>
          <p style={{ color: 'var(--text-secondary)', fontSize: 15, textAlign: 'center', maxWidth: 320, margin: 0 }}>
            Something went wrong. Please refresh the page.
          </p>
          <button onClick={() => window.location.reload()} style={{ background: 'var(--accent)', color: 'var(--on-accent)', border: 'none', borderRadius: 10, padding: '10px 20px', fontSize: 14, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>
            Refresh
          </button>
          <pre style={{ fontSize: 11, color: 'var(--text-faint)', maxWidth: 400, whiteSpace: 'pre-wrap', textAlign: 'left' }}>
            {this.state.message}
          </pre>
        </div>
      );
    }
    return this.props.children;
  }
}
