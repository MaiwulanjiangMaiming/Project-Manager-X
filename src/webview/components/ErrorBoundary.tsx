import React, { Component, ReactNode } from 'react';
import { rpc } from '../rpc/webviewRPC';
import { useProjectStore } from '../store/useProjectStore';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error;
}

/** Build a translator from the i18n map stored in the Zustand store. */
function makeTranslator(): (key: string, ...args: (string | number)[]) => string {
  const i18n = useProjectStore.getState().i18n;
  return function t(key: string, ...args: (string | number)[]): string {
    let template = i18n[key] ?? key;
    for (let i = 0; i < args.length; i++) {
      template = template.replace(`{${i}}`, String(args[i]));
    }
    return template;
  };
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('ErrorBoundary caught:', error, errorInfo);
    // Report to the extension so the user sees a native notification
    // instead of a silent webview failure.
    rpc.send('error:report', {
      message: `${error.message}${errorInfo.componentStack ? ` | ${errorInfo.componentStack.slice(0, 500)}` : ''}`,
    });
  }

  render() {
    if (this.state.hasError) {
      const t = makeTranslator();
      return (
        this.props.fallback || (
          <div className="error-boundary">
            <h3>{t('webview.error.title')}</h3>
            <p>{this.state.error?.message}</p>
            <button onClick={() => this.setState({ hasError: false })}>
              {t('webview.error.retry')}
            </button>
          </div>
        )
      );
    }
    return this.props.children;
  }
}
