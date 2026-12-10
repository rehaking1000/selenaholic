import { chromium } from "playwright";
import fs from "node:fs";

const BASE = process.env.TEST_BASE || "http://127.0.0.1:8947";
const out = [];
const note = (id, status, detail) => {
  out.push({ id, status, detail });
  console.log(`${status.padEnd(10)} ${id} — ${detail}`);
};

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(`${BASE}/?v=cms-v2`, { waitUntil: "networkidle", timeout: 60000 });
try {
  const btn = page.locator("#gate button").first();
  if (await btn.isVisible({ timeout: 3000 })) await btn.click();
} catch {}
await page.waitForTimeout(2500);

const wall = await page.evaluate(() => {
  const mount = document.getElementById("cms-wall");
  const sections = [...(mount?.querySelectorAll(".cms-sec") || [])];
  const imageOnly = [...(mount?.querySelectorAll(".cms-card--image-only") || [])];
  const first = imageOnly[0];
  const img = first?.querySelector("img");
  const overlays = first ? first.querySelectorAll(".cms-card__title,.cms-card__btn,.cms-card__logo,.cms-card__overlay").length : -1;
  return {
    hasMount: Boolean(mount),
    sectionCount: sections.length,
    imageOnlyCount: imageOnly.length,
    firstHasOverlayChrome: overlays,
    firstObjectFit: img ? getComputedStyle(img).objectFit : null,
    firstNatural: img ? { w: img.naturalWidth, h: img.naturalHeight } : null,
  };
});

if (wall.hasMount && wall.sectionCount >= 5) note("T-render-sections", "PASS", `${wall.sectionCount} sections rendered`);
else note("T-render-sections", "FAIL", JSON.stringify(wall));

if (wall.imageOnlyCount >= 1 && wall.firstHasOverlayChrome === 0 && wall.firstObjectFit === "contain") {
  note("T-banner-image-only", "PASS", "main banner image-only, contain, no overlays");
} else {
  note("T-banner-image-only", "FAIL", JSON.stringify(wall));
}

await page.screenshot({ path: "/opt/cursor/artifacts/cms-wall-desktop.png", fullPage: false });

// model ops in page context
const model = await page.evaluate(() => {
  const CMS = window.SelenaCMS;
  const doc = CMS.normalizeDoc(window.__SELENA_CMS_SEED__);
  const gold = doc.sections.find((s) => s.key === "gold");
  const before = gold.items.length;
  gold.items.push(CMS.defaultItem({ name: "Test Gold Extra", visible: true }));
  const afterAdd = gold.items.length;
  const id = gold.items[gold.items.length - 1].id;
  const banner = doc.sections.find((s) => s.key === "banner");
  CMS.moveItem(doc, id, banner.id);
  const moved = banner.items.some((it) => it.id === id) && !gold.items.some((it) => it.id === id);
  CMS.reorderSection(doc, gold.id, -1);
  const dup = CMS.normalizeSection({ ...CMS.clone(gold), id: CMS.uid("sec"), name: "Dup", items: [] });
  doc.sections.push(dup);
  doc.sections = doc.sections.filter((s) => s.id !== dup.id);
  return { before, afterAdd, moved, sections: doc.sections.length };
});
if (model.afterAdd === model.before + 1 && model.moved) note("T-model-add-move", "PASS", JSON.stringify(model));
else note("T-model-add-move", "FAIL", JSON.stringify(model));

const widths = [320, 375, 390, 430, 768, 1024, 1440, 1920];
for (const w of widths) {
  await page.setViewportSize({ width: w, height: 900 });
  await page.waitForTimeout(400);
  const check = await page.evaluate(() => {
    const mount = document.getElementById("cms-wall");
    const overflow = document.documentElement.scrollWidth > document.documentElement.clientWidth + 2;
    const cards = mount?.querySelectorAll(".cms-card").length || 0;
    return { overflow, cards };
  });
  if (!check.overflow && check.cards > 0) note(`T-responsive-${w}`, "PASS", `${check.cards} cards, no h-scroll`);
  else note(`T-responsive-${w}`, "FAIL", JSON.stringify(check));
}

await page.setViewportSize({ width: 390, height: 844 });
await page.locator("#cms-wall").scrollIntoViewIfNeeded();
await page.screenshot({ path: "/opt/cursor/artifacts/cms-wall-mobile.png" });

await page.goto(`${BASE}/admin/`, { waitUntil: "domcontentloaded" });
const admin = await page.evaluate(() => ({
  createSection: Boolean(document.getElementById("btn-create-section")),
  addSponsor: Boolean(document.getElementById("btn-add-item")),
  publish: Boolean(document.getElementById("btn-publish")),
  preview: Boolean(document.querySelector('[data-tab="preview"]')),
  logout: Boolean(document.getElementById("logout-btn")),
}));
if (admin.createSection && admin.addSponsor && admin.publish && admin.preview && admin.logout) {
  note("T-admin-controls-present", "PASS", "create/add/publish/preview/logout present");
} else note("T-admin-controls-present", "FAIL", JSON.stringify(admin));

note("T-admin-auth-writes", "NOT TESTED", "No admin password in environment");

fs.writeFileSync("/opt/cursor/artifacts/cms-v2-test-results.json", JSON.stringify({ wall, model, admin, out }, null, 2));
await browser.close();
const fails = out.filter((x) => x.status === "FAIL");
console.log(`\nSummary ${out.length} checks, ${fails.length} FAIL`);
if (fails.length) process.exit(1);
