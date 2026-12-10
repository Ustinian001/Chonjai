/* 崇虔斋 · 登录页小场景
 * 左边那几个方块会跟着鼠标看，输密码时往旁边让，密码可见时站直。
 * 只动自己的元素，不碰登录逻辑（登录还是 js/admin.js）。
 */
(function () {
  'use strict';

  var scene = document.getElementById('authScene');
  if (!scene) return;

  /* 页脚年份，不写死 */
  var year = new Date().getFullYear();
  Array.prototype.forEach.call(document.querySelectorAll('.foot-year'), function (el) {
    el.textContent = year;
  });

  var chs = Array.prototype.slice.call(scene.querySelectorAll('.ch'));
  var pupils = Array.prototype.slice.call(scene.querySelectorAll('.eye i, .dot'));
  var pass = document.getElementById('admPass');
  var eyeBtn = document.getElementById('authEye');
  var forgot = document.getElementById('authForgot');
  var tip = document.getElementById('admTip');

  var mouse = { x: 0, y: 0, has: false };
  var state = { len: 0, shown: false, focus: false, away: false };
  var queued = false;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  function paint() {
    var has = mouse.has;

    /* 密码露出来了，都别盯着看 */
    var away = state.shown && state.len > 0;
    /* 正在输密码：紫色的伸着脖子偷瞄，其余三个礼貌别过头 */
    /* 只看焦点：密码填完点了登录、光标离开输入框就该回正，别一直吊着脖子 */
    /* away：已经提交过一次登录，先站直；等下次回到密码框再重新偷瞄 */
    var focusing = state.focus;
    var hiding = focusing && !state.shown && !state.away;

    /* 紫色要盯的就是那个密码框，实时取它的中心点 */
    var tgt = null;
    if (hiding && pass) {
      var tr = pass.getBoundingClientRect();
      if (tr.width) tgt = { x: tr.left + tr.width / 2, y: tr.top + tr.height / 2 };
    }

    var GAZE = {
      purple: [-8, -1],
      black: [-8, 3],
      orange: [-7, 0],
      yellow: [-6, 2]
    };
    var PUPIL = {
      purple: [7.5, -7],
      black: [-6.5, 7],
      orange: [-3.5, 0],
      yellow: [-5, 6]
    };

    chs.forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (!r.width) return;
      var m = el.className.match(/ch-(purple|black|orange|yellow)/);
      var kind = m ? m[1] : '';

      var cx = r.left + r.width / 2;
      var cy = r.top + r.height / 3;
      var dx = mouse.x - cx;
      var dy = mouse.y - cy;
      /* 页面刚出现、鼠标还没动过：正视前方，谁也不看 */
      var fx = has ? clamp(dx / 22, -14, 14) : 0;
      var fy = has ? clamp(dy / 30, -9, 9) : 0;
      var sk = has ? clamp(-dx / 130, -5, 5) : 0;

      var eyes = el.querySelector('.ch-eyes');
      if (eyes) {
        if (away) eyes.style.transform = 'translate(-7px,-5px)';
        else if (hiding && kind === 'purple' && tgt) {
          /* 眼组微微朝左让出眼白，真正指方向的是眼珠 */
          eyes.style.transform = 'translate(-7px,-1px)';
        }
        else if (hiding && GAZE[kind]) eyes.style.transform = 'translate(' + GAZE[kind][0] + 'px,' + GAZE[kind][1] + 'px)';
        else eyes.style.transform = 'translate(' + fx.toFixed(1) + 'px,' + fy.toFixed(1) + 'px)';
      }

      var mouth = el.querySelector('.ch-mouth');
      if (mouth) {
        if (away) mouth.style.transform = 'translate(-5px,-3px)';
        else if (hiding && kind === 'yellow') mouth.style.transform = 'translate(-4px,-1px)';
        else mouth.style.transform = 'translate(' + fx.toFixed(1) + 'px,' + fy.toFixed(1) + 'px)';
      }

      /* 眼珠子：偷看的往前凑，回避的别过去 */
      var ps = el.querySelectorAll('.eye i, .dot');
      Array.prototype.forEach.call(ps, function (p) {
        if (away) { p.style.transform = 'translate(-4px,-3px)'; return; }
        var pr = p.getBoundingClientRect();
        if (hiding && kind === 'purple' && tgt) {
          /* 每颗眼珠都指向密码框中心，长度压在眼白边缘以内 */
          var gx = tgt.x - (pr.left + pr.width / 2);
          var gy = tgt.y - (pr.top + pr.height / 2);
          var gl = Math.sqrt(gx * gx + gy * gy) || 1;
          p.style.transform = 'translate(' + (gx / gl * 9).toFixed(1) + 'px,' + (gy / gl * 9).toFixed(1) + 'px)';
          return;
        }
        if (hiding && PUPIL[kind]) {
          p.style.transform = 'translate(' + PUPIL[kind][0] + 'px,' + PUPIL[kind][1] + 'px)';
          return;
        }
        if (!has) { p.style.transform = 'translate(0,0)'; return; }
        if (!pr.width) return;
        var pdx = mouse.x - (pr.left + pr.width / 2);
        var pdy = mouse.y - (pr.top + pr.height / 2);
        var d = Math.min(Math.sqrt(pdx * pdx + pdy * pdy), 4.5);
        var a = Math.atan2(pdy, pdx);
        p.style.transform = 'translate(' + (Math.cos(a) * d).toFixed(2) + 'px,' +
          (Math.sin(a) * d).toFixed(2) + 'px)';
      });

      var isPurple = kind === 'purple';
      var isBlack = kind === 'black';
      var isYellow = kind === 'yellow';

      /* 身子站直，不做倾斜 */
      var lean = 0;

      var tf;
      if (state.shown) {
        tf = 'translateX(0)';
      } else if (hiding) {
        /* 紫色往前探，其余往两边让 */
        /* 紫色往密码框那边侧身：用 skew 而不是 rotate，底边始终贴地，不会把地板切穿 */
        if (isPurple) tf = 'translateY(-2px) skewX(-4.5deg)';
        else if (isBlack) tf = 'translateX(0)';
        else if (isYellow) tf = 'translateX(-5px)';
        else tf = 'translateX(0)';
      } else {
        tf = 'translateX(0)';
      }
      el.style.transform = tf;
    });
  }

  window.addEventListener('mousemove', function (e) {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.has = true;
    if (queued) return;
    queued = true;
    window.requestAnimationFrame(function () { queued = false; paint(); });
  }, { passive: true });

  window.addEventListener('resize', paint, { passive: true });

  /* ---------- 眨眼睛 ---------- */

  function blinkLoop(scope) {
    var wait = 3000 + Math.random() * 4000;
    window.setTimeout(function () {
      var eyes = Array.prototype.slice.call(scope.querySelectorAll('.eye, .dot'));
      eyes.forEach(function (e) { e.classList.add('blink'); });
      window.setTimeout(function () {
        eyes.forEach(function (e) { e.classList.remove('blink'); });
        blinkLoop(scope);
      }, 140);
    }, wait);
  }

  var purple = scene.querySelector('.ch-purple');
  var black = scene.querySelector('.ch-black');
  var orange = scene.querySelector('.ch-orange');
  var yellow = scene.querySelector('.ch-yellow');
  if (purple) blinkLoop(purple);
  if (black) window.setTimeout(function () { blinkLoop(black); }, 1700);
  if (orange) window.setTimeout(function () { blinkLoop(orange); }, 2600);
  if (yellow) window.setTimeout(function () { blinkLoop(yellow); }, 4100);

  /* ---------- 密码框状态 ---------- */

  function sync() {
    state.len = (pass.value || '').length;
    state.shown = pass.type === 'text';
    /* focus 状态只由 focus/blur 事件维护，不靠 activeElement 猜 */
    scene.classList.toggle('is-hiding', state.focus && !state.shown && !state.away);
    scene.classList.toggle('is-shown', state.shown);
    paint();
  }

  if (pass) {
    pass.addEventListener('input', function () {
      state.away = false;
      sync();
    });
    /* 点回密码框就恢复偷瞄，不必等重新聚焦 */
    pass.addEventListener('pointerdown', function () {
      state.away = false;
      sync();
    });
    pass.addEventListener('focus', function () {
      state.focus = true;
      state.away = false;
      sync();
    });
    pass.addEventListener('blur', function () {
      state.focus = false;
      sync();
    });
    sync();
  }

  /* 点了登录（或回车提交）就先别偷瞄了，视觉上先站直；
     提交失败后回到密码框会重新进入偷瞄状态 */
  var form = document.getElementById('admForm');
  if (form) {
    form.addEventListener('submit', function () {
      state.away = true;
      sync();
    });
  }

  if (eyeBtn && pass) {
    eyeBtn.addEventListener('click', function () {
      var show = pass.type === 'password';
      pass.type = show ? 'text' : 'password';
      eyeBtn.classList.toggle('on', show);
      eyeBtn.setAttribute('aria-pressed', show ? 'true' : 'false');
      eyeBtn.setAttribute('aria-label', show ? '隐藏密码' : '显示密码');
      sync();
      pass.focus();
    });
  }

  if (forgot && tip) {
    forgot.addEventListener('click', function () {
      tip.className = 'adm-tip';
      tip.textContent = '忘记密码的话，去 Supabase 控制台 → Authentication → Users 里重置。';
    });
  }
})();