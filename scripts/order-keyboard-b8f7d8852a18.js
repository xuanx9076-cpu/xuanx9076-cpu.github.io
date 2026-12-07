// Mobile WebViews may resize either the layout viewport or just the visual viewport.
(() => {
  const viewport = window.visualViewport;
  const mobile = matchMedia('(max-width: 920px)');
  const root = document.documentElement;
  const height = () => viewport?.height ?? innerHeight;
  let restingHeight = height();
  let width = innerWidth;
  let frame = 0;

  function update() {
    frame = 0;
    const field = document.activeElement;
    const editing = mobile.matches && field instanceof HTMLInputElement &&
      field.matches('#order input[inputmode="decimal"]');
    if (width !== innerWidth) {
      width = innerWidth;
      restingHeight = height();
    }
    if (!editing) {
      root.removeAttribute('data-order-keyboard');
      restingHeight = height();
      return;
    }
    if (viewport && Math.abs(viewport.scale - 1) > 0.02) return;
    const open = restingHeight - height() > 100;
    root.toggleAttribute('data-order-keyboard', open);
    if (!open) return;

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
  document.addEventListener('focusin', schedule);
  document.addEventListener('focusout', schedule);
  window.addEventListener('resize', schedule);
  viewport?.addEventListener('resize', schedule);
  viewport?.addEventListener('scroll', schedule);
  window.addEventListener('pageshow', schedule);
})();
