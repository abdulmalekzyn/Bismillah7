'use strict';
/* ===== pinch zoom for a scrollable box (page images, PDF) ===== */
const Zoom = {
  attach(box, target, onChange) {
    let scale = 1, d0 = 0, s0 = 1;
    const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const set = (s, cx, cy) => {
      s = Math.max(1, Math.min(5, s));
      const r = box.getBoundingClientRect();
      cx = cx == null ? r.width / 2 : cx - r.left; cy = cy == null ? r.height / 2 : cy - r.top;
      const sx = Math.abs(box.scrollLeft), fx = (sx + cx) / scale, fy = (box.scrollTop + cy) / scale;
      target.style.width = s * 100 + '%'; scale = s;
      const nx = fx * s - cx, rtl = getComputedStyle(box).direction === 'rtl';
      box.scrollLeft = rtl ? -nx : nx; box.scrollTop = fy * s - cy;
    };
    box.addEventListener('touchstart', e => { if (e.touches.length === 2) { d0 = dist(e.touches); s0 = scale; } }, { passive: true });
    box.addEventListener('touchmove', e => {
      if (e.touches.length !== 2 || !d0) return;
      e.preventDefault();
      set(s0 * dist(e.touches) / d0, (e.touches[0].clientX + e.touches[1].clientX) / 2, (e.touches[0].clientY + e.touches[1].clientY) / 2);
    }, { passive: false });
    box.addEventListener('touchend', e => { if (d0 && e.touches.length < 2) { d0 = 0; if (onChange) onChange(scale); } }, { passive: true });
    let lastTap = 0;
    box.addEventListener('click', e => { // double tap toggles zoom
      const n = Date.now();
      if (n - lastTap < 320) { set(scale > 1.2 ? 1 : 2.2, e.clientX, e.clientY); if (onChange) onChange(scale); lastTap = 0; } else lastTap = n;
    });
    return { get scale() { return scale; }, step(f) { set(scale * f); if (onChange) onChange(scale); } };
  },
};
