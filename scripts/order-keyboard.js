// Mobile WebViews may resize either the layout viewport or just the visual viewport.
(() => {
  const viewport = window.visualViewport;
  const mobile = matchMedia('(max-width: 920px)');
  const root = document.documentElement;
  const height = () => viewport?.height ?? innerHeight;
  let restingHeight = height();
  let width = innerWidth;
  let frame = 0;
  let anchor = null;
  let keyboardOpen = false;

  function rememberPosition(event) {
    if (!mobile.matches || keyboardOpen || !event.target.matches?.('#order input[inputmode="decimal"]')) return;
    if (event.type === 'focusin' && anchor?.input === event.target) return;
    let container = document.scrollingElement;
    for (let el = event.target.parentElement; el && el !== document.body; el = el.parentElement) {
      if (/auto|scroll/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 1) {
        container = el;
        break;
      }
    }
    anchor = {input: event.target, container, position: container.scrollTop};
  }

  function update() {
    frame = 0;
    const field = document.activeElement;
    const editing = mobile.matches && field instanceof HTMLInputElement &&
      field.matches('#order input[inputmode="decimal"]');
    if (width !== innerWidth) {
      width = innerWidth;
      restingHeight = height();
      keyboardOpen = false;
      anchor = null;
    }
    if (keyboardOpen && restingHeight - height() <= 100) {
      if (anchor && anchor.input.isConnected && (!location.hash || location.hash === '#order')) {
        const section = anchor.input.closest('#order');
        const header = section.closest('.trade-app')?.querySelector('.market-strip-summary');
        const entry = anchor.container.scrollTop + section.getBoundingClientRect().top -
          (header?.getBoundingClientRect().bottom ?? 0);
        anchor.container.scrollTo({top: Math.max(anchor.position, entry), behavior: 'instant'});
      }
      keyboardOpen = false;
      anchor = null;
    }
    if (!editing) {
      root.removeAttribute('data-order-keyboard');
      if (!keyboardOpen) restingHeight = height();
      return;
    }
    if (viewport && Math.abs(viewport.scale - 1) > 0.02) return;
    const open = restingHeight - height() > 100;
    root.toggleAttribute('data-order-keyboard', open);
    if (!open) return;
    keyboardOpen = true;

    const top = viewport?.offsetTop ?? 0;
    const bottom = top + height() - 12;
    const app = field.closest('.trade-app');
    const headerBottom = Math.max(top, ...['.topbar', '.market-strip-summary'].map(
      selector => app?.querySelector(selector)?.getBoundingClientRect().bottom ?? top
    ));
    const rect = field.getBoundingClientRect();
    const upper = Math.min(headerBottom + 12, bottom - rect.height);
    const delta = rect.bottom > bottom ? rect.bottom - bottom : Math.min(0, rect.top - upper);
    if (Math.abs(delta) < 1) return;
    let scroller = document.scrollingElement;
    for (let el = field.parentElement; el && el !== document.body; el = el.parentElement) {
      if (/auto|scroll/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 1) {
        scroller = el;
        break;
      }
    }
    scroller?.scrollBy({top: delta, behavior: 'instant'});
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(update);
  }
  document.addEventListener('pointerdown', rememberPosition, true);
  document.addEventListener('focusin', rememberPosition);
  document.addEventListener('focusin', schedule);
  document.addEventListener('focusout', schedule);
  window.addEventListener('resize', schedule);
  viewport?.addEventListener('resize', schedule);
  viewport?.addEventListener('scroll', schedule);
  window.addEventListener('pageshow', schedule);
})();

// The positions list above a linked order form can grow after its data arrives.
(() => {
  const narrow = matchMedia('(max-width: 320px)');
  let observer;
  function stop() {
    observer?.disconnect();
  }
  function watch() {
    stop();
    if (!narrow.matches || location.hash !== '#order') return;
    const order = document.querySelector('.trade-app #order');
    const positions = order?.closest('.trade-app')?.querySelector('#positions');
    if (!positions) return;
    observer = new ResizeObserver(() => {
      if (location.hash === '#order' && narrow.matches) {
        order.scrollIntoView({block: 'start', behavior: 'instant'});
      } else {
        stop();
      }
    });
    observer.observe(positions);
  }
  for (const event of ['pointerdown', 'wheel', 'keydown', 'pagehide']) {
    window.addEventListener(event, stop, {capture: true, passive: true});
  }
  document.addEventListener('click', event => {
    if (event.target.closest?.('.trade-mobile-nav a[href="#order"]')) requestAnimationFrame(watch);
  });
  window.addEventListener('hashchange', watch);
  window.addEventListener('pageshow', watch);
  watch();
})();
