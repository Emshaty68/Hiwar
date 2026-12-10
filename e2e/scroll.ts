import type { Locator, Page } from '@playwright/test';

/**
 * Scrolls up the way a mouse wheel does: 100 px notches, one per frame. A single big wheel event
 * can lose a race with use-stick-to-bottom's follow animation on a busy machine: a scroll event
 * from the animation's last frame is handled after the wheel, reads as "scrolling down" and puts
 * the thread back on the bottom. A real wheel sends several events, and so does this.
 */
export async function scrollUpByWheel(page: Page, scroller: Locator, pixels: number) {
  await scroller.hover();
  for (let moved = 0; moved < pixels; moved += 100) {
    await page.mouse.wheel(0, -Math.min(100, pixels - moved));
    await scroller.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
  }
}
