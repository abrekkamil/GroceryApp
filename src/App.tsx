import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { Icon, type IconName } from './components/Icon';
import { showsDetailed } from './data/prices';
import { loadSettings, saveSetting } from './data/store';
import { localDate, weekStart } from './domain/week';
import { CompareScreen } from './screens/CompareScreen';
import { DetailedScreen } from './screens/DetailedScreen';
import { HomeScreen } from './screens/HomeScreen';
import { ListScreen } from './screens/ListScreen';
import { ReceiptScreen } from './screens/ReceiptScreen';
import { RecipeEditor } from './screens/RecipeEditor';
import { RecipesScreen } from './screens/RecipesScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { SharingScreen } from './screens/SharingScreen';
import { SpendingScreen } from './screens/SpendingScreen';
import { WeekScreen } from './screens/WeekScreen';

const TABS: { path: string; name: string; icon: IconName }[] = [
  { path: 'list', name: 'Quick list', icon: 'list' },
  { path: 'detailed', name: 'Detailed', icon: 'prices' },
  { path: 'week', name: 'Week', icon: 'week' },
  { path: 'recipes', name: 'Recipes', icon: 'recipes' },
  { path: 'home', name: 'At home', icon: 'home' },
];

function useRoute(): string[] {
  const read = () => window.location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const update = () => {
      setRoute(read());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  // An app left open on the old Prices tab finds the screen that replaced it.
  if (route[0] === 'prices') return ['detailed'];
  return route.length > 0 ? route : ['list'];
}

export function App() {
  const [asked, id] = useRoute();
  const settings = useLiveQuery(loadSettings);
  const detailed = useLiveQuery(() => showsDetailed());
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!settings || detailed === undefined) return null;

  const tab = !detailed && (asked === 'detailed' || asked === 'compare') ? 'list' : asked;
  const tabs = detailed ? TABS : TABS.filter((t) => t.path !== 'detailed');

  // Reopen the week the user was planning, unless it is already over.
  const thisWeek = weekStart(localDate());
  const week = settings.week && settings.week > thisWeek ? settings.week : thisWeek;
  const forWeek = { week, setWeek: (next: string) => void saveSetting('week', next) };

  return (
    <>
      <main>
        {tab === 'list' && <ListScreen {...forWeek} settings={settings} detailed={detailed} />}
        {tab === 'detailed' && <DetailedScreen {...forWeek} settings={settings} />}
        {tab === 'compare' && <CompareScreen {...forWeek} settings={settings} />}
        {tab === 'week' && <WeekScreen {...forWeek} country={settings.country} />}
        {tab === 'recipes' && !id && <RecipesScreen {...forWeek} country={settings.country} />}
        {tab === 'recipes' && id && (
          <RecipeEditor key={id} id={id === 'new' ? null : id} country={settings.country} />
        )}
        {tab === 'home' && <HomeScreen country={settings.country} />}
        {tab === 'spending' && !id && <SpendingScreen country={settings.country} />}
        {tab === 'spending' && id && <ReceiptScreen country={settings.country} />}
        {(tab === 'sharing' || tab === 'join') && <SharingScreen code={tab === 'join' ? id : undefined} />}
        {tab === 'settings' && <SettingsScreen settings={settings} part={id} />}
      </main>

      {needRefresh && (
        <div className="update" role="status">
          <span>A new version is ready.</span>
          <button className="button lime small" onClick={() => void updateServiceWorker(true)}>
            Update
          </button>
        </div>
      )}

      <nav className="tabs" aria-label="Main">
        {tabs.map((t) => (
          <a key={t.path} href={`#/${t.path}`} aria-current={tab === t.path || (tab === 'compare' && t.path === 'detailed') ? 'page' : undefined}>
            <Icon name={t.icon} />
            {t.path === 'list' && !detailed ? 'List' : t.name}
          </a>
        ))}
      </nav>
    </>
  );
}
