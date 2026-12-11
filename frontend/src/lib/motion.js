// Small helpers for the diary animations. Everything is skipped when the user prefers reduced motion.

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const EASE_OUT = 'cubic-bezier(.22, 1, .36, 1)';

// Snapshot of the on-screen position of every element that matches the selector, keyed by data-flip-id.
export function measure(root, selector) {
  const rects = new Map();
  if (!root) return rects;
  root.querySelectorAll(selector).forEach((el) => rects.set(el.dataset.flipId, el.getBoundingClientRect()));
  return rects;
}

// FLIP: animate every element from the position recorded in `before` to where it is now.
// A running animation is cancelled first, so a new move always starts from the current state.
export function playFlip(root, selector, before, duration = 380) {
  if (!root || prefersReducedMotion()) return;
  root.querySelectorAll(selector).forEach((el) => {
    const first = before.get(el.dataset.flipId);
    if (!first) return;
    const last = el.getBoundingClientRect();
    const dx = first.left - last.left;
    const dy = first.top - last.top;
    if (!dx && !dy) return;
    el.getAnimations().forEach((a) => a.cancel());
    el.animate(
      [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }],
      { duration, easing: EASE_OUT }
    );
  });
}

// Collapses an element to zero height, then resolves.
export function collapse(el, duration = 260) {
  if (!el || prefersReducedMotion()) return Promise.resolve();
  const h = el.offsetHeight;
  el.style.overflow = 'hidden';
  return el
    .animate(
      [
        { height: `${h}px`, opacity: 1 },
        { height: '0px', opacity: 0, paddingTop: '0px', paddingBottom: '0px', marginTop: '0px', marginBottom: '0px' }
      ],
      { duration, easing: EASE_OUT, fill: 'forwards' }
    )
    .finished.catch(() => {});
}

// Opposite of collapse: grows an element from zero height to its natural height.
export function expand(el, duration = 300) {
  if (!el || prefersReducedMotion()) return;
  const h = el.offsetHeight;
  el.style.overflow = 'hidden';
  el.animate(
    [
      { height: '0px', opacity: 0, paddingTop: '0px', paddingBottom: '0px' },
      { height: `${h}px`, opacity: 1 }
    ],
    { duration, easing: EASE_OUT }
  ).finished.then(() => { el.style.overflow = ''; }, () => {});
}
