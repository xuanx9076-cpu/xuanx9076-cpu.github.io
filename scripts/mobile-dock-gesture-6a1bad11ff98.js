// Keep ordinary taps and keyboard activation on the original section links.
(() => {
  let gesture;
  let suppressedNav;
  let settleTimer;
  let settlingNav;

  function clearSettling() {
    clearTimeout(settleTimer);
    settlingNav?.removeAttribute('data-lens');
    settlingNav = null;
  }

  function finish(commit) {
    if (!gesture) return;
    const { nav, target, id, timer, dragging, links: gestureLinks } = gesture;
    gesture = null;
    clearTimeout(timer);
    if (!dragging) return;
    if (nav.hasPointerCapture(id)) nav.releasePointerCapture(id);
    suppressedNav = nav;
    target.removeAttribute('data-preview');
    for (const link of gestureLinks) {
      link.style.removeProperty('--optical-scale');
      link.style.removeProperty('--optical-offset');
    }
    nav.style.removeProperty('--lens-stretch');
    if (commit && nav.isConnected) {
      nav.style.setProperty('--lens-x', target.offsetLeft + 'px');
      nav.dataset.lens = 'settling';
      settlingNav = nav;
      settleTimer = setTimeout(clearSettling, 300);
      target.click();
    } else {
      nav.removeAttribute('data-lens');
    }
  }

  function move(x) {
    const g = gesture;
    const center = Math.min(g.centers.at(-1), Math.max(g.centers[0], x - g.startX + g.origin));
    g.nav.style.setProperty('--lens-x', (center - g.width / 2) + 'px');
    const step = Math.abs(center - (g.lastCenter ?? center));
    g.lastCenter = center;
    g.nav.style.setProperty('--lens-stretch', String(1.12 + Math.min(step / g.width, .08)));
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
    suppressedNav = null;
    finish(false);
    clearSettling();
    const link = e.target.closest?.('.app-mobile-nav a[href^="#"]');
    if (!link || e.button !== 0 || !matchMedia('(max-width: 920px)').matches) return;
    const nav = link.parentElement;
    const links = Array.from(nav.querySelectorAll('a'));
    const centers = links.map(a => a.offsetLeft + a.offsetWidth / 2);
    const g = gesture = { nav, links, centers, origin: centers[links.indexOf(link)],
      width: link.offsetWidth, startX: e.clientX, startY: e.clientY,
      target: link, id: e.pointerId, dragging: false };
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

  document.addEventListener('pointermove', e => {
    if (gesture?.id !== e.pointerId) return;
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

// A neutral optical map leaves the center clear. Only the curved outer rim bends the scene.
(() => {
  if (!/Chrom(?:e|ium)\//.test(navigator.userAgent) || !CSS.supports('backdrop-filter', 'url(#lens)')) return;
  const svgNS = 'http://www.w3.org/2000/svg';
  const media = matchMedia('(max-width: 920px)');
  let dock, svg, generation = 0;

  function element(tag, attrs) {
    const node = document.createElementNS(svgNS, tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
    return node;
  }

  async function paint() {
    const token = ++generation;
    if (!dock) return;
    const w = dock.offsetWidth, h = dock.offsetHeight;
    if (Math.min(w,h) < 32) return;
    const radius = h / 2, rim = Math.min(8, radius / 3);
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    const map = ctx.createImageData(w,h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = x + .5 - Math.max(radius, Math.min(w-radius,x+.5));
        const dy = y + .5 - radius;
        const distance = Math.hypot(dx,dy);
        const edge = Math.max(0, 1 - Math.abs(radius-distance)/rim) ** 2.6;
        const weight = distance ? 126 * edge / distance : 0;
        const i = (y*w+x)*4;
        map.data[i] = 128 - dx*weight;
        map.data[i+1] = 128 - dy*weight;
        map.data[i+2] = 128; map.data[i+3] = 255;
      }
    }
    ctx.putImageData(map,0,0);
    const image = new Image();
    image.src = canvas.toDataURL();
    try { await image.decode(); } catch { return; }
    if (generation !== token || !dock?.isConnected) return;
    const filter = element('filter',{id:'trade-dock-rim-'+token,x:0,y:0,width:'100%',height:'100%','color-interpolation-filters':'sRGB'});
    filter.append(element('feImage',{href:image.src,width:w,height:h,preserveAspectRatio:'none',result:'rim'}));
    filter.append(element('feDisplacementMap',{in:'SourceGraphic',in2:'rim',scale:rim*1.6,xChannelSelector:'R',yChannelSelector:'G'}));
    if (!svg) {
      svg = element('svg', {width:0,height:0,'aria-hidden':'true',focusable:'false'});
      svg.style.position = 'absolute';
      document.body.append(svg);
    }
    svg.replaceChildren(filter);
    dock.style.setProperty('--dock-refraction','url(#'+filter.id+')');
  }

  const sizes = new ResizeObserver(paint);
  function bind() {
    if (dock?.isConnected && media.matches) return;
    const next = media.matches ? document.querySelector('.app-mobile-nav') : null;
    if (dock === next) return;
    generation++;
    sizes.disconnect();
    dock?.style.removeProperty('--dock-refraction');
    dock = next;
    if (dock) sizes.observe(dock);
    else { svg?.remove(); svg = null; }
  }
  let frame = 0;
  function schedule() {
    if (frame || !media.matches || dock?.isConnected) return;
    frame = requestAnimationFrame(() => { frame = 0; bind(); });
  }
  new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true});
  media.addEventListener('change',bind);
  bind();
})();
