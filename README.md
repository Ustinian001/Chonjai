# 安全加固说明（纯静态站 · GitHub Pages）

本目录是「无登录/注册」的纯静态展示站，部署在 GitHub Pages，无后端、无数据库、
无表单、无上传、无 API。安全加固主要通过各页面的 CSP meta 标签实现。

## 文件清单

| 文件 / 目录 | 作用 |
|---|---|
| `index.html` | 主页：CSP meta、Referrer-Policy、主题入口、作品卡片与本页视频弹窗（不含内联图片，图片一律走 `img/`） |
| `about.html` | 崇虔斋简介页：与主页同一套样式（`home.css` + `about.css`），立斋黄历卡、释义卡、结语 |
| `404.html` | 极简错误页；样式与脚本内联，CSP 单独放行 `unsafe-inline` |
| `css/script.css` | 旧版公共样式（深色星空版导航 / 玻璃条 / 抽屉菜单），页面已不再引用（留作备份） |
| `css/home.css` | 主页与简介页共用样式：变量与渐变背景、玻璃卡片、作品卡配色、视频弹窗、「禁止另存」相关样式 |
| `css/about.css` | 简介页排版：章节标题竖条、图片卡、真言框、四格卡、黄历卡、要点列表、结语引用 |
| `js/theme-init.js` | 首帧前同步执行的主题初始化（读本地存储 / 系统偏好，写 `data-theme`，避免刷新闪白） |
| `js/home.js` | 两页共用交互：主题切换、滚动出现动画、主页视频弹窗、页脚版权年份 |
| `js/guestbook.js` | 留言板：表单校验、待审核标记、楼层回复；数据默认存浏览器本地，切到 Supabase 只需改顶部 `CONFIG` |
| `js/guard.js` | 两个页面共用的前端防护：右键 / 拖拽 / 长按 / 选中 / F12 / 查看源码 / 保存网页 / 视频控件加固 |
| `js/style.js` | 旧版主页交互，已由 `home.js` 取代，页面不再引用（留作备份） |
| `img/` | 站点图标（favicon 系列、apple-touch-icon）与页面图片素材；`seal.webp` 是压到 320px 的印章图，主页徽章与印鉴卡共用 |
| `Vidoe/` | 主页三个演示视频（mp4；目录名沿用历史拼写 `Vidoe`） |
| `robots.txt` | 控制爬虫抓取（君子协定，非强防） |
| `CNAME` | 自定义域名 `www.chongqianzhai.com` |
| `.gitignore` | 防止误提交密钥 / 敏感文件 |

> `.idea/`、`.openidea/` 是本机 IDE 配置，不属于站点发布内容。

## 页面与交互

- **深浅主题**：`js/theme-init.js` 在首帧前按本地存储（键名 `theme`，无记录时按系统偏好）
  设定主题；`home.js` 里的按钮切换主题并写回 localStorage，跨页面同步。
- **玻璃卡片**：主页的印鉴卡、常用技术卡、作品卡，以及简介页的图片卡、真言框、四格释义卡、
  名号释义卡、结语引用块，统一是「半透明白底 + `backdrop-filter` 背景模糊 + 顶部 1px 高光」，
  让底层渐变透上来；卡内内嵌的小元素（技术格、图标块、标签、玻璃图片框）是更薄一层的玻璃。
  深浅两套主题各有一份色值（`css/home.css` 的 `--card / --tile / --chip`，`css/about.css` 各组卡片）。
- **页脚年份**：两页页脚都是 `Copyright © <span id="year">2026</span> 崇虔斋 · chongqianzhai.com`，
  `js/home.js` 读取当前年份：当年就是 `2026`，之后自动变成 `2026-当前年`（如 2027 年显示 `2026-2027`），
  跨年不需要手改。
- **顶部导航**：`header` 保持 `position:sticky`，但背景、边框、阴影全为 `transparent` / `none`，
  `backdrop-filter` 设为 `none`，不做磨砂玻璃底，页面内容滚动时直接从文字下方穿过。深浅主题一致。

- **页面底色**：浅色主题是四角极光渐变——左上青、右上粉、左下暖橙、右下蓝紫，中间偏浅；
  `background-attachment: fixed` 加 `cover`，滚到哪一屏、包括页脚那一屏，都是完整的一整套四角色，
  不会越往下越平。色值在 `css/home.css` 的 `--bg`，`404.html` 的 `html[data-theme="light"]` 用同一套。
- **简介页字色**：真言与四格卡小标题是渐变文字——真言为「青 `#0d8f92` → 靛 `#4a4bde` → 洋红
  `#c02a8a`」横向渐变（两行各自起一段），卡标题为「青 `#17789f` → 靛 `#4a46e0`」；卡内正文
  `#5b6678`，正文段 `#171d29`，要点与结语 `#2e3546`。深色主题各有一份对应的浅色值。
- **黄历为原图**：第四节引用的是仓库里的 `img/shijian.jpg`，由玻璃图片框承托，不用 HTML 重绘。
- **简介页版式**：章节标题前置一根青紫渐变竖条，正文居中单列（`max-width:920px`），
  四格卡片在 940px 以下转两列、560px 以下转单列。
- **本页视频弹窗**：主页作品卡片上的「看效果」在当前页弹窗播放 `Vidoe/` 下的 mp4，
  不跳转独立页面；播放器带 `controlsList="nodownload noplaybackrate"` 与
  `disablePictureInPicture`，控件里没有下载入口。
- **滚动出现动画**：区块进入视口时淡入上移，只执行一次。
- **前端防护**：统一在 `js/guard.js`，见下文「前端防护」一节。

## 部署

```bash
git init
git add .
git commit -m "harden: CSP meta, robots.txt, .gitignore, 404"
git branch -M main
git remote add origin https://github.com/你的用户名/你的仓库.git
git push -u origin main
```

再到 **GitHub 仓库 → Settings → Pages**：
1. 发布源选 `main` 分支、`/ (root)`。
2. 自定义域名填 `www.chongqianzhai.com` 并打开 **Enforce HTTPS**。

## CSP 现状

脚本已全部抽为外部文件，`script-src 'self'` 即可，不再需要内联脚本哈希。

### 主页 / 简介页实际策略

`index.html`（含 `media-src 'self'`，放行自托管视频）：

```
default-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'none'; object-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'self'; script-src 'self'; font-src 'self'; connect-src 'self'; manifest-src 'self'
```

`about.html` 与主页完全一致（简介页正文已无行内样式，不再需要放行内联样式）：

```
default-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'none'; object-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'self'; script-src 'self'; font-src 'self'; connect-src 'self'; manifest-src 'self'
```

简介页原先因为正文里散着十几处 `style="margin-top: 60px"` 之类的行内排版样式，
不得不放行 `style-src 'unsafe-inline'`；重做版式时这些样式已全部挪进 `css/about.css`，
`'unsafe-inline'` 随之去掉，两页策略从此完全一致。

### 404 页特例

`404.html` 把样式和脚本写在页面内联，策略单独放行内联：

```
default-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'; script-src 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:
```

若以后把 404 的内联样式 / 脚本也抽成外部文件，即可去掉两处 `unsafe-inline`。

### Variant B（需引入第三方脚本时）

把 `index.html` 里的 CSP 替换为下面这条，并给每个第三方资源加 `integrity` + `crossorigin`：

```
default-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'none'; object-src 'none'; img-src 'self' data: https://cdn.jsdelivr.net; style-src 'self' https://cdn.jsdelivr.net; script-src 'self' https://cdn.jsdelivr.net; font-src 'self' https://fonts.gstatic.com; connect-src 'self'; manifest-src 'self'
```

第三方脚本示例（锁版本 + SRI）：

```html
<script src="https://cdn.jsdelivr.net/npm/htmx.org@1.9.12/dist/htmx.min.js"
        integrity="sha384-ujb1lZYygJmzgSwoxRggbCHcjc0rB2XoQrxeTUQyRjrOnlCoYta87iKBWq3EsdM2"
        crossorigin="anonymous"
        referrerpolicy="no-referrer"></script>
```

## 生成 SRI 哈希

```bash
curl -sL https://cdn.jsdelivr.net/npm/htmx.org@1.9.12/dist/htmx.min.js -o htmx.min.js
openssl dgst -sha384 -binary htmx.min.js | openssl base64 -A
# 输出前加 sha384- 前缀，拼进 integrity
```

## 前端防护（禁止另存图片 / 视频）

PC 与手机走的是同一套逻辑：事件拦截统一写在 `js/guard.js`，两个页面都在 `</body>`
前 `defer` 引入；配套样式在 `css/home.css` 末段
（`img` / `video` 的 `-webkit-user-drag`、`user-select`、`-webkit-touch-callout`，
以及隐藏视频控件里的下载按钮）。

| 目标 | 实现 |
|---|---|
| 右键菜单（含「图片另存为」「视频另存为」） | `contextmenu` 拦截 `preventDefault()` |
| 拖拽图片 / 视频到桌面或其他窗口 | `dragstart` 拦截 + CSS `-webkit-user-drag: none` |
| 手机长按保存（Android 长按菜单 / iOS 长按弹窗） | CSS `-webkit-touch-callout: none` + `touchstart` 时给 `img` / `video` 补 `draggable="false"` |
| 选中复制文字 / 图片 | CSS `user-select: none`（输入框放行）+ `selectstart` 拦截 |
| F12、Ctrl+Shift+I/J/C/K | `keydown` 捕获阶段拦截 |
| Ctrl+U 查看源码、Ctrl+S 保存网页 | `keydown` 拦截 |
| 视频控件里的「下载」「画中画」 | 弹窗 `video` 带 `controlsList="nodownload noplaybackrate"`、`disablePictureInPicture`；CSS 再隐藏 `::-webkit-media-controls-download-button`；`guard.js` 给页面里所有 `video` 补一遍 |
| 视频不再新开直链 | 卡片按钮走 `data-video`，在本页弹窗播放，不再 `target="_blank"` 指向 mp4 |

**必须说明：这些都不能真正阻止别人查看源码或下载图片、视频。**

- 页面源码、图片和视频本来就要下载到浏览器，`view-source:`、`curl`、抓包、
  禁用 JS、开发者工具菜单、换一个浏览器都能绕过；手机端关掉 JavaScript、
  或者直接复制图片地址，长按拦截也就失效了；
- GitHub Pages 是公开静态托管，`img/cqzlogo.png`（约 5.7 MB）、`img/cqsflogo.png`
  （约 5.8 MB）原图可以直接用 URL 拿到；`Vidoe/` 下的演示视频同理，命中一次 URL
  就能存下来，体积也偏大，如需减重可后续压缩转码；
- 弹窗播放挡的是「点一下就能存」的顺手操作，挡不住真正想拿素材的人；
- 拦截快捷键只是拦浏览器的默认行为，不是拦浏览器。

真想保护图片，只能让「拿到了也不划算」：加显水印、只发布缩小后的低分辨率版本、
或者压根不放原图。要真正挡住访问必须上服务端鉴权，GitHub Pages 做不到。

## 留言板

主页 `03 / 留言` 一节，表单在左（昵称必填、联系方式选填、内容必填），留言列表在右。
新建留言先落在「待审核」，通过后才公开展示；每条留言都能回复，回复按楼层缩进显示。

数据存在 **Supabase**（免费版，无需服务器），所以不同访客、不同设备看到的是同一份数据。

| 项 | 值 |
|---|---|
| 项目 | `chongqianzhai`（区域 ap-northeast-2） |
| 项目地址 | `https://jvbtfgzdcmyukdcccyrh.supabase.co` |
| 前端密钥 | publishable key，写在 `js/guestbook.js` 的 `CONFIG` 里（可公开，权限靠 RLS 卡） |
| 公开读取 | 视图 `messages_public`（不含 `contact`） |
| 数据表 | `public.messages` |

### 权限（RLS）

- 匿名访客：只能 `select` `status='approved'` 的行；只能 `insert`，且写入的 `status` 必须是 `pending`。
- 改状态、删除，匿名角色一律做不到——必须从 Supabase 控制台操作。

### 审核怎么做

Supabase 控制台 → 该项目的 **Table Editor → messages**，把对应行的 `status` 从
`pending` 改成 `approved`，刷新站点即可看到；想驳回就改成 `rejected`，或直接删行。

### 建表语句

在 SQL Editor 里执行过一次即可，全文在 `js/guestbook.js` 头部注释里也有一份：

```sql
create table if not exists public.messages (
  id bigint generated by default as identity primary key,
  parent_id bigint references public.messages(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 24),
  contact text,
  body text not null check (char_length(body) between 2 and 2000),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now()
);
alter table public.messages enable row level security;
create policy read_approved on public.messages for select to anon, authenticated using (status = 'approved');
create policy insert_pending on public.messages for insert to anon, authenticated with check (status = 'pending');
create or replace view public.messages_public with (security_invoker = true) as
select id, parent_id, name, body, status, created_at from public.messages where status = 'approved';
grant usage on schema public to anon, authenticated;
grant select on public.messages_public to anon, authenticated;
grant insert on public.messages to anon, authenticated;
```

### CSP

`index.html` 的 `connect-src` 已经放行 `https://jvbtfgzdcmyukdcccyrh.supabase.co`，
换项目时记得同步改这一处，否则请求会被页面策略挡掉。

### 其他

- 昵称记在 `localStorage['cqz_guestbook_name']`，回复时不用重填。
- 自己刚提交、还没过审的留言只在本地显示一条「待审核」，过审后自动换成服务端那条。
- 纯静态站没有服务端，"谁都能提交"只能靠审核挡；恶意刷屏可在 Supabase 侧加限流，
  或接 Cloudflare Turnstile。

## 验证

```bash
# 看 GitHub Pages 返回的响应头（只有平台默认头，无自定义安全头，属正常）
curl -sI https://www.chongqianzhai.com/

# 确认 HTML 里带 CSP meta
curl -s https://www.chongqianzhai.com/ | grep -i "Content-Security-Policy"

# 确认 HTTP 自动跳 HTTPS
curl -sI http://www.chongqianzhai.com/ | grep -iE "HTTP/|location"
```

浏览器负向测试：临时在 `index.html` 里加一行 `<script>alert(1)</script>`，
Console 应报 `Refused to execute inline script ... violates ... Content-Security-Policy`。

## 平台限制（裸 GitHub Pages 给不了的头）

以下项**无法**通过 `<meta>` 或 GitHub Pages 配置下发，只能用 HTTP 响应头，
因此裸 GitHub Pages 做不到。要在前面挂一层 Cloudflare（见下方「人工配置」）才能补齐：

- `Strict-Transport-Security`（HSTS）
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY` / CSP `frame-ancestors`（`frame-ancestors` 在 meta 中无效）
- `Permissions-Policy`
- CSP 违规上报 `report-uri` / `report-to`

> 因此 Observatory / securityheaders.com 对裸 GitHub Pages 站得分不高（C~D），
> 这是平台限制，不是配置错误。

## 人工配置（把评分拉到 A+，需在 CDN / 服务器 / 账号侧完成）

1. **Cloudflare 前置**：自定义域名走 Cloudflare DNS 代理，加一条修改响应头规则：
   ```text
   Strict-Transport-Security: max-age=31536000; includeSubDomains; preload
   X-Content-Type-Options: nosniff
   X-Frame-Options: DENY
   Referrer-Policy: no-referrer
   Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
   Content-Security-Policy: default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'self'; script-src 'self'; font-src 'self'; connect-src 'self'; manifest-src 'self'
   ```
   （响应头版 CSP 可以加 `frame-ancestors 'none'`，补上点击劫持防护）

2. **GitHub 账号开启 2FA**（纯静态站最被低估的防线）。
3. 仓库若公开：确认历史提交无密钥；必要时用 `git filter-repo` 清历史。
4. Pages 发布分支开启 **branch protection**（要求 review）。
5. 域名注册商开 **域名锁 + 续费保护**；DNS 侧开 **DNSSEC**。
6. 定期复查第三方依赖与 CDN 脚本版本是否有已知漏洞。

## 不适用项（因无后端 / 无数据库 / 表单不落服务端）

CSRF、CORS、SQL/NoSQL 注入、命令/模板注入、限流、文件上传、SSRF、开放重定向、
错误处理泄露——这些依赖服务端，纯静态站不适用；留言板的提交目前只写浏览器本地，
接上 Supabase 后需要重新评估：限流、防刷、内容审核与 `contact` 字段的读取边界。
