/* 崇虔斋 · 留言后台
 *
 * 不依赖任何服务器：登录走 Supabase Auth（邮箱 + 密码），
 * 登录后拿到的 JWT 让当前用户命中数据库里的管理员策略，
 * 于是可以直接读全部留言（含联系方式）、改状态、删除、回复。
 * 未登录的人（anon）只有「读已通过 + 写待审核」两件事，做不了别的。
 *
 * 管理员身份由数据库里的 public.i_am_admin() 判定（比对登录令牌里的用户 id），
 * 前端代码里不留任何邮箱地址。
 */
(function () {
  'use strict';

  /* 后台不许被别人用 iframe 套走（meta 里的 CSP 设不了 frame-ancestors，只能在这里挡） */
  try {
    if (window.top !== window.self) { window.top.location.href = window.self.location.href; }
  } catch (e) {
    document.documentElement.style.display = 'none';
    return;
  }

  var CFG = {
    url: 'https://jvbtfgzdcmyukdcccyrh.supabase.co',
    /* 浏览器要带这个公开密钥才能访问 Supabase；拆成几段只为不让它整串躺在源码里 */
    key: ['sb_publi', 'shable_8e8VHG', 'I8_se-KTri9uR', '73g_yy_yK827'].join(''),
    store: 'cqz_admin_session'
  };

  var $ = function (id) { return document.getElementById(id); };

  var loginBox = $('admLogin');
  var panel = $('admPanel');
  var form = $('admForm');
  var emailEl = $('admEmail');
  var passEl = $('admPass');
  var goBtn = $('admGo');
  var tip = $('admTip');
  var flashEl = $('admFlash');
  var listEl = $('admList');
  var emptyEl = $('admEmpty');
  var whoEl = $('admWho');
  var outBtn = $('admOut');
  var cntPending = $('cntPending');
  var cntApproved = $('cntApproved');
  var cntRejected = $('cntRejected');
  var siteTotal = $('siteTotal');
  var siteTime = $('siteTime');
  var accEmail = $('accEmail');

  var S = null;            /* { access_token, refresh_token, expires_at, email } */
  var items = [];
  var filter = 'pending';
  var busy = false;

  /* ---------- 小工具 ---------- */

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* 输入清洗：控制字符、零宽字符、双向覆写符一律去掉，连续空行压成一段，按码点截断 */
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

  /* id 只认字母数字和横线：拼进查询串与选择器之前先过这一关 */
  function isId(v) { return /^[A-Za-z0-9_-]{1,40}$/.test(String(v == null ? '' : v)); }

  /* 状态只认三个值：别让任意字符串混进 class 名 */
  var STATUS = { pending: '待审核', approved: '已通过', rejected: '已驳回' };
  function status(v) { return STATUS[v] ? v : 'pending'; }

  function pad(n) { return n < 10 ? '0' + n : '' + n; }

  function fmtTime(v) {
    var d = new Date(v);
    if (isNaN(d.getTime())) return '';
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
      ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function save(s) {
    S = s;
    try {
      if (s) localStorage.setItem(CFG.store, JSON.stringify(s));
      else localStorage.removeItem(CFG.store);
    } catch (e) {}
  }

  function restore() {
    try {
      var raw = localStorage.getItem(CFG.store);
      S = raw ? JSON.parse(raw) : null;
    } catch (e) { S = null; }
  }

  function setTip(msg, kind) {
    tip.textContent = msg || '';
    tip.className = 'adm-tip' + (kind ? ' ' + kind : '');
  }

  function flash(msg, kind) {
    flashEl.textContent = msg || '';
    flashEl.className = 'adm-tip' + (kind ? ' ' + kind : '');
    if (msg) setTimeout(function () { flashEl.textContent = ''; }, 4000);
  }

  /* ---------- 网络 ---------- */

  function authFetch(path, opt) {
    opt = opt || {};
    var headers = {
      apikey: CFG.key,
      Authorization: 'Bearer ' + (S ? S.access_token : CFG.key),
      'Content-Type': 'application/json'
    };
    if (opt.headers) for (var k in opt.headers) headers[k] = opt.headers[k];
    /* credentials 明写 omit：接口只认 Authorization 头，任何情况下都不带 cookie，
       跨站构造的请求拿不到身份，CSRF 在这一层不成立 */
    var init = { method: opt.method || 'GET', headers: headers, credentials: 'omit' };
    if (opt.body !== undefined) init.body = JSON.stringify(opt.body);
    return fetch(CFG.url + path, init);
  }

  /* 同一时刻只发一次刷新：Supabase 的刷新令牌是一次性的，
     两个请求拿同一个去换会互相作废，表现就是莫名其妙掉登录 */
  var refreshing = null;

  function refreshToken() {
    /* 同一浏览器里另一个标签页可能刚换过令牌。刷新令牌是一次性的，
       拿内存里那份旧的去换必然被拒，表现就是「莫名其妙掉登录」。
       所以每次都先把本地存的最新会话读回来。 */
    try {
      var latest = JSON.parse(localStorage.getItem(CFG.store) || 'null');
      if (latest && latest.refresh_token && S && latest.refresh_token !== S.refresh_token) {
        S = latest;
      }
    } catch (e) {}

    if (!S || !S.refresh_token) return Promise.reject(new Error('401 会话已失效'));
    if (refreshing) return refreshing;

    refreshing = fetch(CFG.url + '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      headers: { apikey: CFG.key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: S.refresh_token }),
      credentials: 'omit'
    }).then(function (r) {
      if (!r.ok) {
        /* refresh 也被拒了，说明会话真废了：清掉本地，让上层回到登录页 */
        save(null);
        throw new Error('401 会话已失效');
      }
      return r.json();
    }).then(function (j) {
      save({
        access_token: j.access_token,
        refresh_token: j.refresh_token,
        expires_at: Date.now() + (j.expires_in || 900) * 1000,
        email: (S && S.email) || ''
      });
      return S;
    });

    /* 不管成败都把闸门放开，失败的那次异常照常往上抛 */
    refreshing.then(function () { refreshing = null; }, function () { refreshing = null; });
    return refreshing;
  }

  /* 过期的先刷新一次，避免页面开着放着就失效 */
  function ensureFresh() {
    if (!S) return Promise.reject(new Error('no session'));
    if (S.expires_at && S.expires_at - Date.now() > 60000) return Promise.resolve(S);
    return refreshToken();
  }

  function call(path, opt) {
    return ensureFresh().then(function () {
      return authFetch(path, opt);
    }).then(function (r) {
      if (r.status === 401) {
        return refreshToken().then(function () { return authFetch(path, opt); });
      }
      return r;
    }).then(function (r) {
      if (!r.ok) {
        return r.text().then(function (t) { throw new Error(r.status + ' ' + t.slice(0, 160)); });
      }
      /* PostgREST 用 return=minimal 时成功返回 201/204 且没有正文，别硬用 json() 解析 */
      return r.text().then(function (t) {
        if (!t) return null;
        try { return JSON.parse(t); } catch (e) { return null; }
      });
    });
  }

  /* ---------- 界面 ---------- */

  function showLogin(msg, kind) {
    if (idleTimer) { clearTimeout(idleTimer); idleTimer = null; }
    loginBox.hidden = false;
    panel.hidden = true;
    outBtn.hidden = true;
    whoEl.textContent = '';
    if (msg !== undefined) setTip(msg, kind);
  }

  function showPanel() {
    loginBox.hidden = true;
    panel.hidden = false;
    outBtn.hidden = false;
    whoEl.textContent = 'admin';
    if (accEmail) accEmail.textContent = (S && S.email) || '—';
  }

  function badge(st) {
    var s = status(st);
    return '<span class="adm-badge ' + esc(s) + '">' + esc(STATUS[s]) + '</span>';
  }

  function itemHtml(m, isChild) {
    var html = '<article class="adm-item' + (isChild ? ' is-child' : '') + '" data-id="' + esc(m.id) + '">' +
      '<div class="adm-meta"><b>' + esc(m.name) + '</b>' + badge(m.status) +
        '<time>' + esc(fmtTime(m.created_at)) + '</time></div>';

    if (isChild) {
      var p = items.filter(function (x) { return String(x.id) === String(m.parent_id); })[0];
      html += '<p class="adm-contact"><span>回复</span>' +
        (p ? ('#' + esc(p.id) + ' ' + esc(p.name) + ' 的留言') : '楼中楼') + '</p>';
    } else if (m.contact) {
      html += '<p class="adm-contact"><span>联系方式</span>' + esc(m.contact) + '</p>';
    }

    html += '<p class="adm-text">' + esc(m.body) + '</p>' +
      '<div class="adm-actions">';

    if (m.status !== 'approved') {
      html += '<button class="adm-btn pass" type="button" data-do="pass" data-id="' + esc(m.id) + '">通过</button>';
    }
    if (m.status !== 'rejected') {
      html += '<button class="adm-btn" type="button" data-do="reject" data-id="' + esc(m.id) + '">驳回</button>';
    }
    html += '<button class="adm-btn" type="button" data-do="reply" data-id="' + esc(m.id) + '">回复</button>' +
      '<button class="adm-btn warn" type="button" data-do="del" data-id="' + esc(m.id) + '">删除</button>' +
      '</div>' +
      '<div class="adm-reply" data-box="' + esc(m.id) + '">' +
        '<textarea maxlength="300" placeholder="回复 ' + esc(m.name) + '，发布后直接显示"></textarea>' +
        '<div class="adm-reply-bar">' +
          '<button class="adm-btn" type="button" data-do="cancel" data-id="' + esc(m.id) + '">取消</button>' +
          '<button class="adm-btn pass" type="button" data-do="send" data-id="' + esc(m.id) + '">发布回复</button>' +
        '</div>' +
      '</div>' +
    '</article>';
    return html;
  }

  function updateCounts() {
    var n = { pending: 0, approved: 0, rejected: 0 };
    for (var i = 0; i < items.length; i++) {
      /* 只统计三个已知状态，脏数据不参与计数，也不许它污染对象 */
      var st = items[i].status;
      if (STATUS[st]) n[st] += 1;
    }
    cntPending.textContent = n.pending;
    cntApproved.textContent = n.approved;
    cntRejected.textContent = n.rejected;
    if (siteTotal) siteTotal.textContent = items.length >= 500 ? '500+' : items.length;
    if (siteTime) siteTime.textContent = fmtTime(new Date().toISOString());
  }

  var EMPTY_TEXT = {
    pending: '暂无待审核留言',
    approved: '暂无已通过留言',
    rejected: '暂无已驳回留言',
    all: '暂无留言'
  };

  function showEmpty() {
    listEl.innerHTML = '';
    emptyEl.hidden = false;
    emptyEl.textContent = EMPTY_TEXT[filter] || '暂无留言';
  }

  function render() {
    var pending = items.filter(function (m) { return m.status === 'pending'; });
    var approved = items.filter(function (m) { return m.status === 'approved'; });
    var rejected = items.filter(function (m) { return m.status === 'rejected'; });
    var tops = items.filter(function (m) { return !m.parent_id; });

    updateCounts();

    var html = '';

    if (filter === 'pending') {
      /* 待审核：把待审的主楼和回复平铺出来，方便逐条处理 */
      if (!pending.length) { showEmpty(); return; }
      html = pending.map(function (m) {
        if (!m.parent_id) return itemHtml(m, false);
        var parent = items.filter(function (p) { return String(p.id) === String(m.parent_id); })[0];
        var head = parent ? ('<p class="adm-contact"><span>回复</span>#' + esc(parent.id) + ' ' + esc(parent.name) + ' 的留言</p>') : '';
        return '<article class="adm-item" data-id="' + esc(m.id) + '">' +
          '<div class="adm-meta"><b>' + esc(m.name) + '</b>' + badge(m.status) +
            '<time>' + esc(fmtTime(m.created_at)) + '</time></div>' + head +
          '<p class="adm-text">' + esc(m.body) + '</p>' +
          '<div class="adm-actions">' +
            '<button class="adm-btn pass" type="button" data-do="pass" data-id="' + esc(m.id) + '">通过</button>' +
            '<button class="adm-btn" type="button" data-do="reject" data-id="' + esc(m.id) + '">驳回</button>' +
            '<button class="adm-btn warn" type="button" data-do="del" data-id="' + esc(m.id) + '">删除</button>' +
          '</div></article>';
      }).join('');
    } else if (filter === 'approved' || filter === 'rejected') {
      var only = items.filter(function (m) { return m.status === filter; });
      if (!only.length) { showEmpty(); return; }
      html = only.map(function (m) { return itemHtml(m, !!m.parent_id); }).join('');
    } else {
      if (!tops.length) { showEmpty(); return; }
      html = tops.map(function (m) {
        var kids = items.filter(function (r) { return String(r.parent_id) === String(m.id); });
        return itemHtml(m, false) + kids.map(function (r) { return itemHtml(r, true); }).join('');
      }).join('');
    }

    emptyEl.hidden = true;
    listEl.innerHTML = html;
  }

  function load(force) {
    if (!S) return Promise.resolve();
    /* 同前台：接口单次最多 1000 行，按正序取会把新留言挡在门外，
       留言一多审核就等于瘫痪。倒序取最近 500 条，再翻回正序。 */
    return call('/rest/v1/messages?select=id,parent_id,name,contact,body,status,created_at&order=created_at.desc&limit=500')
      .then(function (rows) {
        items = Array.isArray(rows) ? rows.slice().reverse() : [];
        showPanel();
        /* 正在写回复时别重绘，否则 60 秒一轮的自动刷新会把没发出去的字清掉；
           自己点了按钮（force）就照常重绘 */
        if (!force && document.querySelector('#admList .adm-reply.on')) updateCounts();
        else render();
      }).catch(function (e) {
        var msg = String(e.message);
        if (msg.indexOf('401') === 0 || msg.indexOf('403') === 0) {
          save(null);
          items = [];
          showLogin('登录已过期，请重新登录。', 'err');
        } else {
          flash('加载失败：' + msg, 'err');
        }
      });
  }

  /* ---------- 登录 ---------- */

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (busy) return;
    var email = (emailEl.value || '').trim();
    var pass = passEl.value || '';
    if (!email || !pass) { setTip('邮箱和密码都要填。', 'err'); return; }

    busy = true;
    goBtn.disabled = true;
    setTip('正在登录……');

    fetch(CFG.url + '/auth/v1/token?grant_type=password', {
      method: 'POST',
      headers: { apikey: CFG.key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email, password: pass }),
      credentials: 'omit'
    }).then(function (r) {
      if (!r.ok) throw new Error(r.status === 400 ? '邮箱或密码不对。' : '登录失败（' + r.status + '）');
      return r.json();
    }).then(function (j) {
      save({
        access_token: j.access_token,
        refresh_token: j.refresh_token,
        expires_at: Date.now() + (j.expires_in || 900) * 1000,
        email: (j.user && j.user.email) || ''
      });
      /* 能不能进后台由数据库判定（i_am_admin），前端不认识任何账号 */
      return call('/rest/v1/rpc/i_am_admin', { method: 'POST', body: {} }).then(function (granted) {
        if (granted !== true) {
          if (j.access_token) {
            fetch(CFG.url + '/auth/v1/logout', {
              method: 'POST',
              headers: { apikey: CFG.key, Authorization: 'Bearer ' + j.access_token },
              credentials: 'omit'
            }).catch(function () {});
          }
          save(null);
          throw new Error('这个账号没有后台权限。');
        }
        passEl.value = '';
        setTip('');
        idleReset();
        return load();
      });
    }).catch(function (err) {
      setTip(err.message || '登录失败。', 'err');
    }).then(function () {
      busy = false;
      goBtn.disabled = false;
    });
  });

  /* ---------- 退出 ---------- */

  function doLogout(msg) {
    var tok = S && S.access_token;
    if (tok) {
      /* 顺手让服务端把这个会话作废，别只删本地 */
      fetch(CFG.url + '/auth/v1/logout', {
        method: 'POST',
        headers: { apikey: CFG.key, Authorization: 'Bearer ' + tok },
        credentials: 'omit'
      }).catch(function () {});
    }
    save(null);
    items = [];
    showLogin(msg || '已退出。');
  }

  outBtn.addEventListener('click', function () { doLogout('已退出。'); });

  /* 另一个标签页登录或退出时，这一页跟着对齐：否则两边的会话状态会打架，
     一边已经退出，另一边还拿着旧令牌继续用 */
  window.addEventListener('storage', function (e) {
    if (e.key !== CFG.store) return;
    if (!e.newValue) {
      S = null;
      items = [];
      showLogin('已在另一个标签页退出登录。');
      return;
    }
    try {
      var incoming = JSON.parse(e.newValue);
      if (incoming && incoming.access_token) {
        S = incoming;
        if (loginBox.hidden) load();
      }
    } catch (err) {}
  });

  /* 闲置 30 分钟自动退出：人离开座位、机器又没锁屏的时候，
     别让下一个人打开这一页就接着用后台。
     计时只由真人操作重置，60 秒一次的自动刷新不算操作 */
  var IDLE_MS = 30 * 60 * 1000;
  var idleTimer = null;

  function idleReset() {
    if (idleTimer) { clearTimeout(idleTimer); idleTimer = null; }
    if (!S) return;
    idleTimer = setTimeout(function () {
      if (S) doLogout('闲置超过 30 分钟，已自动退出。');
    }, IDLE_MS);
  }

  ['mousedown', 'keydown', 'touchstart', 'wheel'].forEach(function (ev) {
    window.addEventListener(ev, idleReset, { passive: true });
  });

  /* ---------- 列表操作 ---------- */

  function setStatus(id, st) {
    st = status(st);
    if (!isId(id)) return Promise.reject(new Error('无效的留言编号'));
    return call('/rest/v1/messages?id=eq.' + encodeURIComponent(id), {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: { status: st }
    }).then(function () {
      flash(st === 'approved' ? '已通过，访客那边刷新就能看到。' : '已驳回。', 'ok');
      return load(true);
    });
  }

  function remove(id) {
    if (!isId(id)) return Promise.reject(new Error('无效的留言编号'));
    return call('/rest/v1/messages?id=eq.' + encodeURIComponent(id), {
      method: 'DELETE',
      headers: { Prefer: 'return=minimal' }
    }).then(function () {
      flash('已删除。', 'ok');
      return load(true);
    });
  }

  function reply(id, body) {
    if (!isId(id)) return Promise.reject(new Error('无效的留言编号'));
    var m = items.filter(function (x) { return String(x.id) === String(id); })[0];
    /* 回复是以「已通过」直接上线的，但前台只会把回复挂在主楼下面显示。
       主楼还没通过，这条回复就成了没有父楼的孤儿，前台永远看不到，
       管理员却以为已经发出去了。所以先拦住，让人先点「通过」。 */
    if (m) {
      var rootId = m.parent_id || m.id;
      var root = items.filter(function (x) { return String(x.id) === String(rootId); })[0];
      if (root && root.status !== 'approved') {
        return Promise.reject(new Error('这条所在的主楼还没通过审核，先点「通过」再回复'));
      }
    }
    var parentId = m ? (m.parent_id || m.id) : id;
    return call('/rest/v1/messages', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: {
        parent_id: parentId,
        name: '斋主',
        contact: null,
        body: clean(body, 300),
        status: 'approved'
      }
    }).then(function () {
      flash('回复已发布。', 'ok');
      return load(true);
    });
  }

  listEl.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || t.tagName !== 'BUTTON') return;
    var doIt = t.getAttribute('data-do');
    var id = t.getAttribute('data-id');
    if (!doIt || !id) return;
    /* id 后面要拼进 CSS 选择器，先确认字符集干净 */
    if (!isId(id)) return;

    var card = t.closest ? t.closest('.adm-item') : null;

    if (doIt === 'reply') {
      var box = card ? card.querySelector('[data-box="' + id + '"]') : null;
      if (box) {
        var on = !box.classList.contains('on');
        Array.prototype.forEach.call(listEl.querySelectorAll('.adm-reply.on'), function (o) { o.classList.remove('on'); });
        if (on) { box.classList.add('on'); box.querySelector('textarea').focus(); }
      }
      return;
    }

    if (doIt === 'cancel') {
      if (card) card.querySelector('[data-box="' + id + '"]').classList.remove('on');
      return;
    }

    if (doIt === 'send') {
      var area = card ? card.querySelector('[data-box="' + id + '"] textarea') : null;
      var body = area ? (area.value || '').trim() : '';
      if (!body) { if (area) area.focus(); return; }
      if (body.length < 2) { flash('回复至少写两个字。', 'err'); if (area) area.focus(); return; }
      t.disabled = true;
      reply(id, body.slice(0, 300)).catch(function (err) {
        flash('回复失败：' + err.message, 'err');
      }).then(function () { t.disabled = false; });
      return;
    }

    if (doIt === 'pass') {
      t.disabled = true;
      setStatus(id, 'approved').catch(function (err) { flash('操作失败：' + err.message, 'err'); })
        .then(function () { t.disabled = false; });
      return;
    }

    if (doIt === 'reject') {
      t.disabled = true;
      setStatus(id, 'rejected').catch(function (err) { flash('操作失败：' + err.message, 'err'); })
        .then(function () { t.disabled = false; });
      return;
    }

    if (doIt === 'del') {
      /* 主楼一删，挂在上面的回复会被数据库级联删掉，先让人知道会少多少条 */
      var kids = items.filter(function (x) { return String(x.parent_id) === String(id); });
      var ask = kids.length
        ? '这条下面还有 ' + kids.length + ' 条回复，会一起删掉，删了不能恢复。确认？'
        : '确认删除这条？删了不能恢复。';
      if (!window.confirm(ask)) return;
      t.disabled = true;
      remove(id).catch(function (err) { flash('删除失败：' + err.message, 'err'); })
        .then(function () { t.disabled = false; });
    }
  });

  /* ---------- 页面切换 / 统计筛选 ---------- */

  var pageBtns = Array.prototype.slice.call(document.querySelectorAll('.adm-page-btn'));
  var views = Array.prototype.slice.call(document.querySelectorAll('.adm-view'));
  var statBtns = Array.prototype.slice.call(document.querySelectorAll('.adm-stat'));

  pageBtns.forEach(function (b) {
    b.addEventListener('click', function () {
      var key = b.getAttribute('data-page');
      pageBtns.forEach(function (o) { o.classList.toggle('on', o === b); });
      views.forEach(function (v) { v.hidden = v.getAttribute('data-view') !== key; });
      if (key === 'review' || key === 'site') load();
      if (key === 'works') loadWorks();
    });
  });

  statBtns.forEach(function (b) {
    b.addEventListener('click', function () {
      var want = b.getAttribute('data-filter');
      filter = (filter === want) ? 'all' : want;   /* 再点一次同一个 = 看全部 */
      statBtns.forEach(function (o) { o.classList.toggle('on', o.getAttribute('data-filter') === filter); });
      render();
    });
  });

  var refreshBtn = $('admRefresh');
  if (refreshBtn) refreshBtn.addEventListener('click', function () { load(); });

  /* ---------- 改密码 ---------- */

  var passForm = $('passForm');
  var passTip = $('passTip');
  var newPass = $('newPass');
  var newPass2 = $('newPass2');
  var passGo = $('passGo');

  function setPassTip(msg, kind) {
    if (!passTip) return;
    passTip.textContent = msg || '';
    passTip.className = 'adm-tip' + (kind ? ' ' + kind : '');
  }

  if (passForm) {
    passForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var a = (newPass.value || '');
      var b = (newPass2.value || '');
      if (a.length < 8) { setPassTip('密码至少 8 位。', 'err'); return; }
      if (a.length > 72) { setPassTip('密码不要超过 72 位，再长系统会悄悄截断。', 'err'); return; }
      if (!a.trim()) { setPassTip('密码不能只有空格。', 'err'); return; }
      if (a !== b) { setPassTip('两次输入不一样。', 'err'); return; }
      passGo.disabled = true;
      setPassTip('正在修改……');
      ensureFresh().then(function () {
        return fetch(CFG.url + '/auth/v1/user', {
          method: 'PUT',
          headers: {
            apikey: CFG.key,
            Authorization: 'Bearer ' + S.access_token,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ password: a }),
          credentials: 'omit'
        });
      }).then(function (r) {
        if (!r.ok) {
          return r.text().then(function (t) { throw new Error(r.status + ' ' + t.slice(0, 120)); });
        }
        /* 改完密码把所有设备上的会话一并作废。只改密码不撤会话的话，
           旧密码一旦泄露，别人手里那枚令牌还能接着用很久。 */
        return fetch(CFG.url + '/auth/v1/logout?scope=global', {
          method: 'POST',
          headers: { apikey: CFG.key, Authorization: 'Bearer ' + S.access_token },
          credentials: 'omit'
        }).catch(function () {});
      }).then(function () {
        newPass.value = '';
        newPass2.value = '';
        save(null);
        items = [];
        showLogin('密码已改，需要用新密码重新登录。', 'ok');
      }).catch(function (err) {
        setPassTip('改失败：' + err.message, 'err');
      }).then(function () { passGo.disabled = false; });
    });
  }

  /* ---------- 作品管理 ---------- */

  var awTable = $('awTable');
  var awEmpty = $('awEmpty');
  var awModal = $('awModal');
  var awForm = $('awForm');
  var awTipEl = $('awTip');
  var awFlashEl = $('awFlash');
  var awIdEl = $('awId');
  var awEmojiEl = $('awEmoji');
  var awTitleEl = $('awTitle');
  var awCategoryEl = $('awCategory');
  var awSummaryEl = $('awSummary');
  var awTagsEl = $('awTags');
  var awSourceEl = $('awSource');
  var awVideoEl = $('awVideo');
  var awExtraEl = $('awExtra');
  var awExtraLabelEl = $('awExtraLabel');
  var awAccentEl = $('awAccent');
  var awSortEl = $('awSort');
  var awFeaturedEl = $('awFeatured');
  var awSaveBtn = $('awSave');
  var awEditorTitle = $('awEditorTitle');

  var works = [];
  var awEditing = null;
  var awBusy = false;

  function awMsg(m, k) {
    if (!awTipEl) return;
    awTipEl.textContent = m || '';
    awTipEl.className = 'adm-tip' + (k ? ' ' + k : '');
  }

  function awFlashMsg(m, k) {
    if (!awFlashEl) return;
    awFlashEl.textContent = m || '';
    awFlashEl.className = 'adm-tip' + (k ? ' ' + k : '');
    if (m) setTimeout(function () { if (awFlashEl.textContent === m) awFlashEl.textContent = ''; }, 4000);
  }

  /* 链接只认 http(s) 与站内相对路径；javascript:、data:、vbscript: 一律丢掉，
     免得后台存进去、前台点出来变成脚本执行 */
  function safeLink(v) {
    var s = clean(v, 400);
    if (!s) return null;
    if (/^https?:\/\//i.test(s) || /^\/(?!\/)/.test(s) || /^Vidoe\//i.test(s)) return s;
    return null;
  }

  function parseTags(v) {
    var raw = clean(v, 120).split(/[,，、]/);
    var out = [];
    for (var i = 0; i < raw.length && out.length < 6; i++) {
      var t = clean(raw[i], 12);
      if (t && out.indexOf(t) < 0) out.push(t);
    }
    return out;
  }

  /* 图标位：emoji 原样显示；站内图片路径转成 <img>；其余按纯文本转义 */
  function awIcon(v) {
    var s = clean(v, 60) || '✨';
    if (/^(img\/|\/)/i.test(s) && /\.(png|jpe?g|webp|gif|svg|avif)$/i.test(s) && s.indexOf('//') !== 0) {
      return '<img src="' + esc(s) + '" alt="" loading="lazy">';
    }
    return esc(s);
  }

  function awRow(w, idx) {
    var id = esc(w.id);
    var sync = (w.video_url ? '<i class="aw-badge">有视频</i>' : '') +
      (w.source_url ? '<i class="aw-badge">有源码</i>' : '');
    return '<div class="aw-row" data-id="' + id + '">' +
      '<div class="aw-name"><span class="aw-ico">' + awIcon(w.emoji) + '</span>' +
        '<span class="aw-txt"><b>' + esc(w.title) + '</b>' + sync +
        (w.visible === false ? '<em class="aw-hide">已隐藏</em>' : '') + '</span></div>' +
      '<div class="aw-cat">' + esc(w.category || '—') + '</div>' +
      '<div class="aw-sort"><span class="aw-no">' + (idx + 1) + '</span>' +
        '<span class="aw-mv">' +
        '<button type="button" data-do="up" data-id="' + id + '" aria-label="上移">▲</button>' +
        '<button type="button" data-do="down" data-id="' + id + '" aria-label="下移">▼</button>' +
        '</span></div>' +
      '<div class="aw-feat"><button type="button" class="aw-star' + (w.featured ? ' on' : '') +
        '" data-do="feat" data-id="' + id + '" aria-label="切换精选">' + (w.featured ? '★' : '☆') + '</button></div>' +
      '<div class="aw-ops">' +
        '<button type="button" class="aw-op" data-do="edit" data-id="' + id + '">编辑</button>' +
        '<button type="button" class="aw-op danger" data-do="del" data-id="' + id + '">删除</button>' +
      '</div></div>';
  }

  function renderWorks() {
    if (!awTable) return;
    if (!works.length) {
      awTable.innerHTML = '';
      if (awEmpty) awEmpty.hidden = false;
      return;
    }
    if (awEmpty) awEmpty.hidden = true;
    awTable.innerHTML = works.map(awRow).join('');
  }

  function loadWorks() {
    if (!S) return Promise.resolve();
    return call('/rest/v1/artworks?select=id,sort_order,emoji,title,category,summary,tags,source_url,video_url,video_label,extra_url,extra_label,featured,visible,accent&order=sort_order.asc,id.asc&limit=200')
      .then(function (rows) {
        works = Array.isArray(rows) ? rows : [];
        renderWorks();
      }).catch(function (e) {
        awFlashMsg('作品加载失败：' + e.message, 'err');
      });
  }

  function findWork(id) {
    return works.filter(function (x) { return String(x.id) === String(id); })[0] || null;
  }

  /* 排序下拉：新增默认落最后一位，编辑默认选中当前位置 */
  function fillSort(w) {
    if (!awSortEl) return;
    var total = works.length + (w ? 0 : 1);
    var cur = total;
    if (w) {
      for (var i = 0; i < works.length; i++) {
        if (String(works[i].id) === String(w.id)) { cur = i + 1; break; }
      }
    }
    var html = '';
    for (var n = 1; n <= total; n++) {
      html += '<option value="' + n + '"' + (n === cur ? ' selected' : '') + '>第 ' + n + ' 位</option>';
    }
    awSortEl.innerHTML = html;
  }

  function openEditor(w) {
    awEditing = w || null;
    awIdEl.value = w ? w.id : '';
    awEmojiEl.value = w ? (w.emoji || '') : '';
    awTitleEl.value = w ? w.title : '';
    awCategoryEl.value = w ? (w.category || '') : '';
    awSummaryEl.value = w ? (w.summary || '') : '';
    awTagsEl.value = w ? (w.tags || []).join('，') : '';
    awSourceEl.value = w ? (w.source_url || '') : '';
    awVideoEl.value = w ? (w.video_url || '') : '';
    awExtraEl.value = w ? (w.extra_url || '') : '';
    awExtraLabelEl.value = w ? (w.extra_label || '') : '';
    awAccentEl.value = w ? (w.accent || '') : '';
    awFeaturedEl.checked = !!(w && w.featured);
    awEditorTitle.textContent = w ? '编辑作品' : '新增作品';
    fillSort(awEditing);
    awMsg('');
    if (awModal) { awModal.hidden = false; document.body.classList.add('aw-lock'); }
    setTimeout(function () { try { awTitleEl.focus(); } catch (e) {} }, 30);
  }

  function closeEditor() {
    if (awModal) { awModal.hidden = true; document.body.classList.remove('aw-lock'); }
    awEditing = null;
    awMsg('');
  }

  if ($('awAdd')) $('awAdd').addEventListener('click', function () { openEditor(null); });
  if ($('awClose')) $('awClose').addEventListener('click', closeEditor);
  if ($('awCancel')) $('awCancel').addEventListener('click', closeEditor);
  if (awModal) {
    awModal.addEventListener('click', function (e) {
      var t = e.target;
      if (t && t.getAttribute && t.getAttribute('data-awclose') !== null) closeEditor();
    });
  }
  document.addEventListener('keydown', function (e) {
    if ((e.key === 'Escape' || e.keyCode === 27) && awModal && !awModal.hidden) {
      e.preventDefault();
      closeEditor();
    }
  });

  /* 主题色只收 6 位 hex；不合规就存 null，前台回退预设配色 */
  function awAccent() {
    var s = clean(awAccentEl.value, 7);
    return /^#[0-9a-f]{6}$/i.test(s) ? s.toLowerCase() : null;
  }

  function awPayload() {
    return {
      emoji: clean(awEmojiEl.value, 60) || '✨',
      title: clean(awTitleEl.value, 40),
      category: clean(awCategoryEl.value, 20),
      summary: clean(awSummaryEl.value, 220),
      tags: parseTags(awTagsEl.value),
      source_url: safeLink(awSourceEl.value),
      video_url: safeLink(awVideoEl.value),
      video_label: '看效果',
      extra_url: safeLink(awExtraEl.value),
      extra_label: clean(awExtraLabelEl.value, 10),
      featured: !!awFeaturedEl.checked,
      accent: awAccent()
    };
  }

  if (awForm) {
    awForm.addEventListener('submit', function (e) {
      e.preventDefault();
      if (awBusy) return;

      var p = awPayload();
      if (!p.title) { awMsg('名称不能为空。', 'err'); awTitleEl.focus(); return; }
      if (awAccentEl.value && !p.accent) { awMsg('主题色要写成 #rrggbb，例如 #5eead4。', 'err'); awAccentEl.focus(); return; }
      if (awSourceEl.value && !p.source_url) { awMsg('源码链接只认 http(s) 或站内路径。', 'err'); awSourceEl.focus(); return; }
      if (awVideoEl.value && !p.video_url) { awMsg('视频地址只认 http(s) 或 Vidoe/ 开头的路径。', 'err'); awVideoEl.focus(); return; }
      if (awExtraEl.value && !p.extra_url) { awMsg('附加链接只认 http(s) 或站内路径。', 'err'); awExtraEl.focus(); return; }

      var editing = awEditing;
      var pos = parseInt(awSortEl && awSortEl.value, 10);
      if (!(pos >= 1)) pos = works.length + (editing ? 0 : 1);

      awBusy = true;
      awSaveBtn.disabled = true;
      awMsg('正在保存……');

      var task;
      if (editing) {
        task = call('/rest/v1/artworks?id=eq.' + encodeURIComponent(editing.id), {
          method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: p
        }).then(function () {
          var order = works.map(function (x) { return String(x.id); });
          var from = order.indexOf(String(editing.id));
          if (from >= 0) order.splice(from, 1);
          order.splice(Math.min(Math.max(pos - 1, 0), order.length), 0, String(editing.id));
          return reorderWorks(order);
        });
      } else {
        var maxSort = 0;
        for (var i = 0; i < works.length; i++) {
          if (works[i].sort_order > maxSort) maxSort = works[i].sort_order;
        }
        p.sort_order = maxSort + 1;
        task = call('/rest/v1/artworks', {
          method: 'POST', headers: { Prefer: 'return=representation' }, body: p
        }).then(function (rows) {
          var nid = rows && rows[0] ? rows[0].id : null;
          if (nid == null) return null;
          var order = works.map(function (x) { return String(x.id); });
          order.splice(Math.min(Math.max(pos - 1, 0), order.length), 0, String(nid));
          return reorderWorks(order);
        });
      }

      task.then(function () {
        awFlashMsg(editing ? '已更新。' : '已新增。', 'ok');
        closeEditor();
        return loadWorks();
      }).catch(function (err) {
        awMsg('保存失败：' + err.message, 'err');
      }).then(function () {
        awBusy = false;
        awSaveBtn.disabled = false;
      });
    });
  }

  /* 按给定顺序把 sort_order 重排成 1..N，只改真正需要改的行 */
  function reorderWorks(order) {
    var tasks = [];
    for (var i = 0; i < order.length; i++) {
      var id = order[i];
      if (!isId(id)) continue;
      var w = findWork(id);
      if (w && w.sort_order === i + 1) continue;
      tasks.push(call('/rest/v1/artworks?id=eq.' + encodeURIComponent(id), {
        method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: { sort_order: i + 1 }
      }));
    }
    return Promise.all(tasks);
  }

  function moveWork(id, dir) {
    var i = -1;
    for (var k = 0; k < works.length; k++) {
      if (String(works[k].id) === String(id)) { i = k; break; }
    }
    if (i < 0) return Promise.resolve();
    var j = i + dir;
    if (j < 0 || j >= works.length) return Promise.resolve();
    var a = works[i], b = works[j];
    var sa = a.sort_order, sb = b.sort_order;
    /* 两条序号撞在一起时退化成按位置互换，避免两次 PATCH 改成同一个值 */
    if (sa === sb) { sa = i + 1; sb = j + 1; }
    return call('/rest/v1/artworks?id=eq.' + encodeURIComponent(a.id), {
      method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: { sort_order: sb }
    }).then(function () {
      return call('/rest/v1/artworks?id=eq.' + encodeURIComponent(b.id), {
        method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: { sort_order: sa }
      });
    }).then(function () {
      return loadWorks();
    });
  }

  function toggleFeat(id) {
    var w = findWork(id);
    if (!w) return Promise.resolve();
    var next = !w.featured;
    return call('/rest/v1/artworks?id=eq.' + encodeURIComponent(id), {
      method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: { featured: next }
    }).then(function () {
      w.featured = next;
      renderWorks();
      awFlashMsg(next ? '已设为精选。' : '已取消精选。', 'ok');
    });
  }

  function delWork(id) {
    return call('/rest/v1/artworks?id=eq.' + encodeURIComponent(id), {
      method: 'DELETE', headers: { Prefer: 'return=minimal' }
    }).then(function () {
      awFlashMsg('已删除。', 'ok');
      return loadWorks();
    });
  }

  if (awTable) {
    awTable.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || t.tagName !== 'BUTTON') return;
      var doIt = t.getAttribute('data-do');
      var id = t.getAttribute('data-id');
      if (!doIt || !isId(id)) return;

      if (doIt === 'edit') {
        var w = findWork(id);
        if (w) openEditor(w);
        return;
      }

      if (doIt === 'del') {
        var d = findWork(id);
        if (!window.confirm('删除「' + (d ? d.title : '这条作品') + '」？删了不能恢复。')) return;
        t.disabled = true;
        delWork(id).catch(function (err) { awFlashMsg('删除失败：' + err.message, 'err'); })
          .then(function () { t.disabled = false; });
        return;
      }

      if (doIt === 'up' || doIt === 'down') {
        t.disabled = true;
        moveWork(id, doIt === 'up' ? -1 : 1).catch(function (err) { awFlashMsg('排序失败：' + err.message, 'err'); })
          .then(function () { t.disabled = false; });
        return;
      }

      if (doIt === 'feat') {
        t.disabled = true;
        toggleFeat(id).catch(function (err) { awFlashMsg('操作失败：' + err.message, 'err'); })
          .then(function () { t.disabled = false; });
      }
    });
  }

  /* ---------- 启动 ---------- */

  restore();
  /* 本地留的会话也要先问一次数据库：确认是管理员才放行，旧 token 不能直接续上 */
  if (S && S.access_token) {
    call('/rest/v1/rpc/i_am_admin', { method: 'POST', body: {} }).then(function (granted) {
      if (granted === true) { idleReset(); load(); }
      else { save(null); showLogin(''); }
    }).catch(function () {
      save(null);
      showLogin('登录状态已失效，请重新登录。', 'err');
    });
  } else {
    showLogin('');
  }
  /* 轮询只注册一次：重新登录后也要能自动刷新，不能只在"打开页面时已登录"才开 */
  setInterval(function () { if (S) load(); }, 60000);
})();