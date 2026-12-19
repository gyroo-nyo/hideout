export function stylePanel(el) {
  // The panel with colors and lines covers the left side, so it opens only when you ask for it.
  const style = Object.assign(document.createElement('button'), { type: 'button', className: 'ex-style', textContent: 'Style' });
  const space = el.parentElement;
  const fold = (open) => { space.classList.toggle('ex-open', open); style.setAttribute('aria-expanded', open); };
  style.onclick = () => { const open = !space.classList.contains('ex-open'); fold(open); localStorage.napkinStyle = open ? 'open' : ''; };
  fold(localStorage.napkinStyle === 'open'); space.append(style);
  return () => { style.remove(); space.classList.remove('ex-open'); };
}
