/* 崇虔斋 · 留言板
 *
 * 数据层：
 *   provider = 'local'    只存在访问者自己的浏览器里（localStorage），用于验收界面与交互。
 *   provider = 'supabase' 接 Supabase 免费库，全站共享、可审核、可楼层回复。
 *     接上时还需在 index.html 的 CSP 里放行：connect-src https://<项目>.supabase.co
 *
 * 表结构与授权不写在这个文件里：完整、可照抄的建表 / 授权 / 策略 / 触发器语句
 * 见仓库根目录 README.md 的「数据库」一节。
 * 这里只说三条不能动的约定：
 *   1. 前台只读 messages_public 视图（六列，不含 contact），从不直接读 messages 表；
 *   2. 匿名只能写 status = 'pending'，写入的其他列必须有列级授权；
 *   3. contact 只给管理员看，任何匿名可读的路径都不许带出这一列。
 */
(function () {
  'use strict';

  var CONFIG = {
    provider: 'supabase',       // 'local' | 'supabase'
    supabaseUrl: 'https://jvbtfgzdcmyukdcccyrh.supabase.co',
    /* 浏览器要带这个公开密钥才能访问 Supabase；拆成几段只为不让它整串躺在源码里 */
    supabaseKey: ['sb_publi', 'shable_8e8VHG', 'I8_se-KTri9uR', '73g_yy_yK827'].join(''),
    view: 'messages_public'
  };

  var STORE_KEY = 'cqz_guestbook_v1';
  var NAME_KEY = 'cqz_guestbook_name';

  /* 旧版把「待审核」副本存进本地，管理员删掉的那条会一直挂着；升级时清一次 */
  try { localStorage.removeItem('cqz_guestbook_mine'); } catch (e) {}

  var form = document.getElementById('gbForm');
  var list = document.getElementById('gbList');
  var tip = document.getElementById('gbTip');
  if (!form || !list) return;

  var nameEl = document.getElementById('gbName');
  var contactEl = document.getElementById('gbContact');
  var textEl = document.getElementById('gbText');

  var live = CONFIG.provider === 'supabase' && CONFIG.supabaseUrl && CONFIG.supabaseKey;

  /* 提交锁：手快点两下会发两条，第二条被服务端的去重规则退回，
     界面上就变成「提交失败」，其实第一条已经成功——容易误判 */
  var submitting = false;
  var submitBtn = form.querySelector('.gb-submit');

  /* ---------- 小工具 ---------- */

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* 输入清洗：控制字符、零宽字符、双向覆写符一律去掉，连续空行压成一段。
     这些字符肉眼看不见，常被拿来伪装内容或撑坏排版；按码点截断，别把 emoji 劈成半个。 */
  function clean(v, max) {
    var s = String(v == null ? '' : v)
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
      .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/g, '')
      .replace(/\r\n?/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    if (!max) return s;
    var a = Array.from(s);
    return a.length > max ? a.slice(0, max).join('') : s;
  }

  /* id 只认字母数字和横线：在拼进查询串、拼进 CSS 选择器之前先过这一关，别的一律当无效。
     本地模式下的 id 是 base36 串，云端是纯数字，两种都放行。 */
  function isId(v) { return /^[A-Za-z0-9_-]{1,40}$/.test(String(v == null ? '' : v)); }

  /* 斋主专用昵称：别让人拿「斋主」冒充站主说话。
     先只留字母、数字、汉字、下划线再比对，「斋 主」「ADMIN!」这类变形一样跑不掉。
     服务端还有同名触发器兜底，这里只是让提示来得早一点。 */
  var RESERVED = ['斋主', '齋主', '崇虔斋', '崇虔齋', '管理员', '管理員', '站长', '站長', '博主',
    'admin', 'administrator', 'root', 'moderator'];
  function isReserved(v) {
    var s = String(v == null ? '' : v).toLowerCase().replace(/[^a-z0-9_\u4e00-\u9fa5]/g, '');
    return RESERVED.indexOf(s) >= 0;
  }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function pad(n) { return n < 10 ? '0' + n : '' + n; }

  function fmtTime(v) {
    var d = new Date(v);
    if (isNaN(d.getTime())) return '';
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
      ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function setTip(msg, kind) {
    tip.textContent = msg || '';
    tip.className = 'gb-tip' + (kind ? ' ' + kind : '');
  }

  function rememberedName() {
    try { return localStorage.getItem(NAME_KEY) || ''; } catch (e) { return ''; }
  }

  function rememberName(v) {
    try { if (v) localStorage.setItem(NAME_KEY, v); } catch (e) {}
  }

  /* 自己刚提交、还没过审的留言：只放内存，不写 localStorage。
     云端只返回已审核的，所以本地留一份，让提交者当下能看到「待审核」那条；
     过审后服务端会出现同名同内容，副本自动消失。
     之所以不再持久化：审核是单向的，管理员若直接删掉，服务端永远不会出现这条，
     存本地的副本就永远清不掉——访客会一直以为自己那条还在。放内存里，
     刷新一次就跟服务端对齐，删了就是删了。 */
  var mineList = [];

  function mineRead() {
    return mineList.slice();
  }

  function mineWrite(arr) {
    mineList = arr.slice(-50);
  }

  function mineAdd(item) {
    var arr = mineRead();
    arr.push(item);
    mineWrite(arr);
  }

  function mineRemove(item) {
    mineWrite(mineRead().filter(function (m) { return m.id !== item.id; }));
  }

  function minePending(serverItems) {
    return mineRead().filter(function (m) {
      return !serverItems.some(function (s) {
        return s.name === m.name && s.body === m.body;
      });
    });
  }

  /* ---------- 数据层 ---------- */

  var Store = {
    read: function () {
      try {
        var arr = JSON.parse(localStorage.getItem(STORE_KEY) || '[]');
        return Array.isArray(arr) ? arr : [];
      } catch (e) { return []; }
    },
    write: function (arr) {
      try { localStorage.setItem(STORE_KEY, JSON.stringify(arr.slice(-300))); } catch (e) {}
    },
    load: function () {
      if (live) {
        /* 接口单次最多回 1000 行。原来按时间正序取、又不写 limit，
           留言一多就永远只能拿到「最旧的那 1000 条」，新留言反而不显示。
           改成倒序取最近 200 条，再翻回正序交给界面。 */
        return fetch(CONFIG.supabaseUrl + '/rest/v1/' + CONFIG.view +
          '?select=*&order=created_at.desc&limit=200', {
          headers: { apikey: CONFIG.supabaseKey, Authorization: 'Bearer ' + CONFIG.supabaseKey },
          credentials: 'omit'
        }).then(function (r) {
          if (!r.ok) throw new Error('load ' + r.status);
          return r.json();
        }).then(function (rows) {
          return Array.isArray(rows) ? rows.slice().reverse() : [];
        });
      }
      return Promise.resolve(Store.read());
    },
    add: function (item) {
      if (live) {
        return fetch(CONFIG.supabaseUrl + '/rest/v1/messages', {
          method: 'POST',
          headers: {
            apikey: CONFIG.supabaseKey,
            Authorization: 'Bearer ' + CONFIG.supabaseKey,
            'Content-Type': 'application/json',
            Prefer: 'return=minimal'
          },
          body: JSON.stringify({
            parent_id: item.parent_id || null,
            name: item.name,
            contact: item.contact || null,
            body: item.body,
            status: 'pending'
          }),
          credentials: 'omit'
        }).then(function (r) {
          if (!r.ok) throw new Error('add ' + r.status);
          return true;
        });
      }
      var arr = Store.read();
      arr.push(item);
      Store.write(arr);
      return Promise.resolve(true);
    }
  };

  /* ---------- 渲染 ---------- */

  function pendingChip(m) {
    return (m.status && m.status !== 'approved') ? '<span class="gb-pending">待审核</span>' : '';
  }

  function replyHtml(r) {
    return '<div class="gb-item gb-subitem">' +
      '<div class="gb-ava">' + esc((r.name || '?').trim().slice(0, 1)) + '</div>' +
      '<div class="gb-main">' +
        '<div class="gb-meta"><b>' + esc(r.name) + '</b><time>' + esc(fmtTime(r.created_at)) + '</time>' + pendingChip(r) + '</div>' +
        '<p class="gb-text">' + esc(r.body) + '</p>' +
      '</div>' +
    '</div>';
  }

  function nodeHtml(m, replies) {
    var sub = replies.length
      ? '<div class="gb-replies">' + replies.map(replyHtml).join('') + '</div>'
      : '';

    return '<div class="gb-item" data-id="' + esc(m.id) + '">' +
      '<div class="gb-ava">' + esc((m.name || '?').trim().slice(0, 1)) + '</div>' +
      '<div class="gb-main">' +
        '<div class="gb-meta"><b>' + esc(m.name) + '</b><time>' + esc(fmtTime(m.created_at)) + '</time>' + pendingChip(m) + '</div>' +
        '<p class="gb-text">' + esc(m.body) + '</p>' +
        '<div class="gb-actions"><button type="button" data-reply="' + esc(m.id) + '">回复</button></div>' +
        '<div class="gb-reply-form" data-form="' + esc(m.id) + '">' +
          '<input class="gb-input gb-reply-name" type="text" maxlength="20" placeholder="你的昵称" value="' + esc(rememberedName()) + '">' +
          '<textarea maxlength="300" placeholder="回复 ' + esc(m.name) + '……"></textarea>' +
          '<div class="gb-reply-bar">' +
            '<button type="button" class="cancel" data-cancel="' + esc(m.id) + '">取消</button>' +
            '<button type="button" class="send" data-send="' + esc(m.id) + '">回复</button>' +
          '</div>' +
        '</div>' +
        sub +
      '</div>' +
    '</div>';
  }

  function render(items) {
    Array.prototype.forEach.call(list.querySelectorAll('.gb-item, .gb-empty'), function (n) {
      n.parentNode.removeChild(n);
    });

    var tops = items.filter(function (m) { return !m.parent_id; });
    if (!tops.length) {
      var empty = document.createElement('div');
      empty.className = 'gb-empty';
      empty.id = 'gbEmpty';
      empty.innerHTML = '<div class="ring" aria-hidden="true"></div><h4>还没有留言</h4><p>来做第一个留言的人吧</p>';
      list.appendChild(empty);
      return;
    }

    var holder = document.createElement('div');
    holder.innerHTML = tops.map(function (m) {
      var replies = items.filter(function (r) { return String(r.parent_id) === String(m.id); });
      return nodeHtml(m, replies);
    }).join('');
    while (holder.firstChild) list.appendChild(holder.firstChild);
  }

  var lastServer = [];

  /* 自己刚发的先画上去，不等云端往返 */
  function echoMine() {
    if (live) render(lastServer.concat(minePending(lastServer)));
  }

  function refresh() {
    return Store.load().then(function (items) {
      lastServer = items;
      render(live ? items.concat(minePending(items)) : items);
    }).catch(function () {
      /* 一次网络抖动不该让已经画出来的留言凭空消失，先留着上次的结果 */
      if (lastServer.length) {
        render(live ? lastServer.concat(minePending(lastServer)) : lastServer);
        setTip('刷新失败，下面是上次加载到的内容。', 'err');
        return;
      }
      render(live ? minePending([]) : []);
      setTip('留言加载失败，请稍后再试。', 'err');
    });
  }

  /* ---------- 提交留言 ---------- */

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (submitting) return;

    var name = clean(nameEl.value, 20);
    var body = clean(textEl.value, 500);

    if (!name) { setTip('先写个昵称吧。', 'err'); nameEl.focus(); return; }
    if (isReserved(name)) { setTip('「斋主」是站主专用的昵称，换一个吧。', 'err'); nameEl.focus(); return; }
    if (body.length < 2) { setTip('留言内容太短了。', 'err'); textEl.focus(); return; }

    var item = {
      id: uid(),
      parent_id: null,
      name: name,
      contact: clean(contactEl.value, 60),
      body: body,
      status: 'pending',
      created_at: new Date().toISOString()
    };

    mineAdd(item);
    echoMine();
    rememberName(item.name);
    submitting = true;
    if (submitBtn) submitBtn.disabled = true;

    Store.add(item).then(function () {
      /* 发出去才清输入框；失败的话内容留在原处，改一下就能重发 */
      form.reset();
      setTip('已收到，审核通过后就会出现在右边。', 'ok');
      refresh();
    }).catch(function () {
      mineRemove(item);
      echoMine();
      setTip('提交失败，请稍后再试。内容还在，可以直接再点一次。', 'err');
    }).then(function () {
      submitting = false;
      if (submitBtn) submitBtn.disabled = false;
    });
  });

  /* ---------- 楼层回复 ---------- */

  list.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || t.tagName !== 'BUTTON') return;

    var id = t.getAttribute('data-reply') || t.getAttribute('data-cancel') || t.getAttribute('data-send');
    if (!id) return;
    /* id 会被拼进 CSS 选择器，先确认是纯数字，别让奇怪的值把选择器带歪 */
    if (!isId(id)) return;

    var box = list.querySelector('[data-form="' + id + '"]');
    if (!box) return;

    if (t.hasAttribute('data-reply')) {
      var willOpen = !box.classList.contains('on');
      Array.prototype.forEach.call(list.querySelectorAll('.gb-reply-form.on'), function (o) {
        o.classList.remove('on');
      });
      if (willOpen) {
        box.classList.add('on');
        var ta = box.querySelector('textarea');
        if (ta) ta.focus();
      }
      return;
    }

    if (t.hasAttribute('data-cancel')) {
      box.classList.remove('on');
      box.querySelector('textarea').value = '';
      return;
    }

    var nameBox = box.querySelector('.gb-reply-name');
    var name = clean((nameBox && nameBox.value) || rememberedName() || '', 20);
    var body = clean(box.querySelector('textarea').value, 300);

    if (!name) { setTip('回复前先留个昵称。', 'err'); if (nameBox) nameBox.focus(); return; }
    if (isReserved(name)) { setTip('「斋主」是站主专用的昵称，换一个吧。', 'err'); if (nameBox) nameBox.focus(); return; }
    if (!body) { box.querySelector('textarea').focus(); return; }

    var payload = {
      id: uid(),
      parent_id: id,
      name: name,
      contact: '',
      body: body,
      status: 'pending',
      created_at: new Date().toISOString()
    };

    mineAdd(payload);
    echoMine();
    rememberName(payload.name);
    box.querySelector('textarea').value = '';
    box.classList.remove('on');

    Store.add(payload).then(function () {
      setTip('回复已发出，审核通过后显示。', 'ok');
      refresh();
    }).catch(function () {
      mineRemove(payload);
      echoMine();
      setTip('回复失败，请稍后再试。', 'err');
    });
  });

  if (nameEl && rememberedName()) nameEl.value = rememberedName();

  refresh();
})();