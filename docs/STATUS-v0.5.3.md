# 阅迹 · 项目现状报告 v0.5.3（App 化手感 · LIFEOS 五项目统一清单）

日期：2026-12-03 · 负责人：Atlas · 触发：所有者在主对话提出全局要求——五个项目在手机上用起来「像网页、不像 App」，统一做一轮 UI 显示层「App 化手感」更新。范围只限统一清单，不动数据层、不加新功能，字体规则（数据数字系统黑体加粗等宽、标题宋体）保持不变。

## 一、逐项落实

| # | 清单项 | 结果 |
|---|---|---|
| 1 | 全局禁点按灰色高亮 | 已有（:root 自 v0.1.0 起）＋本版加 `*` 全元素兜底 |
| 2 | UI 区域禁选字、禁长按系统菜单 | **本版新增**：`button/[role=button]/[role=radio]/[role=tab]/nav/.pressable/.ui-noselect` 统一 `user-select:none` + `-webkit-touch-callout:none`（覆盖底栏、所有按钮、列表行、顶栏、弹窗面板）；封面 `img` 禁长按存图菜单。**例外按清单执行**：输入框/文本域照常编辑；感受与摘句正文（详情页收藏句墙与历史记录、记录页、首页最近动态与最近记录，共 7 处）加 `.selectable-text`，照常可选可复制 |
| 3 | touch-action: manipulation | **本版新增**：链接/按钮/输入控件/列表行统一设置，消除点按延迟与双击缩放；底栏拖动手势区原有内联 `touch-action:none` 与之交集后仍为 none，液态玻璃药丸拖动不受影响 |
| 4 | overscroll-behavior: none | **本版补全**：原只有 body 的纵向，本版改 html+body 全向 none（去下拉刷新与橡皮筋）；弹窗面板与书架横滑筛选行补 `-webkit-overflow-scrolling: touch` 保留惯性滚动 |
| 5 | manifest 与状态栏 | 复查齐全、无改动：`display: standalone`、`apple-mobile-web-app-capable` 均在；theme-color 浅色 #f7f2e9 / 深色 #171310 与纸面底色及顶栏（bg-paper/90）一致 |
| 6 | 页面切换轻量过渡 | 已有达标、无改动：v0.4.1 起 `.view-enter` 淡入 0.22s（刻意只动 opacity——用 transform 会让 position:fixed 的书架 + 按钮被动画祖先拽偏，是已修过的老 bug，不回退） |
| 7 | 底部栏/弹窗安全区 | 复查达标、无改动：顶栏 pt-safe、底栏 pb-safe、正文底部留白 calc(env(safe-area-inset-bottom)+92px)、弹窗 pb-safe、书架悬浮 + 按钮 calc(env+96px) |

## 二、验证

- tsc 0 错误；单测 58/58；e2e 9/9（新增 1 例：计算样式探针断言底栏/按钮 user-select=none、按钮 touch-action=manipulation、点按高亮透明、html overscroll-behavior=none）。
- 数据层、备份格式、LIFEOS 交换协议、字体规则均未触碰；Dexie 仍 v1、备份仍 v2。
