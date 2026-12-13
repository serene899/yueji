import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, ensureAllCompletionEntries, migrateTvEntryPositions } from './lib/db';
import { Home } from './screens/Home';
import { Shelf } from './screens/Shelf';
import { Records } from './screens/Records';
import { Detail } from './screens/Detail';
import { Year } from './screens/Year';
import { Me } from './screens/Me';
import { WorkForm } from './components/forms';

type Tab = 'home' | 'shelf' | 'records' | 'year' | 'me';

// 底栏图标用内联 SVG：系统字符图标（⌂ ▤ ◔）在不同系统上渲染差异太大，不可靠。
function TabIcon({ tab, active }: { tab: Tab; active: boolean }) {
  const common = {
    width: 21,
    height: 21,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: active ? 2 : 1.7,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };
  switch (tab) {
    case 'home':
      return (
        <svg {...common}>
          <path d="M4 11.2 12 4l8 7.2" />
          <path d="M6.5 9.8V20h11V9.8" />
        </svg>
      );
    case 'shelf':
      return (
        <svg {...common}>
          <path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5z" />
          <path d="M5 19.5A1.5 1.5 0 0 1 6.5 18H19" />
          <path d="M9 7.5h6" />
        </svg>
      );
    case 'records':
      return (
        <svg {...common}>
          <path d="M8 6h12M8 12h12M8 18h12" />
          <circle cx="4" cy="6" r="0.5" fill="currentColor" />
          <circle cx="4" cy="12" r="0.5" fill="currentColor" />
          <circle cx="4" cy="18" r="0.5" fill="currentColor" />
        </svg>
      );
    case 'year':
      return (
        <svg {...common}>
          <rect x="4" y="5.5" width="16" height="14" rx="2.5" />
          <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
        </svg>
      );
    case 'me':
      return (
        <svg {...common}>
          <circle cx="12" cy="8.2" r="3.6" />
          <path d="M5 20c1.2-3.2 3.8-4.6 7-4.6s5.8 1.4 7 4.6" />
        </svg>
      );
  }
}

const TABS: { key: Tab; label: string }[] = [
  { key: 'home', label: '首页' },
  { key: 'shelf', label: '书架' },
  { key: 'records', label: '记录' },
  { key: 'year', label: '回顾' },
  { key: 'me', label: '我的' },
];

const TITLES: Record<Tab, string> = { home: '阅迹', shelf: '书架', records: '记录', year: '年度回顾', me: '我的' };

export default function App() {
  const [tab, setTab] = useState<Tab>('home');
  const [detailId, setDetailId] = useState<string | null>(null);
  const [addWork, setAddWork] = useState(false);
  const works = useLiveQuery(() => db.works.toArray(), [], []);
  const entries = useLiveQuery(() => db.entries.toArray(), [], []);

  // 启动数据愈合（幂等）：v0.6.0 电视剧旧记录位置迁移 + v0.5.4 完成记录兜底
  useEffect(() => {
    void (async () => {
      await migrateTvEntryPositions();
      await ensureAllCompletionEntries();
    })();
  }, []);
  const workList = useMemo(() => works ?? [], [works]);
  const entryList = useMemo(() => entries ?? [], [entries]);

  const detailWork = detailId ? workList.find((w) => w.id === detailId) : undefined;

  function openWork(id: string) {
    setDetailId(id);
  }
  function switchTab(t: Tab) {
    setTab(t);
    setDetailId(null);
  }

  return (
    <div className="native-shell">
      <main className="native-content" key={detailWork ? `detail-${detailWork.id}` : tab}>
        <div className="mx-auto w-full max-w-[520px] pt-4 pb-8 screen-in">
          {!detailWork && (
            <header className="mb-4 flex items-center justify-between px-4">
              <h1 className="font-serif large-title">{TITLES[tab]}</h1>
              {tab === 'shelf' ? (
                <button className="text-[28px] leading-none text-cinnabar-600" aria-label="添加作品" onClick={() => setAddWork(true)}>+</button>
              ) : (
                <span className="font-serif text-[13px] text-cinnabar-600">阅迹 · LIFEOS</span>
              )}
            </header>
          )}
          {detailWork ? (
            <Detail work={detailWork} entries={entryList} onBack={() => setDetailId(null)} />
          ) : tab === 'home' ? (
            <Home works={workList} entries={entryList} onOpenWork={openWork} onAddWork={() => setAddWork(true)} />
          ) : tab === 'shelf' ? (
            <Shelf works={workList} entries={entryList} onOpenWork={openWork} />
          ) : tab === 'records' ? (
            <Records works={workList} entries={entryList} onOpenWork={openWork} />
          ) : tab === 'year' ? (
            <Year works={workList} entries={entryList} onOpenWork={openWork} />
          ) : (
            <Me worksCount={workList.length} entriesCount={entryList.length} />
          )}
        </div>
      </main>

      <nav className="native-bar" aria-label="主导航">
        {TABS.map((t) => {
          const active = t.key === tab;
          return (
            <button key={t.key} aria-current={active ? 'page' : undefined} onClick={() => switchTab(t.key)}>
              <TabIcon tab={t.key} active={active} />
              <span>{t.label}</span>
            </button>
          );
        })}
      </nav>
      {addWork && <WorkForm key="add" open onClose={() => setAddWork(false)} />}
    </div>
  );
}
