/* 崇虔斋 · 通用防护兜底
 *
 * 只补 <meta> 做不到的那几件事，不碰页面内容，也不拦用户操作：
 *   1. 反点击劫持 —— CSP 的 frame-ancestors 在 <meta> 里无效，只能由脚本自查；
 *   2. 断掉 window.opener —— 免得本站被别人 window.open 打开后反过来操控它；
 *   3. 外链兜底补 rel —— 防 target="_blank" 的标签页劫持（静态写的有，这里防以后漏写）；
 *   4. 拦住 javascript: 伪协议 —— 万一以后有内容拼进 href。
 */
(function () {
  'use strict';

  /* ---------- 1. 反点击劫持 ---------- */
  var framed = false;
  try {
    framed = window.top !== window.self;
  } catch (e) {
    /* 连 top 都读不到，说明被跨域嵌了 */
    framed = true;
  }
  if (framed) {
    /* 先把内容藏掉，别让人隔着透明层骗点击、也别让人截到内容 */
    document.documentElement.style.display = 'none';
    try {
      window.top.location = window.self.location.href;
    } catch (e) {
      /* 跨域时改不了父窗口，藏起来就够了 */
    }
    return;
  }

  /* ---------- 2. 不暴露 opener ---------- */
  try { window.opener = null; } catch (e) {}

  /* ---------- 3 & 4. 链接兜底 ---------- */
  function hardenLinks() {
    var as = document.getElementsByTagName('a');
    for (var i = 0; i < as.length; i++) {
      var a = as[i];

      if (a.target === '_blank') {
        var rel = a.getAttribute('rel') || '';
        if (rel.indexOf('noopener') === -1) {
          a.setAttribute('rel', (rel ? rel + ' ' : '') + 'noopener noreferrer');
        }
      }

      var href = a.getAttribute('href') || '';
      if (/^\s*(javascript|data|vbscript)\s*:/i.test(href)) {
        a.setAttribute('href', '#');
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', hardenLinks);
  } else {
    hardenLinks();
  }
})();