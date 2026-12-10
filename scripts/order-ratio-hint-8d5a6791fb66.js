// Read the native range value so the hint also follows a drag before it snaps.
(() => {
  function updateHint(event) {
    const range = event.target;
    if (!(range instanceof HTMLInputElement) || range.disabled ||
        !range.matches('.ratio-track > input[type="range"][aria-valuetext$="%"]')) return;

    const track = range.parentElement;
    let hint = track.querySelector('.order-ratio-hint');
    if (!hint) {
      hint = document.createElement('span');
      hint.className = 'order-ratio-hint';
      hint.setAttribute('aria-hidden', 'true');
      track.append(hint);
    }
    hint.textContent = range.value + '%';
    hint.style.setProperty('--order-ratio-fraction', String(range.valueAsNumber / 100));
  }

  for (const event of ['pointerdown', 'focusin', 'input', 'change']) {
    document.addEventListener(event, updateHint);
  }
})();
