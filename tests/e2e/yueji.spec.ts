import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// 阅迹 v0.1.0 全流程：添加书籍 → 阅读记录与进度 → 刷新恢复 → 读完 →
// 添加电影与观影记录 → 编辑 → 年度回顾 → 导出备份校验 → 删除记录与作品。
test('阅迹全流程', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('button', { name: '添加第一部作品' })).toBeVisible();

  // ---- 添加书籍《活着》----
  await page.getByRole('button', { name: '添加第一部作品' }).click();
  await page.getByLabel('作品名').fill('活着');
  await page.getByLabel('创作者').fill('余华');
  await page.getByRole('button', { name: '文学', exact: true }).click();
  await page.getByLabel('总页数').fill('200');
  await page.getByRole('radio', { name: '在读' }).click();
  await page.getByLabel('开始日期').fill('2026-11-18');
  await page.getByRole('button', { name: '保存', exact: true }).click();

  // ---- 进书架打开详情 ----
  await page.getByRole('button', { name: '书架' }).click();
  await page.getByText('《活着》').first().click();
  await expect(page.getByRole('heading', { name: '《活着》' })).toBeVisible();

  // ---- 记一次阅读：读到 80 页 ----
  await page.getByRole('button', { name: '＋ 记一次阅读' }).click();
  await page.getByLabel('记录日期').fill('2026-11-19');
  await page.getByLabel('读到第几页').fill('80');
  await page.getByLabel('时长分钟').fill('40');
  await page.getByRole('button', { name: '＋ 写点感受 / 收藏一句话' }).click();
  await page.getByLabel('想法和感受').fill('福贵把苦日子过成了平常日子。');
  await page.getByLabel('收藏的句子').fill('人是为了活着本身而活着的');
  await page.getByRole('button', { name: '保存记录' }).click();

  // 进度 = 80/200 = 40%
  await expect(page.getByText('40%')).toBeVisible();
  await expect(page.getByText('福贵把苦日子过成了平常日子。').first()).toBeVisible();
  await expect(page.getByText('「人是为了活着本身而活着的」').first()).toBeVisible();

  // ---- 刷新后数据仍在 ----
  await page.reload();
  await page.getByRole('button', { name: '书架' }).click();
  await page.getByText('《活着》').first().click();
  await expect(page.getByText('40%')).toBeVisible();
  await expect(page.getByText('福贵把苦日子过成了平常日子。').first()).toBeVisible();

  // ---- 再记一次，读到最后一页 → 自动读完 ----
  await page.getByRole('button', { name: '＋ 记一次阅读' }).click();
  await page.getByLabel('读到第几页').fill('200');
  await page.getByRole('button', { name: '＋ 写点感受 / 收藏一句话' }).click();
  await page.getByLabel('想法和感受').fill('读完了，后劲很大。');
  await page.getByRole('button', { name: '保存记录' }).click();
  await expect(page.getByText('100%')).toBeVisible();
  await expect(page.getByText('读完', { exact: true }).first()).toBeVisible();

  // ---- 添加电影《重庆森林》并记观影 ----
  await page.getByRole('button', { name: '返回' }).click();
  await page.getByRole('button', { name: '添加作品' }).click();
  await page.getByRole('dialog').getByRole('radio', { name: '🎬 电影' }).click();
  await page.getByLabel('作品名').fill('重庆森林');
  await page.getByLabel('创作者').fill('王家卫');
  await page.getByRole('button', { name: '剧情', exact: true }).click();
  await page.getByLabel('片长分钟').fill('102');
  await page.getByRole('button', { name: '保存', exact: true }).click();

  await page.getByText('《重庆森林》').first().click();
  await page.getByRole('button', { name: '＋ 记一次观影' }).click();
  await page.getByRole('button', { name: '＋ 写点感受 / 收藏一句话' }).click();
  await page.getByLabel('想法和感受').fill('像一场潮湿的梦。');
  await page.getByLabel('收藏的句子').fill('我们最接近的时候，距离只有0.01公分');
  await page.getByRole('button', { name: '保存记录' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('像一场潮湿的梦。').first()).toBeVisible();

  // ---- 编辑电影：改成印象深刻 ----
  await page.getByRole('button', { name: '编辑作品' }).click();
  await page.getByLabel('印象深刻').check();
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.getByText('印象深刻').first()).toBeVisible();

  // ---- 年度回顾：2026 年 1 本读完 + 1 部看过 ----
  await page.getByRole('button', { name: '返回' }).click();
  await page.getByRole('button', { name: '回顾' }).click();
  await expect(page.getByText('本读完的书')).toBeVisible();
  await expect(page.getByText('部看完的电影')).toBeVisible();
  await expect(page.getByText('《重庆森林》').first()).toBeVisible(); // 印象深刻区

  // ---- 导出备份并校验内容 ----
  await page.getByRole('button', { name: '我的' }).click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: '导出备份（JSON）' }).click(),
  ]);
  const path = await download.path();
  const backup = JSON.parse(await readFile(path!, 'utf8'));
  expect(backup.app).toBe('yueji');
  expect(backup.works).toHaveLength(2);
  expect(backup.entries).toHaveLength(3);

  // ---- 删除一条记录 ----
  await page.getByRole('button', { name: '书架' }).click();
  await page.getByText('《重庆森林》').first().click();
  await page.getByText('像一场潮湿的梦。').click();
  await page.getByRole('button', { name: '删除这条记录' }).click();
  await page.getByRole('button', { name: '再点一次确认删除' }).click();
  await expect(page.getByText('像一场潮湿的梦。')).toHaveCount(0);

  // ---- 删除整部作品（连带记录）----
  await page.getByRole('button', { name: '编辑作品' }).click();
  await page.getByRole('button', { name: /删除这部作品/ }).click();
  await page.getByRole('button', { name: '再点一次确认删除' }).click();
  await page.getByRole('button', { name: '书架' }).click();
  await expect(page.getByText('《重庆森林》')).toHaveCount(0);
  await expect(page.getByText('《活着》').first()).toBeVisible();
});

// v0.3.0：电视剧（集数进度、看到最后一集自动看完）+ 封面上传并持久化。
test('电视剧与封面', async ({ page }) => {
  // 一张标准 1x1 PNG 作为海报（测试用小图，产品会压缩成 JPEG 存储）
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  );
  await page.goto('./');
  await page.getByRole('button', { name: '添加第一部作品' }).click();
  await page.getByRole('dialog').getByRole('radio', { name: '📺 剧' }).click();
  await page.getByLabel('作品名').fill('漫长的季节');
  await page.getByLabel('创作者').fill('辛爽');
  await page.getByRole('button', { name: '悬疑', exact: true }).click();
  await page.getByLabel('总集数').fill('12');
  await page.getByRole('radio', { name: '在看' }).click();
  await page.getByRole('dialog').locator('input[type="file"]').setInputFiles({ name: 'poster.png', mimeType: 'image/png', buffer: png });
  // 表单里立刻能预览封面
  await expect(page.getByRole('dialog').getByAltText('《漫长的季节》封面')).toBeVisible();
  await page.getByRole('button', { name: '保存', exact: true }).click();

  await page.getByRole('button', { name: '书架' }).click();
  await page.getByText('《漫长的季节》').first().click();
  // 详情页有封面大图
  await expect(page.getByAltText('《漫长的季节》封面')).toBeVisible();

  // 记一次追剧：看到第 7 集
  await page.getByRole('button', { name: '＋ 记一次追剧' }).click();
  await page.getByLabel('看到第几集').fill('7');
  await page.getByRole('button', { name: '＋ 写点感受 / 收藏一句话' }).click();
  await page.getByLabel('想法和感受').fill('王响的执念看得人心酸。');
  await page.getByLabel('收藏的句子').fill('往前看，别回头');
  await page.getByRole('button', { name: '保存记录' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('58%')).toBeVisible();
  await expect(page.getByText('看到 7 / 12 集')).toBeVisible();

  // 看到最后一集 → 自动看完
  await page.getByRole('button', { name: '＋ 记一次追剧' }).click();
  await page.getByLabel('看到第几集').fill('12');
  await page.getByRole('button', { name: '＋ 写点感受 / 收藏一句话' }).click();
  await page.getByLabel('想法和感受').fill('看完了，秋天真短。');
  await page.getByRole('button', { name: '保存记录' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('100%')).toBeVisible();
  await expect(page.getByText('看完', { exact: true }).first()).toBeVisible();

  // 刷新后封面与进度都还在
  await page.reload();
  await page.getByRole('button', { name: '书架' }).click();
  await page.getByText('《漫长的季节》').first().click();
  await expect(page.getByAltText('《漫长的季节》封面')).toBeVisible();
  await expect(page.getByText('100%')).toBeVisible();

  // 年度回顾里有这部剧
  await page.getByRole('button', { name: '返回' }).click();
  await page.getByRole('button', { name: '回顾' }).click();
  await expect(page.getByText('部看完的剧')).toBeVisible();
  await expect(page.getByText('《漫长的季节》').first()).toBeVisible();
});

// v0.4.0 P0 回归：只加作品、直接标看完（一部剧一部记录都没记）→ 首页「最近观看」也必须出现。
test('最近观看包含无记录的已看完作品', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: '添加第一部作品' }).click();
  await page.getByRole('dialog').getByRole('radio', { name: '📺 剧' }).click();
  await page.getByLabel('作品名').fill('太阳的后裔');
  await page.getByLabel('创作者').fill('李应福');
  await page.getByLabel('总集数').fill('16');
  await page.getByRole('radio', { name: '看完' }).click();
  await page.getByRole('button', { name: '保存', exact: true }).click();

  // 回到首页：最近观看里能看到这部剧
  await page.getByRole('button', { name: '首页' }).click();
  await expect(page.getByText('最近观看')).toBeVisible();
  await expect(page.getByText('《太阳的后裔》').first()).toBeVisible();
});

// v0.4.0 状态重算：读满自动读完；删掉达标记录后状态与进度一起退回。
test('删除达标记录后状态退回', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: '添加第一部作品' }).click();
  await page.getByLabel('作品名').fill('短书');
  await page.getByLabel('创作者').fill('某作者');
  await page.getByLabel('总页数').fill('100');
  await page.getByRole('button', { name: '保存', exact: true }).click();

  await page.getByRole('button', { name: '书架' }).click();
  await page.getByText('《短书》').first().click();
  await page.getByRole('button', { name: '＋ 记一次阅读' }).click();
  await page.getByLabel('读到第几页').fill('50');
  await page.getByRole('button', { name: '＋ 写点感受 / 收藏一句话' }).click();
  await page.getByLabel('想法和感受').fill('读了一半。');
  await page.getByRole('button', { name: '保存记录' }).click();
  await expect(page.getByText('50%')).toBeVisible();

  await page.getByRole('button', { name: '＋ 记一次阅读' }).click();
  await page.getByLabel('读到第几页').fill('100');
  await page.getByRole('button', { name: '＋ 写点感受 / 收藏一句话' }).click();
  await page.getByLabel('想法和感受').fill('读完了。');
  await page.getByRole('button', { name: '保存记录' }).click();
  await expect(page.getByText('100%')).toBeVisible();
  await expect(page.getByText('读完', { exact: true }).first()).toBeVisible();

  // 删掉「读完了」那条 → 回到在读、进度 50%
  await page.getByText('读完了。').click();
  await page.getByRole('button', { name: '删除这条记录' }).click();
  await page.getByRole('button', { name: '再点一次确认删除' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('50%')).toBeVisible();
  await expect(page.getByText('在读', { exact: true }).first()).toBeVisible();
});

// 恢复流程：导出 → 删除全部数据 → 用备份文件导入 → 数据回来。
test('导出备份后可导入恢复', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: '添加第一部作品' }).click();
  await page.getByLabel('作品名').fill('三国演义');
  await page.getByLabel('创作者').fill('罗贯中');
  await page.getByRole('button', { name: '保存', exact: true }).click();

  await page.getByRole('button', { name: '我的' }).click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: '导出备份（JSON）' }).click(),
  ]);
  const backupPath = await download.path();
  expect(backupPath).toBeTruthy();

  // 删掉这本书，书架变空
  await page.getByRole('button', { name: '书架' }).click();
  await page.getByText('《三国演义》').first().click();
  await page.getByRole('button', { name: '编辑作品' }).click();
  await page.getByRole('button', { name: /删除这部作品/ }).click();
  await page.getByRole('button', { name: '再点一次确认删除' }).click();
  await page.getByRole('button', { name: '书架' }).click();
  await expect(page.getByText('《三国演义》')).toHaveCount(0);

  // 导入备份恢复
  await page.getByRole('button', { name: '我的' }).click();
  await page.locator('input[type="file"]').setInputFiles(backupPath!);
  await page.getByRole('button', { name: '确认恢复' }).click();
  await expect(page.getByText(/恢复完成/)).toBeVisible();
  await page.getByRole('button', { name: '书架' }).click();
  await expect(page.getByText('《三国演义》').first()).toBeVisible();
});

test('电影时长可记到秒（v0.4.3）：片长与记录都支持分+秒', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: '添加第一部作品' }).click();
  await page.getByRole('dialog').getByRole('radio', { name: '🎬 电影' }).click();
  await page.getByLabel('作品名').fill('八仙');
  await page.getByLabel('创作者').fill('佚名');
  await page.getByRole('button', { name: '剧情', exact: true }).click();
  await page.getByLabel('片长分钟').fill('143');
  await page.getByLabel('片长秒').fill('16');
  await page.getByRole('button', { name: '保存', exact: true }).click();

  // 详情页：片长显示到秒
  await page.getByRole('button', { name: '书架' }).click();
  await page.getByText('《八仙》').first().click();
  await expect(page.getByText('143 分 16 秒').first()).toBeVisible();

  // 记一次观影：时长填分+秒，保存后历史里精确到秒，累计按折算取整
  await page.getByRole('button', { name: '＋ 记一次观影' }).click();
  await page.getByLabel('时长分钟').fill('143');
  await page.getByLabel('时长秒').fill('16');
  await page.getByRole('button', { name: '保存记录' }).click();
  await expect(page.getByText('143 分 16 秒').first()).toBeVisible();
  await expect(page.getByText('累计 2 小时 23 分')).toBeVisible();
});

test('联网找封面（v0.5.0）：选海报后自动补导演、主演、年份', async ({ page }) => {
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M8AAwMCAO+ip1sAAAAASUVORK5CYII=',
    'base64',
  );
  // Bangumi 搜索：一部《重庆森林》候选
  await page.route('**/api.bgm.tv/v0/search/subjects*', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        total: 1,
        data: [
          {
            id: 1,
            name: '重慶森林',
            name_cn: '重庆森林',
            date: '1994-07-14',
            nsfw: false,
            images: {
              large: 'https://lain.bgm.tv/pic/cover/l/fake.jpg',
              medium: 'https://lain.bgm.tv/pic/cover/m/fake.jpg',
              common: 'https://lain.bgm.tv/pic/cover/c/fake.jpg',
            },
          },
        ],
      }),
    }),
  );
  await page.route('**/lain.bgm.tv/**', (route) => route.fulfill({ contentType: 'image/jpeg', body: png }));
  // Wikidata：搜索 → 演职员 claims → 人名 labels
  await page.route('**/www.wikidata.org/**', (route) => {
    const url = route.request().url();
    if (url.includes('wbsearchentities')) {
      return route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({ search: [{ id: 'Q766263', label: '重庆森林', description: '1994年香港電影' }] }),
      });
    }
    if (url.includes('props=claims')) {
      const claim = (id: string) => ({ mainsnak: { datavalue: { value: { id } } } });
      return route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({
          entities: {
            Q766263: {
              id: 'Q766263',
              claims: {
                P57: [claim('Q55431')],
                P161: [claim('Q256942'), claim('Q319001')],
                P577: [{ mainsnak: { datavalue: { value: { time: '+1994-07-14T00:00:00Z' } } } }],
              },
            },
          },
        }),
      });
    }
    return route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        entities: {
          Q55431: { id: 'Q55431', labels: { 'zh-hans': { language: 'zh-hans', value: '王家卫' } } },
          Q256942: { id: 'Q256942', labels: { 'zh-hans': { language: 'zh-hans', value: '林青霞' } } },
          Q319001: { id: 'Q319001', labels: { 'zh-hans': { language: 'zh-hans', value: '梁朝伟' } } },
        },
      }),
    });
  });

  await page.goto('./');
  await page.getByRole('button', { name: '添加第一部作品' }).click();
  await page.getByRole('dialog').getByRole('radio', { name: '🎬 电影' }).click();
  await page.getByLabel('作品名').fill('重庆森林');
  await page.getByRole('button', { name: '联网找封面' }).click();
  await page.getByRole('button', { name: /重庆森林/ }).click();

  // 导演、主演、年份被自动补上（只填空栏）
  await expect(page.getByLabel('创作者')).toHaveValue('王家卫');
  await expect(page.getByLabel('主演')).toHaveValue('林青霞、梁朝伟');
  await expect(page.getByLabel('年份')).toHaveValue('1994');
  await expect(page.getByText(/已补上：封面、年份、导演、主演/)).toBeVisible();

  await page.getByRole('button', { name: '保存', exact: true }).click();
  await page.getByRole('button', { name: '书架' }).click();
  await page.getByText('《重庆森林》').first().click();
  await expect(page.getByText('主演 林青霞、梁朝伟')).toBeVisible();
});

test('TMDB 找封面（v0.5.1）：填了密钥后优先 TMDB，补导演/主演/类型', async ({ page }) => {
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M8AAwMCAO+ip1sAAAAASUVORK5CYII=',
    'base64',
  );
  await page.addInitScript(() => localStorage.setItem('yueji.tmdb.key', 'test-key'));
  await page.route('**/api.themoviedb.org/**', (route) => {
    const url = route.request().url();
    if (url.includes('/search/')) {
      return route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({
          results: [{ id: 111, title: '重庆森林', release_date: '1994-07-14', poster_path: '/cq.jpg', genre_ids: [18] }],
        }),
      });
    }
    if (url.includes('/credits')) {
      return route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({
          cast: [
            { name: '林青霞', order: 0 },
            { name: '梁朝伟', order: 1 },
          ],
          crew: [{ name: '王家卫', job: 'Director' }],
        }),
      });
    }
    // 详情：片长 99 分钟（v0.5.2 起按 id 拉详情补片长）
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ runtime: 99 }) });
  });
  await page.route('**/image.tmdb.org/**', (route) => route.fulfill({ contentType: 'image/jpeg', body: png }));

  await page.goto('./');
  await page.getByRole('button', { name: '添加第一部作品' }).click();
  await page.getByRole('dialog').getByRole('radio', { name: '🎬 电影' }).click();
  await page.getByLabel('作品名').fill('重庆森林');
  await page.getByRole('button', { name: '联网找封面' }).click();
  // 候选来自 TMDB（来源标签可见）
  await expect(page.getByText('TMDB').first()).toBeVisible();
  await page.getByRole('button', { name: /重庆森林/ }).click();
  await expect(page.getByLabel('创作者')).toHaveValue('王家卫');
  await expect(page.getByLabel('主演')).toHaveValue('林青霞、梁朝伟');
  await expect(page.getByLabel('年份')).toHaveValue('1994');
  await expect(page.getByLabel('分类')).toHaveValue('剧情');
  await expect(page.getByLabel('片长分钟')).toHaveValue('99');
});

test('看完但没记记录的电影（v0.5.4）：自动补完成记录、回顾计入片长、首页最近只留 3 条', async ({ page }) => {
  await page.goto('./');
  // 联网加片式的建法：添加作品时直接选「看完」，从没用过「记一次」
  await page.getByRole('button', { name: '添加第一部作品' }).click();
  await page.getByRole('dialog').getByRole('radio', { name: '🎬 电影' }).click();
  await page.getByLabel('作品名').fill('补记测试片');
  await page.getByLabel('片长分钟').fill('90');
  await page.getByRole('dialog').getByRole('radio', { name: '看完', exact: true }).click();
  await page.getByLabel('完成日期').fill('2026-11-27');
  await page.getByRole('button', { name: '保存', exact: true }).click();

  // 记录页应能查到这部电影，时长按片长 90 分钟（= 1 小时 30 分）
  await page.getByRole('button', { name: '记录' }).click();
  await expect(page.getByText('《补记测试片》')).toBeVisible();
  await expect(page.getByText(/1 小时 30 分/)).toBeVisible();

  // 回顾总时长计入这 90 分钟
  await page.getByRole('button', { name: '回顾' }).click();
  await expect(page.getByText('1 小时 30 分')).toBeVisible();

  // 再加三部看完的电影（完成日期逐日递减），首页最近观看/最近记录都只留最近 3 条
  await page.getByRole('button', { name: '书架' }).click();
  const extra: Array<[string, string]> = [
    ['片三', '2026-11-26'],
    ['片二', '2026-11-25'],
    ['片一', '2026-11-24'],
  ];
  for (const [title, date] of extra) {
    await page.getByRole('button', { name: '添加作品' }).click();
    await page.getByRole('dialog').getByRole('radio', { name: '🎬 电影' }).click();
    await page.getByLabel('作品名').fill(title);
    await page.getByRole('dialog').getByRole('radio', { name: '看完', exact: true }).click();
    await page.getByLabel('完成日期').fill(date);
    await page.getByRole('button', { name: '保存', exact: true }).click();
  }
  await page.getByRole('button', { name: '首页' }).click();
  await expect(page.getByText('《补记测试片》').first()).toBeVisible();
  await expect(page.getByText('《片三》').first()).toBeVisible();
  await expect(page.getByText('《片一》')).toHaveCount(0);
});

test('电视剧分段看一集（v0.6.0）：填播放位置，时长按位置差自动算，不再重复累计', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: '添加第一部作品' }).click();
  await page.getByRole('dialog').getByRole('radio', { name: '📺 剧' }).click();
  await page.getByLabel('作品名').fill('分段追剧测试');
  await page.getByLabel('总集数').fill('16');
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await page.getByRole('button', { name: '书架' }).click();
  await page.getByText('《分段追剧测试》').first().click();

  // 第一次：第 1 集看到 47:27 就停
  await page.getByRole('button', { name: '＋ 记一次追剧' }).click();
  await page.getByLabel('看到第几集').fill('1');
  await page.getByLabel('本集位置分钟').fill('47');
  await page.getByLabel('本集位置秒').fill('27');
  await page.getByRole('button', { name: '保存记录' }).click();
  await expect(page.getByText('47 分 27 秒').first()).toBeVisible();
  await expect(page.getByText(/累计 47 分钟/)).toBeVisible();

  // 第二次：接着看到第 1 集结尾 74:12 —— 这次时长应是 26:45，累计 1 小时 14 分（不是 2 小时 2 分）
  await page.getByRole('button', { name: '＋ 记一次追剧' }).click();
  await page.getByLabel('看到第几集').fill('1');
  await page.getByLabel('本集位置分钟').fill('74');
  await page.getByLabel('本集位置秒').fill('12');
  await page.getByRole('button', { name: '保存记录' }).click();
  await expect(page.getByText('26 分 45 秒').first()).toBeVisible();
  await expect(page.getByText(/累计 1 小时 14 分/)).toBeVisible();

  // 第三次：看第 2 集到 30:00 —— 第 1 集已看完，剩余 0，这次就是 30 分钟
  await page.getByRole('button', { name: '＋ 记一次追剧' }).click();
  await page.getByLabel('看到第几集').fill('2');
  await page.getByLabel('本集位置分钟').fill('30');
  await page.getByRole('button', { name: '保存记录' }).click();
  await expect(page.getByText('30 分钟').first()).toBeVisible();
  await expect(page.getByText(/累计 1 小时 44 分/)).toBeVisible();
});

test('App 化手感（v0.5.3）：UI 禁选字/禁长按菜单、点按无延迟手势、页面无橡皮筋回弹', async ({ page }) => {
  await page.goto('./');
  const probe = await page.evaluate(() => {
    const nav = document.querySelector('nav');
    const btn = nav?.querySelector('button');
    const cs = btn ? getComputedStyle(btn) : null;
    const input = document.querySelector('input');
    return {
      navSelect: nav ? getComputedStyle(nav).userSelect : '',
      btnSelect: cs?.userSelect ?? '',
      btnTouch: cs?.touchAction ?? '',
      btnTap: (cs as unknown as { webkitTapHighlightColor?: string })?.webkitTapHighlightColor ?? '',
      overscroll: getComputedStyle(document.documentElement).overscrollBehavior,
      inputSelect: input ? getComputedStyle(input).userSelect : 'no-input',
    };
  });
  expect(probe.navSelect).toBe('none');
  expect(probe.btnSelect).toBe('none');
  expect(probe.btnTouch).toBe('manipulation');
  expect(probe.btnTap).toBe('rgba(0, 0, 0, 0)');
  expect(probe.overscroll).toBe('none');
});
