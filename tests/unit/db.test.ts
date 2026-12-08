import { beforeEach, describe, expect, it } from 'vitest';
import { completionEntryFor, db, deleteEntry, deleteWork, ensureAllCompletionEntries, migrateTvEntryPositions, putEntry, putWork, readAll, replaceAll } from '../../src/lib/db';
import type { Entry, Work } from '../../src/lib/types';

const book: Work = {
  id: 'b1', type: 'book', title: '活着', creator: '余华', category: '文学',
  totalPages: 200, status: 'planned', highlight: false, createdAt: 1, updatedAt: 1,
};
const entry: Entry = {
  id: 'e1', workId: 'b1', date: '2026-11-02', page: 50, minutes: 30,
  feeling: '开头很稳', quote: '', createdAt: 1, updatedAt: 1,
};

beforeEach(async () => {
  await db.works.clear();
  await db.entries.clear();
});

describe('db CRUD', () => {
  it('新增作品与记录后能读回', async () => {
    await putWork(book);
    await putEntry(entry);
    const all = await readAll();
    expect(all.works).toHaveLength(1);
    expect(all.entries[0].page).toBe(50);
  });
  it('编辑作品覆盖同一 id，不产生副本', async () => {
    await putWork(book);
    await putWork({ ...book, title: '活着（修订版）', status: 'doing' });
    const all = await readAll();
    expect(all.works).toHaveLength(1);
    expect(all.works[0].title).toBe('活着（修订版）');
  });
  it('删除作品连带删除它的记录', async () => {
    await putWork(book);
    await putEntry(entry);
    await deleteWork('b1');
    const all = await readAll();
    expect(all.works).toHaveLength(0);
    expect(all.entries).toHaveLength(0);
  });
  it('删除单条记录不影响作品', async () => {
    await putWork(book);
    await putEntry(entry);
    await deleteEntry('e1');
    const all = await readAll();
    expect(all.works).toHaveLength(1);
    expect(all.entries).toHaveLength(0);
  });
  it('replaceAll 整库替换（导入恢复的底层）', async () => {
    await putWork(book);
    await replaceAll([{ ...book, id: 'b2', title: '新书' }], []);
    const all = await readAll();
    expect(all.works.map((w) => w.id)).toEqual(['b2']);
    expect(all.entries).toHaveLength(0);
  });
});

describe('syncWorkStatus 状态联动（v0.4.0）', () => {
  async function getWork(id: string) {
    return (await readAll()).works.find((w) => w.id === id)!;
  }
  it('第一条记录：计划中 → 在读，并补开始日期', async () => {
    await putWork(book);
    await putEntry(entry);
    const w = await getWork('b1');
    expect(w.status).toBe('doing');
    expect(w.startDate).toBe('2026-11-02');
  });
  it('记到总页数 → 自动读完，完成日期取达标记录的日期', async () => {
    await putWork(book);
    await putEntry(entry);
    await putEntry({ ...entry, id: 'e2', date: '2026-11-10', page: 200 });
    const w = await getWork('b1');
    expect(w.status).toBe('done');
    expect(w.finishDate).toBe('2026-11-10');
  });
  it('删掉达标记录 → 状态退回在读，完成日期清除（进度随记录重算）', async () => {
    await putWork(book);
    await putEntry(entry);
    await putEntry({ ...entry, id: 'e2', date: '2026-11-10', page: 200 });
    await deleteEntry('e2');
    const w = await getWork('b1');
    expect(w.status).toBe('doing');
    expect(w.finishDate).toBeUndefined();
  });
  it('删光记录 → 回到计划中', async () => {
    await putWork(book);
    await putEntry(entry);
    await deleteEntry('e1');
    const w = await getWork('b1');
    expect(w.status).toBe('planned');
  });
  it('手动锁定的状态不被联动覆盖', async () => {
    await putWork({ ...book, status: 'planned', statusLocked: true });
    await putEntry({ ...entry, page: 200 });
    const w = await getWork('b1');
    expect(w.status).toBe('planned');
    expect(w.finishDate).toBeUndefined();
  });
  it('暂停的作品记记录也不改状态', async () => {
    await putWork({ ...book, status: 'paused' });
    await putEntry(entry);
    const w = await getWork('b1');
    expect(w.status).toBe('paused');
  });
  it('已读完但没有任何页码数据时，不因新记录被退回在读', async () => {
    await putWork({ ...book, status: 'done', finishDate: '2026-11-01' });
    await putEntry({ ...entry, page: undefined });
    const w = await getWork('b1');
    expect(w.status).toBe('done');
    expect(w.finishDate).toBe('2026-11-01');
  });
describe('完成记录兜底（v0.5.4）', () => {
  const movieDone: Work = {
    id: 'm9', type: 'movie', title: '空枪', creator: '韩延', category: '剧情',
    durationMin: 118, durationSec: 30, status: 'done', finishDate: '2026-11-26', highlight: false, createdAt: 1, updatedAt: 1,
  };
  it('completionEntryFor：电影带片长（含秒）、书带总页数、剧带总集数，日期取完成日期', () => {
    const e = completionEntryFor(movieDone);
    expect(e.date).toBe('2026-11-26');
    expect(e.minutes).toBe(118);
    expect(e.seconds).toBe(30);
    expect(e.feeling).toBe('');
    expect(e.quote).toBe('');
    const b = completionEntryFor({ ...book, status: 'done', finishDate: '2026-11-01' });
    expect(b.page).toBe(200);
    expect(b.minutes).toBeUndefined();
    const t = completionEntryFor({ id: 't9', type: 'tv', title: '剧', creator: '', category: '', totalEpisodes: 24, status: 'done', finishDate: '2026-11-20', highlight: false, createdAt: 1, updatedAt: 1 });
    expect(t.episode).toBe(24);
  });
  it('putWork 存入已完成且零记录的电影 → 自动补一条完成记录，重复保存不重复补', async () => {
    await putWork(movieDone);
    await putWork(movieDone);
    const all = await readAll();
    expect(all.entries).toHaveLength(1);
    expect(all.entries[0].workId).toBe('m9');
    expect(all.entries[0].minutes).toBe(118);
    expect(all.works[0].status).toBe('done');
    expect(all.works[0].finishDate).toBe('2026-11-26');
  });
  it('未完成的作品不补；启动兜底只补零记录的已完成作品且幂等', async () => {
    const doingBook: Work = { ...book, id: 'b9', status: 'doing' };
    const doneWithEntry: Work = { ...movieDone, id: 'm8', title: '已有记录的片' };
    const existing: Entry = { id: 'e8', workId: 'm8', date: '2026-11-25', minutes: 100, feeling: 'x', quote: '', createdAt: 1, updatedAt: 1 };
    await replaceAll([movieDone, doneWithEntry, doingBook], [existing]);
    await ensureAllCompletionEntries();
    await ensureAllCompletionEntries();
    const all = await readAll();
    expect(all.entries.filter((e) => e.workId === 'm9')).toHaveLength(1);
    expect(all.entries.filter((e) => e.workId === 'm8')).toHaveLength(1);
    expect(all.entries.filter((e) => e.workId === 'b9')).toHaveLength(0);
  });
});

  it('电影第一条记录即看完，完成日期取记录日期', async () => {
    const mv: Work = {
      id: 'm1', type: 'movie', title: '重庆森林', creator: '王家卫', category: '剧情',
      durationMin: 102, status: 'planned', highlight: false, createdAt: 1, updatedAt: 1,
    };
    await putWork(mv);
    await putEntry({ id: 'me1', workId: 'm1', date: '2026-10-03', minutes: 102, feeling: '', quote: '', createdAt: 1, updatedAt: 1 });
    const w = await getWork('m1');
    expect(w.status).toBe('done');
    expect(w.finishDate).toBe('2026-10-03');
  });
});

describe('电视剧旧记录位置迁移（v0.6.0）', () => {
  const tv: Work = {
    id: 't1', type: 'tv', title: '百日谎言', creator: '刘仁植', category: '历史',
    totalEpisodes: 16, status: 'doing', highlight: false, createdAt: 1, updatedAt: 1,
  };
  const e = (id: string, date: string, episode: number, minutes?: number, seconds?: number, createdAt = 1): Entry => ({
    id, workId: 't1', date, episode, minutes, seconds, feeling: '', quote: '', createdAt, updatedAt: createdAt,
  });

  it('同一集两次「时长」逐条递增 → 识别为位置：第二条时长重算为位置差', async () => {
    await replaceAll(
      [tv],
      [
        e('a', '2026-12-08', 1, 47, 27, 1),
        e('b', '2026-12-09', 1, 74, 12, 2),
      ],
    );
    await migrateTvEntryPositions();
    const all = await readAll();
    const [a, b] = [...all.entries].sort((x, y) => x.createdAt - y.createdAt);
    expect([a.posMin, a.posSec]).toEqual([47, 27]);
    expect([a.minutes, a.seconds]).toEqual([47, 27]);
    expect([b.posMin, b.posSec]).toEqual([74, 12]);
    expect([b.minutes, b.seconds]).toEqual([26, 45]); // 累计从 2 小时 2 分修正为 74 分 12 秒
    // 幂等：再跑一遍不再改
    await migrateTvEntryPositions();
    const again = await readAll();
    expect(again.entries.find((x) => x.id === 'b')?.minutes).toBe(26);
  });

  it('不命中的不动：单条记录、时长不递增、超 200 分钟', async () => {
    await replaceAll(
      [tv],
      [
        e('a', '2026-12-08', 1, 47, 27, 1),
        e('b', '2026-12-09', 1, 30, 0, 2), // 不递增
        e('c', '2026-12-09', 2, 45, 0, 3), // 单条一集
        e('d', '2026-12-10', 3, 210, 0, 4), // 超长
        e('f', '2026-12-11', 3, 220, 0, 5),
      ],
    );
    await migrateTvEntryPositions();
    const all = await readAll();
    for (const x of all.entries) {
      expect(x.posMin).toBeUndefined();
      expect(x.posSec).toBeUndefined();
    }
    expect(all.entries.find((x) => x.id === 'a')?.minutes).toBe(47);
  });
});
