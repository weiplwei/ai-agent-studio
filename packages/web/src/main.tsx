import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.js';
import './styles/studio.css';

interface ErrorBoundaryState {
  error: Error | null;
}

class StudioErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            width: '100%',
            height: '100%',
            background: '#fdf7ec',
            color: '#3d2c21',
            padding: 24,
            textAlign: 'center',
            gap: 10,
          }}
        >
          <div style={{ fontSize: 32 }}>⚠️</div>
          <div style={{ fontWeight: 800, fontSize: 16 }}>AI Agent Studio 渲染出错</div>
          <div style={{ fontSize: 12, color: '#9e2a2b', maxWidth: 420, wordBreak: 'break-word' }}>
            {this.state.error.message}
          </div>
          <button
            type="button"
            className="cozy-btn primary"
            onClick={() => window.location.reload()}
          >
            🔄 重新加载工作室
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <StudioErrorBoundary>
      <App />
    </StudioErrorBoundary>
  </React.StrictMode>,
);
