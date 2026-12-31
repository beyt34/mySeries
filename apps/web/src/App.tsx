import { Route, Routes } from 'react-router';
import { Layout } from './components/Layout';
import { useToday } from './lib/use-today';
import { AboutPage } from './pages/AboutPage';
import { HomePage } from './pages/HomePage';
import { LibraryPage } from './pages/LibraryPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PersonPage } from './pages/PersonPage';
import { SearchPage } from './pages/SearchPage';
import { SettingsPage } from './pages/SettingsPage';
import { TitlePage } from './pages/TitlePage';

export function App() {
  // Gün değişince bütün sayfa yeniden çizilir.
  useToday();
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="search" element={<SearchPage />} />
        <Route path="titles/:tmdbId" element={<TitlePage />} />
        <Route path="people/:personId" element={<PersonPage />} />
        <Route path="library" element={<LibraryPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="about" element={<AboutPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
