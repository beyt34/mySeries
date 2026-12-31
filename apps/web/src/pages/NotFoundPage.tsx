import { Link } from 'react-router';
import { TestCard } from '../components/Feedback';

export function NotFoundPage() {
  return (
    <>
      <title>Sayfa yok · mySeries</title>
      <TestCard level={1} title="Böyle bir sayfa yok">
        <p>
          Adres değişmiş olabilir. <Link to="/">Ana sayfaya dönün</Link> ya da yukarıdan dizi arayın.
        </p>
      </TestCard>
    </>
  );
}
