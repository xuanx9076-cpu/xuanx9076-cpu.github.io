// Keep ordinary taps and keyboard activation on the original section links.
(() => {
  let gesture;
  let suppressedNav;
  let settleTimer;
  let settlingNav;

  function clearSettling() {
    clearTimeout(settleTimer);
    settlingNav?.removeAttribute('data-lens');
    settlingNav?.style.removeProperty('--lens-x');
    settlingNav = null;
  }

  function finish(commit) {
    if (!gesture) return;
    const { nav, source, target, id, timer, dragging, links } = gesture;
    gesture = null;
    clearTimeout(timer);
    source.removeAttribute('data-section-pressed');
    nav.style.removeProperty('--dock-pressed-index');
    if (!dragging) {
      if (!commit) suppressedNav = nav;
      return;
    }
    if (nav.hasPointerCapture(id)) nav.releasePointerCapture(id);
    suppressedNav = nav;
    target.removeAttribute('data-preview');
    for (const link of links) {
      link.style.removeProperty('--optical-scale');
      link.style.removeProperty('--optical-offset');
    }
    nav.style.removeProperty('--lens-stretch');
    nav.removeAttribute('data-lens-dragging');
    if (commit && nav.isConnected) {
      nav.style.setProperty('--lens-x', target.offsetLeft + 'px');
      nav.dataset.lens = 'settling';
      settlingNav = nav;
      settleTimer = setTimeout(clearSettling, 300);
      target.click();
    } else {
      nav.removeAttribute('data-lens');
      nav.style.removeProperty('--lens-x');
    }
  }

  function move(x) {
    const g = gesture;
    if (Math.abs(x - g.startX) >= 8) g.nav.dataset.lensDragging = '';
    const center = Math.min(g.centers.at(-1), Math.max(g.centers[0], x - g.startX + g.origin));
    g.nav.style.setProperty('--lens-x', (center - g.width / 2) + 'px');
    const step = Math.abs(center - (g.lastCenter ?? center));
    g.lastCenter = center;
    g.nav.style.setProperty('--lens-stretch', String(1.14 + Math.min(step / g.width, .06)));
    for (const [index, link] of g.links.entries()) {
      const distance = g.centers[index] - center;
      const weight = Math.max(0, 1 - Math.abs(distance) / (g.width * .9));
      link.style.setProperty('--optical-scale', String(1 + .18 * weight));
      link.style.setProperty('--optical-offset', (distance * .15 * weight) + 'px');
    }
    const next = g.links[g.centers.reduce((best, v, i, a) =>
      Math.abs(v - center) < Math.abs(a[best] - center) ? i : best, 0)];
    if (g.target !== next) g.target.removeAttribute('data-preview');
    g.target = next;
    next.setAttribute('data-preview', '');
  }

  document.addEventListener('pointerdown', e => {
    if (!e.isPrimary) { finish(false); return; }
    finish(false);
    suppressedNav = null;
    clearSettling();
    const link = e.target.closest?.('.app-mobile-nav > a[href^="#"]');
    if (!link || e.button !== 0) return;
    const nav = link.parentElement;
    const links = Array.from(nav.querySelectorAll(':scope > a'));
    const index = links.indexOf(link);
    const centers = links.map(a => a.offsetLeft + a.offsetWidth / 2);
    const g = gesture = { nav, bounds: nav.getBoundingClientRect(), links, centers, origin: centers[index],
      width: link.offsetWidth, startX: e.clientX, startY: e.clientY,
      source: link, target: link, id: e.pointerId, dragging: false };
    nav.style.setProperty('--dock-pressed-index', String(index));
    link.dataset.sectionPressed = '';
    g.timer = setTimeout(() => lift(g, g.startX), 240);
  });

  function lift(g, x) {
    clearTimeout(g.timer);
    if (!g.nav.isConnected) { finish(false); return; }
    g.nav.setPointerCapture(g.id);
    g.dragging = true;
    move(x);
    g.nav.dataset.lens = 'held';
  }

  function outsideDock(e) {
    const {left, right, top, bottom} = gesture.bounds;
    return e.clientX < left || e.clientX > right || e.clientY < top || e.clientY > bottom;
  }

  document.addEventListener('pointermove', e => {
    if (gesture?.id !== e.pointerId) return;
    if (outsideDock(e)) { finish(false); return; }
    if (gesture.dragging) move(e.clientX);
    else {
      const dx = Math.abs(e.clientX - gesture.startX);
      const dy = Math.abs(e.clientY - gesture.startY);
      if (dx >= 8 && dx > dy * 1.4) lift(gesture, e.clientX);
      else if (dy > 10) finish(false);
    }
  });
  document.addEventListener('pointerup', e => {
    if (gesture?.id !== e.pointerId) return;
    if (outsideDock(e)) { finish(false); return; }
    if (gesture.dragging) move(e.clientX);
    finish(true);
  });
  for (const name of ['pointercancel', 'lostpointercapture']) {
    document.addEventListener(name, e => {
      if (gesture?.id === e.pointerId && (name !== 'lostpointercapture' || e.target === gesture.nav)) finish(false);
    });
  }
  window.addEventListener('blur', () => finish(false));
  document.addEventListener('contextmenu', e => {
    if (gesture && gesture.nav.contains(e.target)) e.preventDefault();
  });
  document.addEventListener('click', e => {
    if (e.isTrusted && e.detail && suppressedNav?.contains(e.target)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      suppressedNav = null;
    }
  }, true);
})();
