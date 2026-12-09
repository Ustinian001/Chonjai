# 安全加固说明（纯静态站 · GitHub Pages）

本目录是部署在 GitHub Pages 的静态展示站：没有自己的服务端，没有上传入口，
页面本身只发 HTML / CSS / JS。唯一的动态部分是留言板，数据落在 Supabase
（Postgres + Auth），所以身份、权限与数据边界全在数据库侧的 RLS、列级授权和触发器上，
页面侧靠 CSP meta 与脚本兜底。

> 仓库是公开的，站点也是公开托管的：源码、图片、视频都能被直接拿到。
> 安全目标不是"藏住前端"，而是"拿到了也做不了越权的事"。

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
| `js/harden.js` | 三页共用的脚本兜底：反点击劫持（被 iframe 嵌入时隐藏内容并跳顶层）、销毁 `window.opener`、外链补 `rel`、拦 `javascript:` 伪协议 |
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

`index.html`（放行自托管视频，并单独放行 Supabase 这一个域名）：

```
upgrade-insecure-requests; default-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'none'; object-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'self'; script-src 'self'; font-src 'self'; connect-src 'self' https://jvbtfgzdcmyukdcccyrh.supabase.co; manifest-src 'self'
```

`about.html` 结构相同，但简介页没有留言板，`connect-src` 保持 `'self'`，不多开一个域名：

```
upgrade-insecure-requests; default-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'none'; object-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'self'; script-src 'self'; font-src 'self'; connect-src 'self'; manifest-src 'self'
```

简介页原先因为正文里散着十几处 `style="margin-top: 60px"` 之类的行内排版样式，
不得不放行 `style-src 'unsafe-inline'`；重做版式时这些样式已全部挪进 `css/about.css`，
`'unsafe-inline'` 随之去掉，两页策略从此完全一致。

### 404 页特例

`404.html` 把样式和脚本写在页面内联，策略单独放行内联：

```
upgrade-insecure-requests; default-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'; script-src 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:
```

`404.html` 因为只放行了内联脚本，`js/harden.js` 引不进来，所以把反点击劫持那一小段
直接写在页内（被 iframe 套住就隐藏内容并跳顶层）。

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
| 前端密钥 | publishable key，写在 `js/guestbook.js` 与 `js/admin.js` 里，拆成几段用 `join('')` 拼出来，源码里不出现整串（这类 key 本就设计为公开，权限靠 RLS 卡） |
| 公开读取 | 视图 `messages_public`（不含 `contact`） |
| 数据表 | `public.messages` |

### 权限（RLS）

- 匿名访客：只能 `select` `status='approved'` 的行；只能 `insert`，且写入的 `status` 必须是 `pending`。
- 改状态、删除，匿名角色一律做不到——必须以后台管理员身份操作。

### 审核怎么做

Supabase 控制台 → 该项目的 **Table Editor → messages**，把对应行的 `status` 从
`pending` 改成 `approved`，刷新站点即可看到；想驳回就改成 `rejected`，或直接删行。

### 建表语句

在 SQL Editor 里执行过一次即可。这是唯一的一份，前端脚本里不再重复，免得两处写法走样：

```sql
create table if not exists public.messages (
  id bigint generated by default as identity primary key,
  parent_id bigint references public.messages(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 24),
  contact text check (contact is null or char_length(contact) <= 120),
  body text not null check (char_length(body) between 2 and 2000),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now()
);
create index if not exists messages_created_at_idx on public.messages (created_at);
alter table public.messages enable row level security;

-- 策略只绑 anon。绑 authenticated 等于给任何自助注册的账号开后门，实测能读走全部 contact
create policy read_approved on public.messages for select to anon using (status = 'approved');
create policy insert_pending on public.messages for insert to anon with check (status = 'pending');

-- 列级授权：不给整表 SELECT，contact 这一列匿名永远读不到
grant usage on schema public to anon;
grant select (id, parent_id, name, body, status, created_at) on public.messages to anon;
grant insert (parent_id, name, contact, body, status) on public.messages to anon;

create or replace view public.messages_public with (security_invoker = true) as
select id, parent_id, name, body, status, created_at from public.messages where status = 'approved';
grant select on public.messages_public to anon;

-- 收口三处"默认开着"的口子。它们不修，下次建表就会重演这次 contact 被读走的问题
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;

-- 序列只给 USAGE（取下一个号），不给 UPDATE（setval 能把编号改乱、也能刷出空洞）
revoke all on sequence public.messages_id_seq from anon, authenticated;
grant usage on sequence public.messages_id_seq to anon, authenticated;

-- 触发器函数不需要被谁直接调用，把 PUBLIC 的默认执行权收回
revoke execute on function public.prevent_uninvited_signup() from public;
revoke execute on function public.guestbook_rate_limit() from public;

-- 保留昵称：匿名访客不能顶着「斋主」的名义发帖冒充站主。
-- 先去掉空白、标点、符号再比对，「斋 主」「ADMIN!」「斋主。」这类变形一样挡住。
-- 已登录的管理员（auth.uid() 非空）不受限，后台回复照常。
create or replace function public.guard_reserved_name()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v text;
begin
  if auth.uid() is not null then return new; end if;
  v := lower(coalesce(new.name, ''));
  v := regexp_replace(v, '[[:space:][:punct:]]', '', 'g');
  v := translate(v, '。，、！？：；“”‘’《》【】（）　·…—', '');
  if v in ('斋主','齋主','崇虔斋','崇虔齋','管理员','管理員','站长','站長','博主',
           'admin','administrator','root','moderator') then
    raise exception '这个昵称是斋主专用的，请换一个' using errcode = 'check_violation';
  end if;
  return new;
end; $$;

create trigger guard_reserved_name before insert on public.messages
for each row execute function public.guard_reserved_name();

revoke execute on function public.guard_reserved_name() from public;
```

上面第一段 `alter default privileges` 只改「postgres 这个角色以后新建的对象」的默认权限，
已经存在的表不受影响；Supabase 内部超级用户 `supabase_admin` 的默认权限 `postgres` 改不动
（不是超级用户、也不是它的成员），所以**在控制台建新表时仍要手动跑一遍列级授权**，
别指望默认值。

数据库侧另外还挂了几样东西：

- `auth.users` 上的 BEFORE INSERT 触发器 `prevent_uninvited_signup`：只放行管理员邮箱，
  陌生邮箱直接报「本博客不开放注册」；控制台的 *Allow new users to sign up* 也关着，
  signup 接口返回 `422 signup_disabled`。
- `messages` 上的 BEFORE INSERT 触发器 `guestbook_rate_limit`：同昵称同内容 5 分钟内去重、
  同昵称 5 条/分钟、全站 30 条/分钟，管理员放行。
- `messages` 上的 BEFORE INSERT 触发器 `guard_reserved_name`：匿名不能用「斋主 / 崇虔斋 /
  管理员 / admin」等保留昵称发帖；去掉空白与标点后比对，「斋 主」「ADMIN!」这类变形同样拦下。
  后台登录状态（`auth.uid()` 非空）不受限。前端 `js/guestbook.js` 也有同一套判断，
  只是让提示早一步出来，真正的门在数据库。
- 函数 `public.i_am_admin()`（`security definer`）：只比 `auth.uid()`，
  后台用它判定管理员，代码里因此不需要写任何邮箱。

### CSP

`index.html` 的 `connect-src` 已经放行 `https://jvbtfgzdcmyukdcccyrh.supabase.co`，
换项目时记得同步改这一处，否则请求会被页面策略挡掉。

### 其他

- 昵称记在 `localStorage['cqz_guestbook_name']`，回复时不用重填。
- 自己刚提交、还没过审的留言只在本地显示一条「待审核」，过审后自动换成服务端那条。
- 纯静态站没有服务端，"谁都能提交"只能靠审核挡；恶意刷屏可在 Supabase 侧加限流，
  或接 Cloudflare Turnstile。

## 后台（backend.html）

地址：`/backend.html`（没有从首页挂入口，也不让搜索引擎收录 `noindex`）。

- 登录：Supabase Auth。库已关闭自助注册，账号只有一个，密码在仓库外的凭据文件里，
  源码与文档里都不写邮箱。是不是管理员由数据库函数 `public.i_am_admin()` 判定，
  前端不保存、也不比对任何邮箱。
- 登录后才能：读**全部**留言（含「联系方式」）、改 status、删除、直接回复。
- 没登录的人：只能读 `approved`，只能写 `pending`，改和删一律 42501（已实测）。
- 「回复」按的是主楼 `parent_id`，写进去就是 `approved`，刷新前台立刻能看见。

数据库侧新增的四条策略（都限定 `auth.uid()` 等于管理员 uid，不是笼统的 `authenticated`）：

```sql
create policy admin_read_all on public.messages for select to authenticated
  using (auth.uid() = '<管理员 uid>'::uuid);
create policy admin_insert on public.messages for insert to authenticated
  with check (auth.uid() = '<管理员 uid>'::uuid);
create policy admin_update on public.messages for update to authenticated
  using (auth.uid() = '<管理员 uid>'::uuid) with check (auth.uid() = '<管理员 uid>'::uuid);
create policy admin_delete on public.messages for delete to authenticated
  using (auth.uid() = '<管理员 uid>'::uuid);
```

另外把匿名角色多余的 `update / delete / truncate` 授权收掉了，双保险。

会话存在 `localStorage['cqz_admin_session']`，访问令牌 15 分钟有效，页面在过期前用 refresh token
自动续期，刷新页面会先向 `i_am_admin` 复核一次身份；退出即调 logout 吊销刷新令牌并清本地。

两条补充的会话规则：

- **闲置 30 分钟自动退出**。计时只由真人的鼠标、键盘、触摸、滚轮重置，60 秒一次的自动刷新不算操作；
  人离开座位、机器又没锁屏时，下一个人打开这一页不会直接接手后台。
- **同一时刻只发一次刷新**。Supabase 的刷新令牌是一次性的，两个请求拿同一个去换会互相作废，
  表现就是莫名其妙掉登录；`refreshToken()` 里用一个共享 `Promise` 挡住并发。
- 改密码要求 8–72 位（再长 bcrypt 会静默截断），且不能只有空格。

## 传输与凭据

- **全站 HTTPS**：GitHub Pages 侧已开 *Enforce HTTPS*，`http://` 访问会被 301 到 `https://`。
  四个页面（`index` / `about` / `backend` / `404`）的 CSP 都加了 `upgrade-insecure-requests`，
  页面里任何 http 子资源都会被浏览器自动升级，不会以明文发出。
- **代码里没有明文 http 地址**：全仓库检索过 `http://`、`ws://`，站点资源里零命中
  （只有 README 里一条用来测试跳转的 `curl` 命令）。
- **只有一个外部接口**：`https://<项目>.supabase.co`，写在 CSP 的 `connect-src` 白名单里，
  其它域名一律发不出去；`referrer` 全站 `no-referrer`，跳外链不带来源页。
- **publishable key 是公开密钥**：它必须随页面下发，浏览器才能请求 Supabase，所以它不是秘密。
  拆成数组拼接只是让它在源码里不整串出现、不被人一眼拷走；真正的门是 RLS 策略与列级授权。
- **密码与令牌**：登录请求只走 TLS，令牌 15 分钟一换、退出即吊销。但浏览器端必须拿到你输入的
  明文密码才能提交，所以**同一台电脑上打开开发者工具、在登录那一刻看网络面板，能看到密码**——
  这是网页登录的固有性质，前端代码消不掉。要挡这一层，只能靠不把设备交给别人、开启系统锁屏、
  别在浏览器里保存密码。
- **HSTS 需要 HTTP 响应头**，`<meta>` 设不了，GitHub Pages 也不支持自定义头；
  要补上只能在前面挂 Cloudflare（见下文「人工配置」）。

## 攻击面逐项核对

| 攻击类型 | 在这儿成不成立 | 依据与措施 |
|---|---|---|
| 跨站脚本 XSS | **成立**，且是唯一真实的内容注入面 | 所有输出、属性、时间都过 `esc()`；`clean()` 在写入前去掉控制字符与 `U+202A–202E` 双向覆写符；`status` 只认三值白名单，不拿原始字段拼 class；CSP `script-src 'self'`，页面里的内联脚本一律不执行，就算留言里塞了 `<script>` 也跑不起来 |
| 跨站请求伪造 CSRF | 不成立 | 身份走 `Authorization: Bearer`，不是 cookie，浏览器不会"自动带上"；所有 `fetch` 都写死 `credentials: 'omit'`（共 8 处），跨站页面拿不到凭证；CSP `form-action 'none'` 也堵死了表单外发 |
| SQL 注入 | 不成立 | 前端不拼 SQL，全部走 PostgREST 的接口；拼进查询串的 `id` 先过 `isId()` 白名单（只允许字母数字横线下划线），状态先过三值白名单；数据库函数固定 `search_path`，不留劫持空间 |
| SSRF 服务端请求伪造 | 不成立 | 站点没有服务端，浏览器不能替攻击者发起内网请求。等价防护是 CSP `connect-src` 白名单，只允许一个自有域名 |
| 命令注入 | 不成立 | 全站是浏览器脚本，没有任何 `exec` / `system` / 子进程调用 |
| 目录穿越 | 不成立 | 静态托管，没有"按参数读文件"的代码，`../` 由 GitHub Pages 自行规范化 |
| 文件上传 | 不成立 | 没有上传入口；留言只有三个文本字段，长度与字符在数据库和前端双重限制 |
| 点击劫持 | **成立** | CSP 的 `frame-ancestors` 在 `<meta>` 里无效，所以用 `js/harden.js` 自查：被嵌入就先把内容隐藏、再跳到顶层窗口，已实测生效；`404.html` 因 CSP 放行了内联脚本，页内单独写了一份同样逻辑 |
| 身份冒充（顶着「斋主」发帖） | **成立** | 已修：`messages` 上的 `guard_reserved_name` 触发器拦下保留昵称，「斋 主」「ADMIN!」这类变形也拦；管理员（`auth.uid()` 非空）不受影响。前端同步提示，服务端是硬拦 |
| 越权读取联系方式 | **成立**，已封 | `contact` 列对 `anon` 无 `select` 授权；实测 `select=contact`、按 `contact` 过滤、按 `contact` 排序全部 42501；视图不含该列；GraphQL 端点未启用（`pg_graphql` 未装），没有第二条读表通道 |
| 越权改删他人留言 | **成立**，已封 | `anon` 无表级 `update / delete`，实测 PATCH、DELETE、`merge-duplicates` upsert 全部 42501；`insert` 只能落 `pending`，直接塞 `approved` 被 RLS 拒 |

前面几项"不成立"不是靠代码挡住的，是根本没有那个面。往静态站里塞 CSRF token、SQL 转义、上传白名单这类代码，只会得到一堆看起来在防守、实际碰不到任何请求的空壳。

真要是以后加了后端（有数据库直连、有上传、有 shell），那时候才需要补：参数化查询与最小权限数据库账号、上传的扩展名 + 文件头 + 大小三重校验并改名存盘、绝不拼接 shell 字符串、抓取外部 URL 走域名白名单，以及响应头版的 CSP（HSTS、`nosniff`、`frame-ancestors`）。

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

## 不适用项（站点没有自己的服务端）

CSRF、CORS、SQL/NoSQL 注入、命令/模板注入、文件上传、SSRF、开放重定向、错误处理泄露——
这些依赖自己的服务端，静态站本身没有那个面。留言板接上 Supabase 之后，能碰到的面已经补在
数据库侧：限流与去重（`guestbook_rate_limit`）、保留昵称（`guard_reserved_name`）、
`contact` 读取边界（列级授权）、越权改删（RLS 只放管理员）、自助注册（关站 + 触发器拦）。

需要留意的一条：Supabase 平台的默认权限把 `public` schema 下**以后新建的表**自动授权给
`anon` / `authenticated`，而 `postgres` 角色改不动它（不是超级用户）。所以**新建任何表都必须
手跑一遍** `alter table ... enable row level security;` 加 `revoke all ... from anon, authenticated;`，
再按需列级 `grant`——漏这一步，新表就是全开的。
