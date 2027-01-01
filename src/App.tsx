import { CalendarDays, History, NotebookPen, Settings, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CalendarPage } from './pages/CalendarPage';
import { DayPage } from './pages/DayPage';
import { LastYearPage } from './pages/LastYearPage';
import { SettingsPage } from './pages/SettingsPage';
import { lastYearHref, useRoute, useToday } from './route';
import { useUpdateReady } from './update';

const TABS = [
  { page: 'day', href: '#/', label: '記録', Icon: NotebookPen },
  { page: 'last-year', href: '#/last-year', label: '去年の今ごろ', Icon: History },
  { page: 'calendar', href: '#/calendar', label: 'カレンダー', Icon: CalendarDays },
  { page: 'settings', href: '#/settings', label: '設定', Icon: Settings },
] as const;

export function App() {
  const today = useToday();
  const updateReady = useUpdateReady();
  const [later, setLater] = useState(false);
  const route = useRoute(today);
  const view = 'date' in route ? `${route.page}/${route.date}` : route.page;
  useEffect(() => {
    // 新しいブラウザではPromiseを返すので、後始末の関数として返さない。
    void window.scrollTo(0, 0);
  }, [view]);

  return (
    <>
      <main>
        {route.page === 'day' && <DayPage key={route.date} date={route.date} today={today} />}
        {route.page === 'calendar' && <CalendarPage today={today} />}
        {route.page === 'last-year' && <LastYearPage key={route.date} date={route.date} today={today} />}
        {route.page === 'settings' && <SettingsPage />}
      </main>
      {updateReady && !later && (
        <div className="update" role="status">
          新しい版があります
          <button type="button" className="text" onClick={() => window.location.reload()}>
            更新する
          </button>
          <button type="button" className="icon" aria-label="あとで" onClick={() => setLater(true)}>
            <X aria-hidden />
          </button>
        </div>
      )}
      <nav className="tabs">
        {TABS.map(({ page, href, label, Icon }) => (
          <a
            key={page}
            // 過去の日を見ているときは、その日の「去年の今ごろ」を開く。
            href={page === 'last-year' && route.page === 'day' ? lastYearHref(route.date, today) : href}
            aria-current={route.page === page ? 'page' : undefined}
          >
            <Icon aria-hidden />
            {label}
          </a>
        ))}
      </nav>
    </>
  );
}
