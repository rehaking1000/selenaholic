(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const root = document.documentElement;
  const gate = $("#gate");
  const au = $("#au");
  const pp = $("#pp");
  const pl = $("#pl");
  const gv = $("#gv");
  const sea = $("#sea");

  /* ---------- particles on gate ---------- */
  const canvas = $("#particles");
  let raf = 0;
  const particles = [];
  const initParticles = () => {
    if (!canvas || reduce) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    const resize = () => {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.floor(innerWidth * dpr);
      canvas.height = Math.floor(innerHeight * dpr);
      canvas.style.width = innerWidth + "px";
      canvas.style.height = innerHeight + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    addEventListener("resize", resize, { passive: true });
    const count = Math.min(110, Math.floor((innerWidth * innerHeight) / 12000));
    for (let i = 0; i < count; i++) {
      particles.push({
        x: Math.random() * innerWidth,
        y: Math.random() * innerHeight,
        r: Math.random() * 2.4 + 0.6,
        vx: (Math.random() - 0.5) * 0.32,
        vy: -Math.random() * 0.42 - 0.08,
        a: Math.random() * 0.55 + 0.18,
      });
    }
    const tick = () => {
      if (gate.classList.contains("off")) {
        cancelAnimationFrame(raf);
        return;
      }
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.y < -10) {
          p.y = innerHeight + 10;
          p.x = Math.random() * innerWidth;
        }
        if (p.x < -10) p.x = innerWidth + 10;
        if (p.x > innerWidth + 10) p.x = -10;
        ctx.beginPath();
        ctx.fillStyle = `rgba(246,213,200,${p.a})`;
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  };
  initParticles();

  /* ---------- gate video ---------- */
  if (gv && sea && !reduce) {
    gv.poster = sea.getAttribute("poster");
    gv.src = sea.getAttribute("src");
    gv.muted = true;
    gv.addEventListener("playing", () => gv.classList.add("on"), { once: true });
    const gp = gv.play();
    if (gp) gp.catch(() => gv.classList.add("on"));
  }

  /* ---------- music ---------- */
  const ui = () => {
    const on = !au.paused;
    root.classList.toggle("playing", on);
    pl.dataset.state = on ? "playing" : "paused";
    pp.setAttribute("aria-pressed", on ? "true" : "false");
    pp.setAttribute("aria-label", on ? "Müziği kapat" : "Müziği aç");
    try {
      localStorage.setItem("selena-music", on ? "on" : "off");
    } catch (_) {}
  };

  const fadeTo = (target, step = 0.05, every = 80) => {
    clearInterval(au._fade);
    au._fade = setInterval(() => {
      const next = au.volume + (target > au.volume ? step : -step);
      if ((step > 0 && next >= target) || (step < 0 && next <= target)) {
        au.volume = Math.max(0, Math.min(1, target));
        clearInterval(au._fade);
        if (target <= 0.001) {
          au.pause();
          au.volume = 0.75;
        }
        return;
      }
      au.volume = Math.max(0, Math.min(1, next));
    }, every);
  };

  const play = () => {
    try {
      au.volume = 0;
      const p = au.play();
      if (p) {
        p.then(() => fadeTo(0.75)).catch(() => {});
      }
    } catch (_) {}
  };

  const pauseSoft = () => {
    if (au.paused) return;
    fadeTo(0, 0.08, 60);
  };

  /* ---------- entrance ---------- */
  const cover = $(".cover");
  const wo = $("#wo");

  const flash = () => {
    if (!cover) return;
    const f = document.createElement("div");
    f.className = "flash";
    const r = cover.getBoundingClientRect();
    f.style.left = Math.random() * r.width - 140 + "px";
    f.style.top = r.height * (0.25 + Math.random() * 0.45) - 140 + "px";
    cover.appendChild(f);
    requestAnimationFrame(() => f.classList.add("on"));
    setTimeout(() => f.remove(), 700);
  };

  const burst = (n) => {
    for (let i = 0; i < n; i++) setTimeout(flash, i * 120 + Math.random() * 80);
    if (!wo) return;
    wo.classList.remove("on");
    void wo.offsetWidth;
    wo.classList.add("on");
  };

  const enterSite = (withSound) => {
    gate.classList.add("off");
    gate.setAttribute("aria-hidden", "true");
    document.body.classList.add("entered");
    burst(withSound ? 4 : 3);
    if (withSound) play();
    setTimeout(() => {
      try {
        gv && gv.pause();
      } catch (_) {}
    }, 1000);
    // unlock body scroll feel
    setTimeout(() => {
      try {
        localStorage.setItem("selena-entered", "1");
      } catch (_) {}
    }, 0);
  };

  $("#enter").addEventListener("click", () => enterSite(true));
  $("#silent").addEventListener("click", () => enterSite(false));

  pp.addEventListener("click", () => {
    if (au.paused) play();
    else pauseSoft();
  });
  au.addEventListener("play", ui);
  au.addEventListener("pause", ui);

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && !au.paused) {
      au._wasPlaying = true;
      au.pause();
    } else if (!document.hidden && au._wasPlaying) {
      au._wasPlaying = false;
      play();
    }
  });

  /* paparazzi ambience on hero */
  if (!reduce) {
    setInterval(() => {
      if (!document.body.classList.contains("entered")) return;
      if (scrollY < innerHeight) Math.random() < 0.35 ? burst(2 + Math.floor(Math.random() * 3)) : flash();
    }, 1600);
  }

  /* ---------- nav solid ---------- */
  const nav = $("#nav");
  const onScroll = () => nav.classList.toggle("solid", scrollY > 60);
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* ---------- reveal ---------- */
  const io = new IntersectionObserver(
    (es) =>
      es.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add("in");
          io.unobserve(e.target);
        }
      }),
    { threshold: 0.1 }
  );
  $$(".rv").forEach((el) => io.observe(el));

  /* ---------- cursor glow ---------- */
  const g = $("#glow");
  if (g) {
    addEventListener(
      "pointermove",
      (e) => {
        g.style.left = e.clientX + "px";
        g.style.top = e.clientY + "px";
      },
      { passive: true }
    );
  }

  /* tilt cards */
  $$(".sc:not(.nolink), .main").forEach((c) => {
    c.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse") return;
      const r = c.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      c.style.transform = `perspective(900px) rotateY(${x * 6}deg) rotateX(${-y * 6}deg) translateY(-4px)`;
    });
    c.addEventListener("pointerleave", () => {
      c.style.transform = "";
    });
  });

  /* ---------- sea video ---------- */
  if (sea) {
    if (reduce) sea.pause();
    else {
      const tryp = () => {
        sea.muted = true;
        const q = sea.play();
        if (q) q.catch(() => {});
      };
      tryp();
      addEventListener("pointerdown", tryp, { once: true });
    }
  }

  /* ---------- film strip ---------- */
  const film = $("#film");
  if (film) {
    const step = () => film.querySelector(".fr").getBoundingClientRect().width + 14;
    $("#prev").addEventListener("click", () => film.scrollBy({ left: -step(), behavior: "smooth" }));
    $("#next").addEventListener("click", () => film.scrollBy({ left: step(), behavior: "smooth" }));
    film.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") film.scrollBy({ left: step(), behavior: "smooth" });
      if (e.key === "ArrowLeft") film.scrollBy({ left: -step(), behavior: "smooth" });
    });
  }

  /* ---------- carousel ---------- */
  const trk = $("#trk");
  if (trk) {
    const n = trk.children.length;
    const dots = $$("#dts button");
    let i = 0;
    let t;
    const go = (k) => {
      i = (k + n) % n;
      [...trk.children].forEach((c) => {
        c.style.transform = `translateX(-${i * 100}%)`;
      });
      dots.forEach((d, j) => d.classList.toggle("on", j === i));
    };
    const auto = () => {
      clearInterval(t);
      if (!reduce) t = setInterval(() => go(i + 1), 5000);
    };
    $("#cl").onclick = () => {
      go(i - 1);
      auto();
    };
    $("#cr").onclick = () => {
      go(i + 1);
      auto();
    };
    dots.forEach((d, j) => {
      d.onclick = () => {
        go(j);
        auto();
      };
    });
    let x0 = null;
    const car = $("#car");
    car.addEventListener(
      "touchstart",
      (e) => {
        x0 = e.touches[0].clientX;
      },
      { passive: true }
    );
    car.addEventListener("touchend", (e) => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0;
      if (Math.abs(dx) > 40) {
        go(i + (dx < 0 ? 1 : -1));
        auto();
      }
      x0 = null;
    });
    go(0);
    auto();
  }

  /* ---------- sponsor tabs ---------- */
  const tabs = $$(".tabs button");
  const groups = $$("#sponsorlar [data-g]");
  tabs.forEach((b) => {
    b.onclick = () => {
      tabs.forEach((x) => x.classList.toggle("on", x === b));
      const v = b.dataset.t;
      groups.forEach((gEl) => gEl.classList.toggle("hid", v !== "all" && gEl.dataset.g !== v));
    };
  });

  /* mobile nav active state */
  const mLinks = $$(".mnav a");
  if (mLinks.length) {
    const map = mLinks.map((a) => ({ a, id: a.getAttribute("href").slice(1) }));
    const spy = () => {
      let cur = map[0];
      for (const item of map) {
        const el = document.getElementById(item.id);
        if (el && el.getBoundingClientRect().top <= innerHeight * 0.4) cur = item;
      }
      mLinks.forEach((a) => a.classList.toggle("on", a === cur.a));
    };
    addEventListener("scroll", spy, { passive: true });
    spy();
  }
})();
