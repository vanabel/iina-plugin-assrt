# IINA Plugin: Assrt（伪射手）

在 IINA 里从 [assrt.net](https://assrt.net) 搜索、挑选并下载中文字幕。

这不是从零对接 API，而是把 IINA 内置 Assrt 实现、[wilbeibi/iina-plugin-assrt](https://github.com/wilbeibi/iina-plugin-assrt) 的海外下载/自动加载，以及 [baxink/iina-plugin-assrt](https://github.com/baxink/iina-plugin-assrt) 的压缩包展开，收成一份可维护的 TypeScript 插件。

## 功能

打开本地视频且还没有中文字幕时，插件会自动搜索并挂上匹配最好的一条。也可以在「字幕 → 查找在线字幕 → Assrt (伪射手)」里手动挑选。下载成功后默认写成影片旁边的 `影片名.chs.srt`（或 `.cht` / `.zh`），下次打开同一文件时 IINA 会直接读到；可在插件设置里关掉。

剧集文件名里的 `S01E02`、`1x02`、`第02集` 会用来过滤整季字幕包，只列出当前这一集。压缩包如果提供了 `filelist`，每一条字幕文件都会出现在结果列表里，方便点选。

海外网络下 `fileN.assrt.net` 经常无法解析。插件会把下载地址改写到 `api.assrt.net`，并带上原来的 `Host`。API 默认走 HTTP，避开 assrt HTTPS 升级到 HTTP/3 后固定返回 500 的问题。配额超限和 5xx 会自动重试，主站失败时再试 `api.makedie.me`。

可选：本机装了 [alass](https://github.com/kaegi/alass) 时，下载后按视频音轨自动对轴。

## 安装

需要 IINA 1.4.0 或更高版本。

1. IINA → 设置 → 插件 → 从 GitHub 安装，输入：

   `vanabel/iina-plugin-assrt`

2. Token 可以留空。能登录 assrt.net 的话，到[个人设置页](https://secure.assrt.net/user/profile)复制自己的 API Token 会更稳；登不进去也可以先用，插件会回退到 IINA 内置的共用 Token。

本地开发：

```sh
npm install
npm test
npm run build
npm run link
```

然后完全退出并重新打开 IINA。改代码后执行 `npm run build`，再在 IINA 的插件菜单里 Reload。

## 设置

装好后要改两处，缺一不可。字幕源必须选插件这一项 **Assrt (伪射手)**，不要选列表里 IINA 自带的 `assrt.net`（内置实现遇到异常 JSON 会崩溃）。

**字幕**：设置 → 字幕 → 在线字幕，自动下载字幕来源选 `Assrt (伪射手) — Assrt (伪射手)`。

![IINA 字幕设置：在线字幕来源选 Assrt（伪射手）](docs/iina-subtitles.png)

**插件**：设置 → 插件，只勾选 `Assrt (伪射手)`。OpenSubtitles 等其它字幕插件关掉，避免再走别的源。

![IINA 插件设置：只启用 Assrt（伪射手）](docs/iina-plugins.png)

然后打开插件的「首选项」页（设置 → 插件 → Assrt (伪射手) → 首选项）。

## 建议设置

新账号大约每分钟只能请求 5 次。按下面配，一般播一部片子只会打 1 次搜索加 1 次详情，不容易把额度打满。

| 位置 | 选项 | 建议 |
| --- | --- | --- |
| 设置 → 字幕 → 在线字幕 | 自动下载字幕来源 | `Assrt (伪射手) — Assrt (伪射手)`，不要选 `assrt.net` |
| 设置 → 字幕 → 在线字幕 | 自动搜索在线字幕 | **关掉**（上图已关）。这是 IINA 自己那一套，和插件自动加载一起开会把配额打满 |
| 设置 → 插件 | 已安装插件 | 只启用 `Assrt (伪射手)` |
| 插件首选项 | API Token | 能登录就填自己的；不填也能搜，但更容易撞上限 |
| 插件首选项 | 打开视频时自动搜索并加载中文字幕 | **打开**。没有中文字幕轨时才会搜 |
| 插件首选项 | 下载后保存到视频所在目录 | **打开**（默认）。写成 `影片名.chs.srt` 旁路字幕 |
| 插件首选项 | 搜索时忽略压制组与分辨率 | **打开**（默认） |
| 插件首选项 | 最多搜索页数 | **1**（默认）。新账号不要加页 |
| 插件首选项 | 下载后用 alass 自动对轴 | 已安装 `alass-cli` 再打开，否则保持关闭 |
| 插件首选项 | alass 路径 / API 基址 | 都留空 |

搜不到时用「字幕 → 查找在线字幕」，必要时改用中文片名（例如「放牛班的春天」）。屏幕出现「配额超限」就等一分钟再搜。

## 自动对轴（可选）

需要本机已安装 `alass-cli` 和 `ffmpeg`：

```sh
brew install alass ffmpeg
```

Apple Silicon 上可执行文件一般在 `/opt/homebrew/bin/alass-cli`。装好后到插件首选项勾选「下载后用 alass 自动对轴」；路径可留空。未安装时插件会跳过对轴，不影响搜索和下载。

## 开发

```
src/           TypeScript 源码（纯函数可单测）
dist/index.js  IINA 实际加载的打包文件，需提交
pref.html      插件设置页
docs/          README 截图
test/          文件名解析、URL 改写、压缩包展开、排序
```

`Info.json` 的 `ghRepo` / `ghVersion` 供 IINA 检查更新。每次发布把 `version` 改掉，并把 `ghVersion` 加 1。

## 和现有实现的关系

IINA 源码里的 `AssrtSubtitle.swift` 仍是内置遗留实现，官方插件化只完成了 OpenSubtitles。社区已有两个 0 star 的 Assrt 插件，本仓库把它们的有效部分拆成可测试模块，而不是再写一套 API 调用。

| 来源 | 采用的部分 |
| --- | --- |
| IINA `AssrtSubtitle.swift` | search/detail 流程、错误码、filelist 下载 |
| wilbeibi/iina-plugin-assrt | 海外 Host 改写、HTTP/3 规避、自动加载、alass |
| baxink/iina-plugin-assrt | 压缩包展开成可选条目、`no_muxer` / `is_file`、配额说明 |

字幕数据来自 assrt.net。mpv 脚本请看 [AssrtOSS/mpv-assrt](https://github.com/AssrtOSS/mpv-assrt)，不要直接装进 IINA。

## 提交到 IINA 插件列表

插件在 GitHub 上稳定使用一段时间后，可以向 [iina/iina](https://github.com/iina/iina) 的 README「Community Plugins」发 PR，格式与现有条目一致：

```
- **[Assrt](https://github.com/vanabel/iina-plugin-assrt)** (`vanabel/iina-plugin-assrt`) - Search and download Chinese subtitles from assrt.net.
```

也可考虑同时发到 [cxwx/awesome-iina](https://github.com/cxwx/awesome-iina)。
