/* 崇虔斋 · 首页交互：主题切换、滚动动效、本页视频弹窗 */
(function(){
  var root = document.documentElement;
  var btn = document.getElementById('themeBtn');
  var saved = null;
  try { saved = localStorage.getItem('theme'); } catch(e) {}
  if (saved === 'dark' || saved === 'light') root.setAttribute('data-theme', saved);
  if (btn) btn.addEventListener('click', function(){
    var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try { localStorage.setItem('theme', next); } catch(e) {}
  });

  if (!('IntersectionObserver' in window)) {
    document.querySelectorAll('.rv').forEach(function(el){ el.classList.add('in'); return; });
    return;
  }
  var io = new IntersectionObserver(function(entries){
    entries.forEach(function(en){
      if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
    });
  }, { threshold: 0.14, rootMargin: '0px 0px -40px 0px' });
  document.querySelectorAll('.rv').forEach(function(el){ io.observe(el); });
})();

/* ---------- 作品视频弹窗：本页播放，禁用下载与画中画 ---------- */
(function () {
  var modal = document.getElementById('vmodal');
  if (!modal) return;
  var player = document.getElementById('vplayer');
  var cap = document.getElementById('vcap');

  function open(src, title) {
    player.src = src;
    cap.textContent = title || '';
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('v-lock');
    var p = player.play();
    if (p && p.catch) p.catch(function () {});
  }
  function close() {
    try { player.pause(); } catch (e) {}
    player.removeAttribute('src');
    player.load();
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('v-lock');
  }

  document.addEventListener('click', function (e) {
    var a = e.target.closest ? e.target.closest('.js-video') : null;
    if (a) { e.preventDefault(); open(a.getAttribute('data-video'), a.getAttribute('data-title')); return; }
    if (e.target.hasAttribute && e.target.hasAttribute('data-close')) close();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  player.addEventListener('contextmenu', function (e) { e.preventDefault(); });
})();

/* ---------- 页脚版权年份 ----------
   立斋年固定为 2026；之后自动显示「2026-当前年」，跨年不用手改。 */
(function () {
  document.querySelectorAll('#year').forEach(function (el) {
    var nowYear = new Date().getFullYear();
    el.textContent = nowYear > 2026 ? '2026-' + nowYear : '2026';
  });
})();
