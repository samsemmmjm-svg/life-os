import {Component, type ErrorInfo, type ReactNode} from 'react';
import {clearSnapshot} from './snapshot';
import {t} from './i18n';

type BoundaryState = {failed: boolean};

/**
 * F2: a render error used to leave a blank page. Now the shell explains what
 * happened, offers a reload, and can drop the cached copy if that copy is the
 * thing that breaks the render.
 */
export class ErrorBoundary extends Component<{children: ReactNode}, BoundaryState> {
  state: BoundaryState = {failed: false};

  static getDerivedStateFromError(): BoundaryState {
    return {failed: true};
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('App render failed:', error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return <div className="crash panel" role="alert">
      <h1>{t('crash.title')}</h1>
      <p className="muted">{t('crash.text')}</p>
      <div className="form-actions">
        <button type="button" className="button primary" onClick={() => location.reload()}>{t('crash.reload')}</button>
        <button type="button" className="button secondary" onClick={() => {clearSnapshot(); location.reload();}}>{t('crash.clearCache')}</button>
      </div>
    </div>;
  }
}
