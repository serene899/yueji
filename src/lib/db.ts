import Dexie, { type Table } from 'dexie';
import { newId, type Entry, type Work } from './types';
import { todayStr } from './time';

// 本地数据库：数据只存在这台设备的浏览器里（IndexedDB），没有服务器。
// v0.1.0 只有一张版本定义；以后加字段走「可选加键」，不升版本、不动旧数据（与生息同规矩）。
export class YuejiDB extends Dexie {
  works!: Table<Work, string>;
  entries!: Table<Entry, string>;

  constructor() {
    super('yueji-db');
    this.version(1).stores({
      works: 'id, type, status, finishDate, updatedAt',
      entries: 'id, workId, date',
    });
  }
}

export const db = new YuejiDB();

export async function putWork(w: Work): Promise<void> {
  await db.works.put({ ...w, updatedAt: Date.now() });
  if (w.status === 'done') await ensureCompletionEntry(w.id);
}

/**
 * 完成记录兜底（v0.5.4）：作品被标成看完/读完、却一条记录都没有时
 * （典型：联网加片时在添加表单里直接选了「看完」，从没用过「记一次」），
 * 按完成日期补一条记录——电影带片长、书带总页数、剧带总集数，感受/摘句留空。
 * 否则「记录」页查无此片、年度回顾总时长也少算这部（所有者 2026-12-03 真机反馈：
 * 《欢迎来龙餐馆》《空枪》只在首页最近观看里有，记录页没有、总时长对不上）。
 * 补的是普通记录，用户可改可删；删光后状态联动会照旧把作品带回计划中（未锁定时）。
 */
export function completionEntryFor(w: Work): Entry {
  const now = Date.now();
  return {
    id: newId(),
    workId: w.id,
    date: w.finishDate ?? todayStr(),
    page: w.type === 'book' ? w.totalPages : undefined,
    episode: w.type === 'tv' ? w.totalEpisodes : undefined,
    minutes: w.type === 'movie' ? w.durationMin : undefined,
    seconds: w.type === 'movie' ? w.durationSec : undefined,
    feeling: '',
    quote: '',
    createdAt: now,
    updatedAt: now,
  };
}

export async function ensureCompletionEntry(workId: string): Promise<void> {
  const w = await db.works.get(workId);
  if (!w || w.status !== 'done') return;
  const count = await db.entries.where('workId').equals(workId).count();
  if (count > 0) return;
  await putEntry(completionEntryFor(w));
}

/**
 * 电视剧旧记录迁移（v0.6.0）：v0.6.0 前没有「播放位置」概念，所有者把位置
 * （看到这一集的第几分几秒）填进了时长，同一集分两次看会被重复累计
 * （《百日谎言》第 1 集：47:27 + 74:12 被算成 2 小时 2 分，实际只看 74:12）。
 * 识别特征：同一集有 ≥2 条带时长的旧记录、位置逐条递增、每条 ≤ 200 分钟——
 * 这种只可能是位置，不可能是时长。命中才改写：位置搬进 posMin/posSec，
 * 时长重算为相邻位置之差（第一条 = 它自己的位置）。不命中的一律不动。
 */
export async function migrateTvEntryPositions(): Promise<void> {
  const tvs = await db.works.where('type').equals('tv').toArray();
  for (const w of tvs) {
    const list = (await db.entries.where('workId').equals(w.id).toArray())
      .filter((e) => e.posMin === undefined && e.posSec === undefined && e.episode !== undefined)
      .sort((a, b) => (a.date === b.date ? a.createdAt - b.createdAt : a.date < b.date ? -1 : 1));
    const byEp = new Map<number, Entry[]>();
    for (const e of list) {
      const g = byEp.get(e.episode!) ?? [];
      g.push(e);
      byEp.set(e.episode!, g);
    }
    for (const group of byEp.values()) {
      if (group.length < 2) continue;
      const secs = group.map((e) => (e.minutes ?? 0) * 60 + (e.seconds ?? 0));
      if (secs.some((s) => s <= 0 || s > 200 * 60)) continue;
      if (!secs.every((s, i) => i === 0 || s > secs[i - 1])) continue;
      let prev = 0;
      for (let i = 0; i < group.length; i++) {
        const pos = secs[i];
        const dur = i === 0 ? pos : pos - prev;
        prev = pos;
        await db.entries.put({
          ...group[i],
          posMin: Math.floor(pos / 60),
          posSec: pos % 60,
          minutes: Math.floor(dur / 60) || undefined,
          seconds: dur % 60 || undefined,
          updatedAt: Date.now(),
        });
      }
    }
  }
}

/** 启动兜底：给所有「已完成但零记录」的作品补上完成记录（老数据同样受益，幂等） */
export async function ensureAllCompletionEntries(): Promise<void> {
  const done = await db.works.where('status').equals('done').toArray();
  for (const w of done) {
    const count = await db.entries.where('workId').equals(w.id).count();
    if (count === 0) await putEntry(completionEntryFor(w));
  }
}

export async function deleteWork(id: string): Promise<void> {
  await db.transaction('rw', db.works, db.entries, async () => {
    await db.works.delete(id);
    await db.entries.where('workId').equals(id).delete();
  });
}

export async function putEntry(e: Entry): Promise<void> {
  await db.entries.put({ ...e, updatedAt: Date.now() });
  await syncWorkStatus(e.workId);
}

export async function deleteEntry(id: string): Promise<void> {
  const e = await db.entries.get(id);
  await db.entries.delete(id);
  if (e) await syncWorkStatus(e.workId);
}

/**
 * 状态联动（v0.4.0 重做）：记录增删改后，按「当前全部记录」重新推导作品状态。
 * 规则：
 * - 用户手动锁定的状态（statusLocked）或暂停/搁置，永不自动改动；
 * - 没有记录 → 回到计划中，并清掉自动产生的完成日期；
 * - 书/剧：记录达到总页数/总集数 → 完成（完成日期取首次达标的那条记录日期）；
 *   有记录但没达标 → 进行中（完成日期清除）；若一条带页码/集数的记录都没有，
 *   则无从判断，不动已完成状态（例如只记感受就读完的书）；
 * - 电影：有记录即视为看完，完成日期取最早一条记录；
 * - 其他：有记录 → 进行中；已手动标完成的保持完成（表单保存时会锁定）。
 * 进度本身不存字段，永远由记录现算（见 stats），所以删记录后进度自动回退。
 */
export async function syncWorkStatus(workId: string): Promise<void> {
  const work = await db.works.get(workId);
  if (!work || work.statusLocked) return;
  if (work.status === 'paused' || work.status === 'dropped') return;

  const entries = (await db.entries.where('workId').equals(workId).toArray()).sort((a, b) =>
    a.date === b.date ? a.createdAt - b.createdAt : a.date < b.date ? -1 : 1,
  );

  let status = work.status;
  let startDate = work.startDate;
  let finishDate = work.finishDate;

  if (entries.length === 0) {
    status = 'planned';
    finishDate = undefined;
  } else {
    const first = entries[0];
    if (work.type === 'movie') {
      status = 'done';
      startDate = startDate ?? first.date;
      finishDate = first.date;
    } else if (work.type === 'other') {
      if (status !== 'done') {
        status = 'doing';
        startDate = startDate ?? first.date;
        finishDate = undefined;
      }
    } else {
      // book / tv：按页码或集数推导
      const total = work.type === 'book' ? work.totalPages : work.totalEpisodes;
      const val = (e: Entry) => (work.type === 'book' ? e.page : e.episode) ?? 0;
      const hasProgressData = entries.some((e) => val(e) > 0);
      let reachedDate: string | undefined;
      if (total) {
        let max = 0;
        for (const e of entries) {
          max = Math.max(max, val(e));
          if (max >= total) {
            reachedDate = e.date;
            break;
          }
        }
      }
      if (reachedDate) {
        status = 'done';
        startDate = startDate ?? first.date;
        finishDate = reachedDate;
      } else if (hasProgressData || status !== 'done') {
        status = 'doing';
        startDate = startDate ?? first.date;
        finishDate = undefined;
      }
      // 已完成且没有任何页码/集数可判断 → 保持完成不动
    }
  }

  if (status !== work.status || startDate !== work.startDate || finishDate !== work.finishDate) {
    await db.works.put({ ...work, status, startDate, finishDate, updatedAt: Date.now() });
  }
}

/** 导出/导入用：读出全部数据 */
export async function readAll(): Promise<{ works: Work[]; entries: Entry[] }> {
  const [works, entries] = await Promise.all([db.works.toArray(), db.entries.toArray()]);
  return { works, entries };
}

/** 导入恢复：整库替换（调用前已在界面上向用户确认） */
export async function replaceAll(works: Work[], entries: Entry[]): Promise<void> {
  await db.transaction('rw', db.works, db.entries, async () => {
    await db.works.clear();
    await db.entries.clear();
    await db.works.bulkPut(works);
    await db.entries.bulkPut(entries);
  });
}
