/**
 * Synthetic training frames for the vision service: plays rounds on the practice table in Microsoft Edge,
 * screenshots the felt each time a new card is turned face up, and records every face-up card's engine
 * label and box. Output: PNG frames plus manifest.json in the format `hackjack_vision.dataset` reads.
 *
 *   npm run web                                    # in another terminal: the table at http://localhost:3000
 *   npm run capture -- --rounds 50 --out ../../services/vision/data/synthetic
 *
 * Uses the Edge already installed on Windows through playwright-core, so no browser download is needed.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium, type Page } from 'playwright-core';
import { frameLabels, type FrameLabels, type Rect } from '../lib/labels';

const args = process.argv.slice(2);
const option = (name: string, fallback: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1]! : fallback;
};
const url = option('url', 'http://localhost:3000');
const rounds = Number(option('rounds', '20'));
const out = resolve(option('out', '../../services/vision/data/synthetic'));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// In-page code is passed as source text: tsx adds a `__name` helper to named functions, which the page lacks.
const READ_CARDS = `(() => {
  const rect = (el) => { const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; };
  return {
    frame: rect(document.querySelector('.felt')),
    cards: [...document.querySelectorAll('.felt [data-card]')].map((el) => ({ code: el.dataset.card, rect: rect(el) })),
  };
})()`;

const FAST_SPEED = `(() => {
  const select = document.querySelector('#speed');
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(select, 'fast');
  select.dispatchEvent(new Event('change', { bubbles: true }));
})()`;

interface ManifestEntry extends FrameLabels {
  image: string;
}

async function faceUpCount(page: Page): Promise<number> {
  return page.locator('.felt [data-card]').count();
}

async function capture(page: Page, index: number): Promise<ManifestEntry> {
  const image = `frame-${String(index).padStart(5, '0')}.png`;
  const felt = page.locator('.felt');
  await felt.screenshot({ path: resolve(out, image) });
  const { frame, cards } = (await page.evaluate(READ_CARDS)) as { frame: Rect; cards: { code: string; rect: Rect }[] };
  return { image, ...frameLabels(cards, frame) };
}

/** Click the first enabled button matching the selector, if there is one. */
async function press(page: Page, selector: string): Promise<boolean> {
  const button = page.locator(`${selector}:not([disabled])`).first();
  if ((await button.count()) === 0) return false;
  await button.click();
  return true;
}

async function main(): Promise<void> {
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  // Reduced motion turns off the deal and chip animations, so every box is where the card finally sits.
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
  await page.goto(url);
  await page.locator('.felt').waitFor();
  await page.evaluate(FAST_SPEED);

  const manifest: ManifestEntry[] = [];
  for (let round = 0; round < rounds; round++) {
    await page.locator('.deal-btn').click();
    let captured = -1;
    for (let step = 0; step < 200; step++) {
      await sleep(220);
      const shown = await faceUpCount(page);
      if (shown !== captured && shown > 0) {
        manifest.push(await capture(page, manifest.length + 1));
        captured = shown;
      }
      if ((await page.locator('.deal-btn:not([disabled])').count()) > 0) break; // round over: betting is back
      if (await press(page, 'button:has-text("No insurance")')) continue;
      await press(page, '.btn-suggested');
    }
    process.stdout.write(`\rround ${round + 1}/${rounds} · ${manifest.length} frames`);
  }
  writeFileSync(resolve(out, 'manifest.json'), `${JSON.stringify(manifest, null, 1)}\n`);
  await browser.close();
  console.log(`\nWrote ${manifest.length} frames and manifest.json to ${out}`);
}

await main();
