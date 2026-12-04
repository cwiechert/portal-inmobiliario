import { Component, type ReactNode } from 'react';

type Props = {
  /** Shown in place of the children once one of them has thrown while rendering. */
  fallback: ReactNode;
  onError?: () => void;
  children: ReactNode;
};

/**
 * Keeps a rendering failure inside one area of the page. Without it React unmounts the whole app,
 * for example when the script of a lazy component cannot be downloaded. React only offers this
 * as a class.
 */
export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onError?.();
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
