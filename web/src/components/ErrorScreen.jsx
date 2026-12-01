import { Component } from 'react';

// When something in the app breaks, show what broke instead of a blank page, so it
// can be sent on and fixed. Nothing stored is touched.
export class ErrorScreen extends Component {
  state = { error: null, where: '' };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    this.setState({ where: (info?.componentStack ?? '').trim().split('\n').slice(0, 4).join('\n') });
  }

  render() {
    const { error, where } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="center-screen error-screen" role="alert">
        <p className="deck-empty-title">Noget gik galt</p>
        <p className="muted">Tag et skærmbillede af teksten herunder, så kan fejlen rettes. Dine retter og varer er ikke slettet.</p>
        <pre className="error-text">{String(error?.stack ?? error).split('\n').slice(0, 6).join('\n')}{where ? `\n\n${where}` : ''}</pre>
        <button type="button" className="primary" onClick={() => location.reload()}>Prøv igen</button>
      </div>
    );
  }
}
