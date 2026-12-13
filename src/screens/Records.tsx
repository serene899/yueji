import { useMemo } from 'react';
import { TYPE_ICON, type Entry, type Work } from '../lib/types';
import { fmtDuration } from '../lib/time';
import { Card, Cover, Empty } from '../components/ui';

/** 记录页：全部记录按月倒序——「我这段时间读了什么、看了什么」一眼看清。
 *  v0.6.3：iOS 分组 inset 列表 + 封面缩略图 + sticky 月份头，更接近原生精致感。 */
export function Records({
  works,
  entries,
  onOpenWork,
}: {
  works: Work[];
  entries: Entry[];
  onOpenWork: (id: string) => void;
}) {
  const byId = useMemo(() => new Map(works.map((w) => [w.id, w])), [works]);
  const groups = useMemo(() => {
    const sorted = [...entries].sort((a, b) =>
      a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1,
    );
    const map = new Map<string, Entry[]>();
    for (const e of sorted) {
      const key = e.date.slice(0, 7);
      const arr = map.get(key) ?? [];
      arr.push(e);
      map.set(key, arr);
    }
    return [...map.entries()];
  }, [entries]);

  if (entries.length === 0) {
    return (
      <div className="records-page px-4">
        <Card>
          <Empty text="还没有任何记录" hint="打开一部作品，记下第一次阅读或观影，这里会按月攒起你的轨迹" />
        </Card>
      </div>
    );
  }

  return (
    <div className="records-page px-4 pb-2">
      {groups.map(([month, list], gi) => (
        <section key={month} className="records-month" aria-label={`${Number(month.slice(0, 4))} 年 ${Number(month.slice(5, 7))} 月`}>
          <div className={`records-month-head ${gi === 0 ? 'is-first' : ''}`}>
            <h2 className="font-serif text-[22px] font-semibold tracking-wide leading-tight">
              <span className="tabular-nums">{Number(month.slice(0, 4))}</span> 年 <span className="tabular-nums">{Number(month.slice(5, 7))}</span> 月
            </h2>
            <span className="shrink-0 text-[12px] font-semibold tabular-nums text-cinnabar-600/90">{list.length} 条</span>
          </div>
          <Card className="records-group overflow-hidden !rounded-[16px]">
            {list.map((e, i) => {
              const w = byId.get(e.workId);
              if (!w) return null;
              const meta: string[] = [];
              if (e.page) meta.push(`第 ${e.page} 页`);
              if (e.episode) meta.push(`第 ${e.episode} 集`);
              if (e.posMin !== undefined || e.posSec !== undefined) meta.push(`看到${fmtDuration(e.posMin, e.posSec)}处`);
              const dur = fmtDuration(e.minutes, e.seconds);
              if (dur) meta.push(dur);
              const day = Number(e.date.slice(8, 10));
              return (
                <button
                  key={e.id}
                  onClick={() => onOpenWork(w.id)}
                  className={`records-row pressable block w-full text-left ${i > 0 ? 'records-row-sep' : ''}`}
                >
                  <div className="flex gap-3">
                    <Cover work={w} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-serif text-[16px] font-semibold leading-snug tracking-wide">
                            <span className="mr-1 text-[13px] opacity-70" aria-hidden>
                              {TYPE_ICON[w.type]}
                            </span>
                            《{w.title}》
                          </p>
                          {meta.length > 0 && (
                            <p className="mt-1 text-[12.5px] font-medium tabular-nums leading-snug text-ink/50">
                              {meta.join(' · ')}
                            </p>
                          )}
                        </div>
                        <time
                          dateTime={e.date}
                          className="shrink-0 pt-0.5 text-[12px] font-semibold tabular-nums text-ink/40"
                        >
                          {day} 日
                        </time>
                      </div>
                      {e.feeling ? (
                        <p className="selectable-text mt-2 line-clamp-2 text-[14px] leading-relaxed text-ink/68">
                          {e.feeling}
                        </p>
                      ) : null}
                      {e.quote ? (
                        <p className="selectable-text records-quote mt-2 font-serif text-[13.5px] italic leading-relaxed text-ink/60">
                          「{e.quote}」
                        </p>
                      ) : null}
                    </div>
                  </div>
                </button>
              );
            })}
          </Card>
        </section>
      ))}
    </div>
  );
}
