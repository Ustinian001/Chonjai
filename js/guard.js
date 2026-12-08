/* ============================================================================
   崇虔斋 · 全站前端防护
   右键 / 拖拽 / 长按 / 选中 / 查看源码 / 保存网页 / 开发者工具快捷键

   说明：纯前端挡不住真正想拿素材的人。源码与媒体最终都要下载到浏览器，
   view-source、curl、抓包、禁用 JS、换个浏览器都能绕过。这里只提高门槛，
   详细边界见 README「前端防护」。
   ========================================================================== */
(function () {
    'use strict';

    function stop(e) {
        if (e && e.preventDefault) e.preventDefault();
        return false;
    }

    /* 1. 右键菜单（含「图片另存为」「视频另存为」） */
    document.addEventListener('contextmenu', stop, { passive: false });

    /* 2. 拖拽图片 / 视频到桌面或别的窗口 */
    document.addEventListener('dragstart', function (e) {
        var t = e.target;
        if (t && (t.tagName === 'IMG' || t.tagName === 'VIDEO')) stop(e);
    }, { passive: false });

    /* 3. 选中文字或图片（输入框放行） */
    document.addEventListener('selectstart', function (e) {
        var t = e.target;
        if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
        stop(e);
    });

    /* 4. 长按保存（Android 长按会触发 contextmenu，iOS 靠 -webkit-touch-callout:none） */
    document.addEventListener('touchstart', function (e) {
        var t = e.target;
        if (!t || !t.tagName) return;
        if (t.tagName === 'IMG' || t.tagName === 'VIDEO') {
            // 阻止图片作为可拖拽 / 可保存的对象
            if (t.setAttribute) t.setAttribute('draggable', 'false');
        }
    }, { passive: true });

    /* 5. F12、Ctrl+Shift+I/J/C/K（开发者工具）、Ctrl+U（查看源码）、Ctrl+S（保存网页） */
    document.addEventListener('keydown', function (e) {
        var key = String(e.key || '').toLowerCase();
        var mod = e.ctrlKey || e.metaKey;

        if (key === 'f12') return stop(e);
        if (mod && e.shiftKey && (key === 'i' || key === 'j' || key === 'c' || key === 'k')) return stop(e);
        if (mod && !e.shiftKey && !e.altKey && (key === 'u' || key === 's')) return stop(e);
    }, true);

    /* 6. 页面里所有 video：去掉下载入口、禁画中画、禁右键 */
    function hardenVideos() {
        var list = document.querySelectorAll('video');
        for (var i = 0; i < list.length; i++) {
            var v = list[i];
            v.setAttribute('controlsList', 'nodownload noplaybackrate');
            v.setAttribute('disablePictureInPicture', '');
            v.removeAttribute('download');
            v.addEventListener('contextmenu', stop);
        }
    }
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', hardenVideos);
    } else {
        hardenVideos();
    }
})();