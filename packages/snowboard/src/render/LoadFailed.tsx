import { Component, type ReactNode } from 'react';

type Props = { children: ReactNode };
type State = { failed: boolean };

export class LoadFailed extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="notice">
        <h1>キャラクターを読み込めませんでした</h1>
        <p>通信状態を確かめてから、もう一度読み込んでください。</p>
        <button type="button" onClick={() => window.location.reload()}>
          もう一度読み込む
        </button>
      </main>
    );
  }
}
