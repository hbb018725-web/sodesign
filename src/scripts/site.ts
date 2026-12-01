// 全站脚本：进场、图片淡入、页头状态。保持极轻。

// 1. 进场：元素进入视口时加 is-in，只触发一次
const reveal = () => {
  const els = document.querySelectorAll<HTMLElement>('[data-reveal]:not(.is-in)');
  if (!('IntersectionObserver' in window)) {
    els.forEach((el) => el.classList.add('is-in'));
    return;
  }
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (e.isIntersecting) {
          e.target.classList.add('is-in');
          io.unobserve(e.target);
        }
      }
    },
    { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
  );
  els.forEach((el) => io.observe(el));
};

// 2. 图片：加载完成后淡入（低清预览图作为背景先占位）
const fadeImages = () => {
  document.querySelectorAll<HTMLImageElement>('.pic img').forEach((img) => {
    const done = () => img.classList.add('is-loaded');
    if (img.complete && img.naturalWidth) done();
    else {
      img.addEventListener('load', done, { once: true });
      img.addEventListener('error', done, { once: true });
    }
  });
};

// 3. 页头：滚动后出现底色；向下滚时收起，向上滚时出现
const header = () => {
  const el = document.querySelector<HTMLElement>('[data-header]');
  if (!el) return;
  let last = window.scrollY;
  let ticking = false;
  const update = () => {
    const y = window.scrollY;
    el.classList.toggle('is-scrolled', y > 8);
    const down = y > last && y > 240;
    el.classList.toggle('is-hidden', down && !el.contains(document.activeElement));
    last = y;
    ticking = false;
  };
  window.addEventListener('scroll', () => {
    if (!ticking) { requestAnimationFrame(update); ticking = true; }
  }, { passive: true });
  update();
};

(window as unknown as { __sodesign: boolean }).__sodesign = true;
reveal();
fadeImages();
header();
