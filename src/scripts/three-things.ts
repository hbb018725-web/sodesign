export function watchThings(section: HTMLElement) {
  if (!('IntersectionObserver' in window)) return;
  const items = [...section.querySelectorAll('li')];
  const touch = matchMedia('(hover: none)').matches;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let near: IntersectionObserver | undefined;
  let width = innerWidth, height = innerHeight;

  // 未接管或失去上下文时，保留原来屏幕中央 40% 的触屏行为。
  function fallback(on: boolean) {
    if (!touch) return;
    near?.disconnect();
    near = undefined;
    if (!on) {
      items.forEach(el => el.classList.remove('is-near'));
      return;
    }
    const m = Math.round(innerHeight * .3);
    near = new IntersectionObserver(entries => {
      for (const e of entries) e.target.classList.toggle('is-near', e.isIntersecting);
    }, { rootMargin: `-${m}px 0px -${m}px 0px` });
    items.forEach(el => near!.observe(el));
  }
  fallback(true);
  if (touch) addEventListener('resize', () => {
    if (innerWidth === width && Math.abs(innerHeight - height) <= 80) return;
    width = innerWidth;
    height = innerHeight;
    if (near) fallback(true);
  });

  if (reduce.matches) return;
  const load = new IntersectionObserver(entries => {
    if (!entries.some(e => e.isIntersecting)) return;
    load.disconnect();
    if (!reduce.matches) import('../lib/stage3d/cards').then(({ mount }) => {
      if (!reduce.matches) mount(section, fallback);
    }).catch(() => fallback(true));
  }, { rootMargin: '400px 0px' });
  load.observe(section);
}
