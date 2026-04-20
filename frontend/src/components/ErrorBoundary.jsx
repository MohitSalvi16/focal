import { Component } from 'react';

export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // eslint-disable-next-line no-console
    console.error('FocusGuardian crashed:', error, info);
  }

  handleReload = () => {
    this.setState({ error: null });
    window.location.reload();
  };

  render() {
    if (this.state.error) {
      return (
        <div className="boundary" role="alert">
          <h1>Something went wrong.</h1>
          <p>The app hit an unexpected error. Your session data is safe in this browser.</p>
          <pre>{String(this.state.error?.message || this.state.error)}</pre>
          <button type="button" className="primary" onClick={this.handleReload}>Reload</button>
        </div>
      );
    }
    return this.props.children;
  }
}
