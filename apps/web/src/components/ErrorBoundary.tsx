import { Component, type ReactNode } from 'react';
import { TestCard } from './Feedback';

/** Beklenmeyen bir arayüz hatasında boş sayfa yerine ne yapılacağını gösterir. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="page">
        <TestCard level={1} title="Yayın kesildi">
          <p>
            Bu sayfa gösterilirken bir hata oldu; kayıtlar etkilenmedi. <a href="/">Ana sayfadan yeniden açın</a>.
          </p>
        </TestCard>
      </main>
    );
  }
}
