export function routeMotionEnabled() {
  return document.documentElement.dataset.routeMotion !== 'off' &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
