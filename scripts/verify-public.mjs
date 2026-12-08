#!/usr/bin/env node
/**
 * End-to-end public verification for all site_items placements.
 * Usage: node scripts/verify-public.mjs [baseUrl]
 */
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.dirname(__dirname);
const BASE = process.argv[2] || "http://127.0.0.1:8947";
const OUT = path.join("/opt/cursor/artifacts", "placement-report.json");
const SCREEN_DIR = path.join("/opt/cursor/artifacts", "placements");

const SUPABASE_URL = "https://bryttkauxlocdiefwrgz.supabase.co";
const SUPABASE_KEY = "sb_publishable_2A6nk4kN9ePnzWPLZ9LEyg_dH8_yAZd";

const legacySplit = (item) => {
  let logo = item.logo_url || null;
  let bg = item.background_image_url || null;
  const raw = String(item.image_url || "").trim();
  if (raw.startsWith("{")) {
    try {
      const packed = JSON.parse(raw);
      if (!logo) logo = packed.logo || null;
      if (!bg) bg = packed.bg || null;
    } catch (_) {}
  } else if (!logo && !bg && raw) {
    const sec = item.section;
    if (sec === "banner" || sec === "top" || sec === "ana") bg = raw;
    else logo = raw;
  }
  return { logo, bg };
};

const stripV = (u) => String(u || "").split("?")[0];

async function fetchItems() {
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/site_items?select=id,section,label,logo_url,background_image_url,image_url,is_active,updated_at&order=sort_order.asc`,
    {
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
      },
    }
  );
  if (!res.ok) throw new Error(`DB fetch failed ${res.status}`);
  return res.json();
}

async function headOk(url) {
  if (!url) return { ok: true, skipped: true };
  if (!/^https?:\/\//i.test(url) && !url.startsWith("assets/")) {
    return { ok: false, status: "invalid" };
  }
  const abs = /^https?:\/\//i.test(url) ? url.split("?")[0] : new URL(url.split("?")[0], BASE).href;
  try {
    const r = await fetch(abs, { method: "GET", redirect: "follow" });
    // Drain body so the socket is released cleanly (avoids undici pause assert).
    try {
      await r.arrayBuffer();
    } catch (_) {}
    return { ok: r.ok, status: r.status, abs };
  } catch (e) {
    return { ok: false, status: String(e.message || e), abs };
  }
}

async function main() {
  fs.mkdirSync(SCREEN_DIR, { recursive: true });
  const items = await fetchItems();
  if (items.length !== 33) {
    console.error(`Expected 33 placements, got ${items.length}`);
  }

  const browser = await chromium.launch({ headless: true });
  const report = { base: BASE, generatedAt: new Date().toISOString(), placements: [], summary: {} };

  for (const viewport of [
    { name: "desktop", width: 1280, height: 900 },
    { name: "mobile", width: 390, height: 844 },
  ]) {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    page.on("console", (msg) => {
      if (msg.type() === "error") console.error(`[console.${viewport.name}]`, msg.text());
    });
    await page.goto(BASE + "/?v=verify-" + Date.now(), { waitUntil: "networkidle", timeout: 60000 });
    // dismiss gate if present
    const silent = page.locator("#gate button, .btn-enter, button:has-text('Sessiz'), button:has-text('Sesle')").first();
    try {
      if (await silent.isVisible({ timeout: 2000 })) await silent.click({ timeout: 3000 });
    } catch (_) {}
    await page.waitForTimeout(2500);

    for (const item of items) {
      const expect = legacySplit(item);
      try {
        const loc = page.locator(`[data-slot="${item.id}"]`);
        if (await loc.count()) {
          await loc.scrollIntoViewIfNeeded({ timeout: 3000 });
          await page.waitForTimeout(150);
          await page.evaluate(async (id) => {
            const el = document.querySelector(`[data-slot="${CSS.escape(id)}"]`);
            const imgs = el ? [...el.querySelectorAll("img[data-slot-logo], img[data-slot-bg]")] : [];
            await Promise.all(
              imgs.map(
                (img) =>
                  img.complete
                    ? Promise.resolve()
                    : new Promise((res) => {
                        img.addEventListener("load", res, { once: true });
                        img.addEventListener("error", res, { once: true });
                        setTimeout(res, 2500);
                      })
              )
            );
          }, item.id);
        }
      } catch (_) {}
      const result = await page.evaluate(
        ({ id, expectLogo, expectBg, active }) => {
          const el = document.querySelector(`[data-slot="${CSS.escape(id)}"]`);
          if (!el) return { found: false };
          const logo = el.querySelector("[data-slot-logo]");
          const bg = el.querySelector("[data-slot-bg]");
          const cs = (node) => {
            if (!node) return null;
            const s = getComputedStyle(node);
            return {
              display: s.display,
              visibility: s.visibility,
              opacity: s.opacity,
              zIndex: s.zIndex,
              position: s.position,
              width: s.width,
              height: s.height,
              objectFit: s.objectFit,
            };
          };
          const logoBox = logo?.getBoundingClientRect();
          const elBox = el.getBoundingClientRect();
          // Sample center of logo for "covered by opaque overlay" heuristic via elementFromPoint
          let covered = false;
          if (logo && logoBox && logoBox.width > 0 && logoBox.height > 0) {
            const x = logoBox.left + logoBox.width / 2;
            const y = logoBox.top + logoBox.height / 2;
            const topEl = document.elementFromPoint(x, y);
            covered = Boolean(topEl && topEl !== logo && !logo.contains(topEl) && !topEl.contains?.(logo) && el.contains(topEl) === false);
            // If topEl is the card itself or a child text, still OK if logo is under text; fail only if not logo and not descendant of el with logo sibling
            if (topEl && (topEl === logo || logo.contains(topEl) || (el.contains(topEl) && topEl.tagName !== "A"))) {
              // within card
              covered = false;
            }
            // Pseudo overlays aren't in elementFromPoint; check z-index vs ::after via computed
            const logoZ = Number(getComputedStyle(logo).zIndex) || 0;
            if (logoZ > 0 && logoZ <= 1 && el.classList.contains("border-run")) covered = true;
          }
          return {
            found: true,
            hidden: el.hidden || el.getAttribute("aria-hidden") === "true",
            className: el.className,
            logoSrc: logo?.getAttribute("src") || "",
            logoHidden: logo ? logo.hidden || logo.hasAttribute("hidden") : null,
            logoComplete: logo?.complete ?? null,
            logoNatural: logo ? [logo.naturalWidth, logo.naturalHeight] : null,
            bgSrc: bg?.getAttribute("src") || "",
            bgHidden: bg ? bg.hidden || bg.hasAttribute("hidden") : null,
            logoStyle: cs(logo),
            bgStyle: cs(bg),
            box: { w: elBox.width, h: elBox.height },
            logoBox: logoBox ? { w: logoBox.width, h: logoBox.height, t: logoBox.top, l: logoBox.left } : null,
            coveredSuspect: covered,
            hasSlotLogo: el.classList.contains("has-slot-logo"),
            hasSlotBg: el.classList.contains("has-slot-bg"),
            expectLogo,
            expectBg,
            active,
          };
        },
        {
          id: item.id,
          expectLogo: expect.logo,
          expectBg: expect.bg,
          active: item.is_active,
        }
      );

      const logoStorage = expect.logo ? await headOk(expect.logo) : { ok: true, skipped: true };
      const bgStorage = expect.bg ? await headOk(expect.bg) : { ok: true, skipped: true };

      const logoSrcBase = stripV(result.logoSrc || "");
      const expectLogoBase = stripV(expect.logo || "");
      const bgSrcBase = stripV(result.bgSrc || "");
      const expectBgBase = stripV(expect.bg || "");

      const issues = [];
      if (!result.found) issues.push("DOM'da data-slot yok");
      if (result.found && item.is_active && result.hidden) issues.push("aktif olmasına rağmen hidden");
      if (result.found && !item.is_active && !result.hidden) issues.push("pasif olmasına rağmen görünür");
      if (expect.logo && result.found) {
        const okMatch =
          logoSrcBase.includes(expectLogoBase.replace(/^https?:\/\/[^/]+/, "").replace(/^\//, "")) ||
          logoSrcBase.endsWith(expectLogoBase.split("/").slice(-2).join("/")) ||
          logoSrcBase.includes(expectLogoBase.split("/").pop() || "___") ||
          (expectLogoBase.startsWith("assets/") && logoSrcBase.includes(expectLogoBase));
        if (!okMatch && expectLogoBase && !logoSrcBase.includes(path.basename(expectLogoBase.split("?")[0]))) {
          // softer: basename match
          const base = expectLogoBase.split("/").pop();
          if (!logoSrcBase.includes(base || "nope")) issues.push(`logo src DB ile uyuşmuyor (dom=${logoSrcBase.slice(0, 80)})`);
        }
        if (result.logoNatural && result.logoNatural[0] === 0) issues.push("logo naturalWidth=0 (yüklenmedi)");
        if (result.logoStyle?.display === "none") issues.push("logo display:none");
        if (Number(result.logoStyle?.opacity || 1) === 0) issues.push("logo opacity:0");
        if (result.coveredSuspect && item.section === "gold") issues.push("logo muhtemel overlay altında (z-index≤1)");
        if (item.section === "gold" && result.logoStyle && Number(result.logoStyle.zIndex) <= 1) {
          issues.push(`gold logo z-index=${result.logoStyle.zIndex} (::after=1 üstünde olmalı)`);
        }
      }
      if (expect.bg && result.found) {
        const base = expectBgBase.split("/").pop();
        if (base && !bgSrcBase.includes(base) && !result.bgHidden) {
          // bg might still apply
          if (!bgSrcBase) issues.push("bg src boş ama DB'de background var");
        }
        if (result.bgHidden && expect.bg) issues.push("bg hidden ama DB'de background_image_url var");
      }
      if (expect.logo && !logoStorage.ok) issues.push(`logo storage erişilemez (${logoStorage.status})`);
      if (expect.bg && !bgStorage.ok && /^https?:\/\//i.test(expect.bg)) {
        issues.push(`bg storage erişilemez (${bgStorage.status})`);
      }

      // Independence: logo and bg must not be identical remote URLs when both set to different roles incorrectly
      if (expect.logo && expect.bg && stripV(expect.logo) === stripV(expect.bg)) {
        issues.push("DB'de logo_url ve background_image_url aynı (bağımsızlık ihlali)");
      }

      const entry = {
        id: item.id,
        section: item.section,
        viewport: viewport.name,
        active: item.is_active,
        dbLogo: expect.logo,
        dbBg: expect.bg,
        domLogo: result.logoSrc || null,
        domBg: result.bgSrc || null,
        logoZ: result.logoStyle?.zIndex ?? null,
        bgZ: result.bgStyle?.zIndex ?? null,
        storageLogoOk: logoStorage.ok,
        storageBgOk: bgStorage.ok,
        issues,
        pass: issues.length === 0,
      };
      report.placements.push(entry);

      if (viewport.name === "desktop" && (item.section === "gold" || item.id === "banner_1" || item.id === "top_1" || item.id === "sponsor_1")) {
        try {
          const el = page.locator(`[data-slot="${item.id}"]`);
          if (await el.count()) {
            await el.scrollIntoViewIfNeeded();
            await page.waitForTimeout(200);
            await el.screenshot({ path: path.join(SCREEN_DIR, `${item.id}-${viewport.name}.png`), timeout: 5000 });
          }
        } catch (_) {}
      }
    }

    if (viewport.name === "desktop") {
      await page.locator(".cat").nth(0).scrollIntoViewIfNeeded().catch(() => {});
      // Gold section screenshot
      const gold = page.locator("text=GOLD SPONSORLAR").first();
      try {
        await gold.scrollIntoViewIfNeeded();
        await page.waitForTimeout(300);
        await page.screenshot({
          path: path.join(SCREEN_DIR, `gold-section-${viewport.name}.png`),
          fullPage: false,
        });
      } catch (_) {}
    } else {
      try {
        await page.locator("text=GOLD SPONSORLAR").first().scrollIntoViewIfNeeded();
        await page.waitForTimeout(300);
        await page.screenshot({ path: path.join(SCREEN_DIR, `gold-section-mobile.png`) });
      } catch (_) {}
    }

    await context.close();
  }

  // Image prep tests via admin page
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(BASE + "/admin/", { waitUntil: "networkidle" });
  await page.waitForFunction(() => window.__SELENA_ADMIN_TEST__?.prepareImageFile, null, { timeout: 15000 });

  const prepResults = [];
  const files = [
    { path: "/tmp/selena-img-tests/logo-red.png", role: "logo", expect: "ok" },
    { path: "/tmp/selena-img-tests/logo-transparent.png", role: "logo", expect: "ok" },
    { path: "/tmp/selena-img-tests/logo.webp", role: "logo", expect: "ok" },
    { path: "/tmp/selena-img-tests/bg.jpg", role: "bg", expect: "ok" },
    { path: "/tmp/selena-img-tests/anim.gif", role: "logo", expect: "ok" },
    { path: "/tmp/selena-img-tests/tiny.png", role: "logo", expect: "err" },
    { path: "/tmp/selena-img-tests/huge-bg.png", role: "bg", expect: "ok" },
  ];

  for (const f of files) {
    const buf = fs.readFileSync(f.path);
    const name = path.basename(f.path);
    const mime =
      name.endsWith(".png") ? "image/png" : name.endsWith(".jpg") ? "image/jpeg" : name.endsWith(".webp") ? "image/webp" : "image/gif";
    const result = await page.evaluate(
      async ({ bytes, name, mime, role }) => {
        const arr = Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0));
        const file = new File([arr], name, { type: mime });
        const meta = window.__SELENA_ADMIN_TEST__.SLOT_META.gold_1;
        try {
          const prepared = await window.__SELENA_ADMIN_TEST__.prepareImageFile(file, role, meta);
          return {
            ok: true,
            size: prepared.size,
            type: prepared.type,
            meta: prepared.__meta || null,
          };
        } catch (e) {
          return { ok: false, error: e.message || String(e) };
        }
      },
      { bytes: buf.toString("base64"), name, mime, role: f.role }
    );
    const pass = f.expect === "ok" ? result.ok : !result.ok;
    prepResults.push({ file: name, role: f.role, expect: f.expect, pass, result });
  }

  // Independence unit check
  const pack = await page.evaluate(() => {
    const p = window.__SELENA_ADMIN_TEST__.packImageUrl;
    const a = p("logoA", "bgB");
    const b = p("logoA", null);
    const c = p(null, "bgB");
    return { a: JSON.parse(a), b: JSON.parse(b), c: JSON.parse(c) };
  });
  const indepOk = pack.a.logo === "logoA" && pack.a.bg === "bgB" && pack.b.bg === null && pack.c.logo === null;

  await context.close();
  await browser.close();

  const desktop = report.placements.filter((p) => p.viewport === "desktop");
  const mobile = report.placements.filter((p) => p.viewport === "mobile");
  report.summary = {
    totalSlots: items.length,
    desktopPass: desktop.filter((p) => p.pass).length,
    desktopFail: desktop.filter((p) => !p.pass).length,
    mobilePass: mobile.filter((p) => p.pass).length,
    mobileFail: mobile.filter((p) => !p.pass).length,
    prepPass: prepResults.filter((p) => p.pass).length,
    prepFail: prepResults.filter((p) => !p.pass).length,
    independencePackOk: indepOk,
    prepResults,
  };

  fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report.summary, null, 2));
  console.log("Wrote", OUT);
  const fails = report.placements.filter((p) => !p.pass);
  if (fails.length) {
    console.log("FAILURES:");
    for (const f of fails.slice(0, 40)) {
      console.log(`- ${f.viewport} ${f.id}: ${f.issues.join("; ")}`);
    }
  }
  if (report.summary.desktopFail || report.summary.mobileFail || report.summary.prepFail || !indepOk) {
    process.exitCode = 1;
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
