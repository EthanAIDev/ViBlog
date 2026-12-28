# Ethan 的项目与技术笔记

[Ethan](https://exl.qzz.io/) 展示我做的 AI 数据工具、实现过程与开发笔记。首页可以直接进入项目，也可以点开桌面物品，找到相关笔记或项目截图。ViBlog 是这个网站的源码仓库。

![Ethan 浅色首页](public/social/cover.jpg)

## 站名

[site.config.mjs](site.config.mjs) 中的 `identity.name` 是站名，默认为 Ethan。设置构建环境变量 `SITE_NAME` 可单独覆盖。更新后重新构建即可同步导航、浏览器标题、分享信息和旧地址跳转页。作者署名、联系方式、GitHub 仓库和域名各自独立。分享图是实拍的页面截图，修改字标后可一并更新 `public/social/cover.jpg`。

## 本地运行

使用 Node.js 22.23.4 以上版本和 npm 9.6.5 以上版本。仓库的 `.node-version` 指定了推荐版本。

```sh
npm ci
npm start
```

开发服务默认使用 [127.0.0.1:3000](http://127.0.0.1:3000/)。Astro 会在终端显示实际地址。旧版首页探索稿保留在 [设计存档](design-prototypes/2026-12-27-home/README.md)，仅开发环境可通过 `/preview/` 查看。

| 命令 | 用途 |
| --- | --- |
| `npm run assets` | 同步图像，生成响应式 WebP、头像图标和旧链接跳转页 |
| `npm run build-manifest` | 从文章和项目文件重建索引 |
| `npm run check` | 检查 TypeScript 与 Astro 组件 |
| `npm run build` | 重建索引和素材，生成静态站点到 `dist/` |
| `npm run preview` | 在本地查看构建结果 |
| `npm run sync:github` | 手动同步公开 GitHub 数据，平时由 GitHub Actions 定时执行 |
| `npm run test:activity` | 离线测试仓库筛选、贡献日历、小电脑问候和笔记推荐 |
| `npm run verify:release` | 类型检查、构建，并检查收录配置、站内链接、内容、资源和分享图 |

## 页面与操作

| 页面 | 访问与使用方式 |
| --- | --- |
| 首页 `/` | 点按或用键盘打开物件卡片。项目名称和项目截图通往同一详情页 |
| 技术笔记 `/posts/` | 输入关键词，按分类或标签筛选。地址栏保留当前条件与页码 |
| 文章 `/articles/<id>/` | 桌面滚动目录、手机折叠目录、代码复制、公式、流程图和图片放大 |
| 项目 `/projects/` | 从真实界面预览进入项目 |
| 案例 `/projects/<id>/` | 查看源码、技术选型和实现过程。图库支持方向键、左右滑动和原图 |
| 关于 `/about/` | 个人介绍、开发足迹和联系方式。可直达 `/about/#activity` 或 `/about/#contact` |
| 404 | 返回首页或技术笔记 |

顶部搜索按钮或 `Ctrl/⌘ + K` 可搜索项目和文章。用上下键选择、回车打开、Esc 关闭。`/` 在文章列表聚焦本页搜索，其他页面打开全站搜索。全站只显示浅色和深色。首次打开参考系统偏好，后续使用本地保存的选择。系统减少动态效果设置会关闭浮动和视差。

首页小电脑按访客当地时间问候，长时间闲置会打盹。点开可抽一篇已发布的笔记，快速连点三下有彩蛋。日历支持触摸、鼠标和键盘。左右键切换日期，Page Up / Page Down 跳一周，Home / End 到首尾。

## GitHub 同步

[定时工作流](.github/workflows/activity.yml) 在北京时间每天 03:23 计划执行，也能在 Actions 中手动运行。它读取 `identity.github` 对应的公开仓库和 GitHub 贡献日历，使用仓库自带的令牌。仓库数、Star 合计和按仓库统计的主要语言均排除 Fork。最近更新不计本站自动同步提交。贡献图使用 GitHub 的每日计数，覆盖标注日期往前 365 天。

工作流只在数据变化或跨月时向 `main` 提交 [快照](src/data/github.json)，触发静态站重新部署。同步失败保留上一份完整数据。网站构建和访客浏览均无需请求 GitHub。修改同步脚本后推送会执行一次读取校验，不会在此次校验中推送快照。

## 维护

- 在 [articles](articles/) 中编辑每篇文章的 `index.md` 和 `meta.json`。可用 `listTitle`、`excerpt` 设定列表标题和导语，正文页保留原题。
- 在 [projects](projects/) 中维护每个项目的 `detail.json` 和截图。ViBlog 案例也保留早期网站的开发记录。具体格式见[内容维护指南](docs/内容维护指南.md)。
- [Layout.astro](src/layouts/Layout.astro) 提供公共导航与分享信息。[桌面物件](src/components/Desktop.astro) 对应的六张透明图片位于 [src/assets/desk](src/assets/desk/)。文章筛选使用 React，其余页面由 Astro 输出静态 HTML，阅读交互在 [src/lib](src/lib/) 中实现。
- `public/articles`、`public/projects`、`public/assets` 和 `public/media` 都是构建生成的镜像。编辑仓库根目录下的源文件。更换 `assets/avatars/about-avatar.jpg` 后会重新生成站点图标。
- 页面外观见[设计规范](DESIGN.md)和[产品说明](PRODUCT.md)。

## 发布

构建命令为 `npm run build`，发布目录为 `dist/`。静态托管平台应使用生成的 `404.html` 和 `_headers`。原有的 `posts.html`、`projects.html`、`about.html`、`article.html?id=…` 和 `project.html?id=…` 入口仍可使用。

默认构建禁止搜索收录。正式环境配置 `SITE_ENV=production`，并按需用 `SITE_URL` 覆盖默认地址 `https://exl.qzz.io`。构建会验证源地址，并生成 canonical、分享链接、robots.txt 和站点地图。详见[上线清单](docs/launch-checklist.md)。

MIT License
