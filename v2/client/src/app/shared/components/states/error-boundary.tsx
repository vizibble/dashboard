import { Component, type ReactNode } from 'react';

import { ErrorPanel } from '@/app/shared/components/states/error-panel';

/**
 * Keeps a render error, or a page whose code failed to download, from blanking the app.
 * React only offers this as a class component.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    if (!this.state.failed) {
      return this.props.children;
    }

    return (
      <ErrorPanel
        className="m-4"
        message="Reload the page to try again."
        retryLabel="Reload"
        onRetry={() => window.location.reload()}
      />
    );
  }
}
