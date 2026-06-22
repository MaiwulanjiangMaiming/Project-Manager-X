import React, { Component, ReactNode } from 'react';
import { rpc } from '../rpc/webviewRPC';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error;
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
      return (
        this.props.fallback || (
          <div className="error-boundary">
            <h3>Something went wrong</h3>
            <p>{this.state.error?.message}</p>
            <button onClick={() => this.setState({ hasError: false })}>Retry</button>
          </div>
        )
      );
    }
    return this.props.children;
  }
}
