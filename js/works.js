/* 崇虔斋 · 首页作品区
 *
 * 后台「作品管理」的数据存在 Supabase，这里读出来重绘作品卡。
 * 读不到就什么都不做：HTML 里那几张静态卡继续顶着，
 * 首屏和搜索引擎看到的内容不受影响。
 */
(function () {
  'use strict';

  var CFG = {
    url: 'https://jvbtfgzdcmyukdcccyrh.supabase.co',
    /* 与留言板、后台同一个公开密钥，拆段拼接只为不整串放在源码里 */
    key: ['sb_publi', 'shable_8e8VHG', 'I8_se-KTri9uR', '73g_yy_yK827'].join('')
  };

  var box = document.querySelector('.works');
  if (!box) return;

  /* 没设主题色的卡片按顺序轮转，和原来手写的那几张一致 */
  var ACC = ['acc-violet', 'acc-pink', 'acc-teal', 'acc-amber'];

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* 只放行 http(s) 与站内相对路径。库里的值就算被人改脏，
     也不会变成 javascript: 或 data: 链接被点响 */
  function link(v) {
    var s = String(v == null ? '' : v).trim();
    if (!s) return null;
    if (/^https?:\/\//i.test(s) || /^\/(?!\/)/.test(s) || /^Vidoe\//i.test(s)) return s;
    return null;
  }

  /* 图标位：emoji 原样显示；站内图片路径转成 <img>；其余按纯文本转义 */
  function icon(v) {
    var s = String(v == null ? '' : v).trim();
    if (!s) return '✨';
    if (/^(img\/|\/)/i.test(s) && s.indexOf('//') !== 0 &&
        /\.(png|jpe?g|webp|gif|svg|avif)$/i.test(s)) {
      return '<img src="' + esc(s) + '" alt="" loading="lazy">';
    }
    return esc(s);
  }

  /* 主题色只认 #rrggbb，同时给出 --accent 和 --accent-rgb 供渐变使用 */
  function hex(v) {
    var s = String(v == null ? '' : v).trim();
    return /^#[0-9a-f]{6}$/i.test(s) ? s.toLowerCase() : null;
  }

  function rgb(hexv) {
    return parseInt(hexv.slice(1, 3), 16) + ',' +
      parseInt(hexv.slice(3, 5), 16) + ',' +
      parseInt(hexv.slice(5, 7), 16);
  }

  function pad(n) { return n < 10 ? '0' + n : '' + n; }

  function card(w, i) {
    var src = link(w.source_url);
    var vid = link(w.video_url);
    var ext = link(w.extra_url);

    var links = '';
    if (src) {
      links += '<a href="' + esc(src) + '" target="_blank" rel="noopener">源码 ↗</a>';
    }
    if (vid) {
      links += '<a class="js-video" href="' + esc(vid) + '" data-video="' + esc(vid) +
        '" data-title="' + esc(w.title + ' · 效果演示') + '">' +
        esc(w.video_label || '看效果') + ' ▶</a>';
    }
    if (ext) {
      links += '<a href="' + esc(ext) + '" target="_blank" rel="noopener">' +
        esc(w.extra_label || '前往') + ' ↗</a>';
    }

    var chips = '';
    if (w.tags && w.tags.length) {
      chips = '<div class="chips">' + w.tags.slice(0, 6).map(function (t) {
        return '<span class="chip">' + esc(t) + '</span>';
      }).join('') + '</div>';
    }

    return '<article class="card ' + ACC[i % ACC.length] + '">' +
      '<div class="ico">' + icon(w.emoji) + '</div>' +
      '<span class="num">' + pad(i + 1) + '</span>' +
      '<div class="tag">' + esc(w.category || '作品') + '</div>' +
      '<h4>' + esc(w.title) + '</h4>' +
      '<p>' + esc(w.summary || '') + '</p>' +
      chips +
      '<div class="links">' + links + '</div>' +
      '</article>';
  }

  fetch(CFG.url +
    '/rest/v1/artworks?select=id,sort_order,emoji,title,category,summary,tags,source_url,video_url,video_label,extra_url,extra_label,featured,accent' +
    '&order=sort_order.asc,id.asc&limit=60',
    { headers: { apikey: CFG.key }, credentials: 'omit' })
    .then(function (r) {
      if (!r.ok) throw new Error(r.status);
      return r.json();
    })
    .then(function (rows) {
      /* 空表或结构不对就别动页面，静态卡照常显示 */
      if (!Array.isArray(rows) || !rows.length) return;
      box.innerHTML = rows.map(card).join('');

      /* 自定义主题色用 style 属性写会被 CSP 的 style-src 'self' 拦掉，
         所以走 CSSOM 逐张设置 */
      for (var i = 0; i < rows.length; i++) {
        var a = hex(rows[i].accent);
        var el = box.children[i];
        if (!a || !el || !el.style) continue;
        el.style.setProperty('--accent', a);
        el.style.setProperty('--accent-rgb', rgb(a));
      }
    })
    .catch(function () {
      /* 网络不通、被拦截、配额用尽：都退回静态卡，不打扰访客 */
    });
})();