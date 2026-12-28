(function () {
  "use strict";

  /* Pause or play all animation. The visitor's choice wins over the system setting. */
  const toggle = document.getElementById("motion");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  let choice = null;
  try { choice = localStorage.getItem("motion"); } catch { /* storage can be blocked */ }

  function setMotion(on) {
    // The dragon goes first, so the still cave is lit where it stands
    if (window.dragon && window.dragon.setMoving) window.dragon.setMoving(on);
    if (window.cave) window.cave.setMoving(on);
    document.documentElement.dataset.motion = on ? "on" : "off";
    toggle.dataset.playing = on;
    toggle.setAttribute("aria-label", on ? "Pause animation" : "Play animation");
  }
  setMotion(choice ? choice === "on" : !reduced.matches);
  toggle.hidden = !window.cave;
  toggle.addEventListener("click", () => {
    const on = toggle.dataset.playing !== "true";
    setMotion(on);
    try { localStorage.setItem("motion", on ? "on" : "off"); } catch { /* still works for this visit */ }
  });

  /* Mark the section being read in the menu */
  const links = [...document.querySelectorAll(".nav-links a")];
  const seen = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      const link = links.find((a) => a.hash === "#" + entry.target.id);
      if (!link) return;
      if (entry.isIntersecting) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    });
  }, { rootMargin: "-50% 0px -50% 0px" });
  links.forEach((a) => seen.observe(document.querySelector(a.hash)));

  const moving = () => document.documentElement.dataset.motion === "on";

  /* Glass leans toward the cursor and catches its light */
  document.querySelectorAll(".glass").forEach((panel) => {
    panel.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse") return;
      const box = panel.getBoundingClientRect(), x = (e.clientX - box.left) / box.width, y = (e.clientY - box.top) / box.height;
      panel.style.setProperty("--gx", x * 100 + "%"); panel.style.setProperty("--gy", y * 100 + "%");
      if (!moving()) return;
      const lean = Math.min(3, 1400 / box.height); // tall panels lean less
      panel.style.transform = `perspective(1400px) rotateX(${(0.5 - y) * lean}deg) rotateY(${(x - 0.5) * lean}deg)`;
    });
    panel.addEventListener("pointerleave", () => { panel.style.transform = ""; });
  });

  /* The letters of the name lift as the cursor passes */
  const letters = [...document.querySelectorAll("h1 i")];
  document.querySelector(".hero").addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse" || !moving()) return;
    letters.forEach((l) => {
      const near = Math.max(0, 1 - Math.hypot(e.clientX - l.offsetLeft - l.offsetWidth / 2, (e.clientY + scrollY - l.offsetTop - l.offsetHeight / 2) * 0.8) / 260);
      l.style.transform = near ? `translateY(${-22 * near}px) rotate(${(e.clientX < l.offsetLeft + l.offsetWidth / 2 ? 1 : -1) * 5 * near}deg)` : "";
    });
  });
  document.querySelector(".hero").addEventListener("pointerleave", () => letters.forEach((l) => { l.style.transform = ""; }));

  /* Panels rise into place once, and the numbers count up */
  const count = (el) => {
    const end = parseFloat(el.dataset.count), digits = (el.dataset.count.split(".")[1] || "").length, tail = el.dataset.tail || "", start = performance.now();
    (function tick(now) {
      const k = Math.min(1, Math.max(0, (now - start) / 1200));
      el.textContent = (end * (1 - (1 - k) ** 3)).toFixed(digits) + tail;
      if (k < 1) requestAnimationFrame(tick);
    })(start);
  };
  if (moving()) {
    const arrive = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (!e.isIntersecting) return;
      arrive.unobserve(e.target); e.target.classList.remove("waiting"); e.target.querySelectorAll("[data-count]").forEach(count);
    }), { rootMargin: "0px 0px -8% 0px" });
    document.querySelectorAll("section:not(.hero) .glass").forEach((p) => { p.classList.add("waiting"); arrive.observe(p); });
  }

  /* Copy the email address */
  const copy = document.getElementById("copy"), status = document.getElementById("copy-status");
  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(copy.dataset.email);
      status.textContent = "Copied. Paste it into your email app.";
      const box = copy.getBoundingClientRect();
      if (window.dragon && window.dragon.shout) window.dragon.shout(box.right + 120, box.top - 60);
    } catch {
      status.textContent = "Your browser blocked copying. Select the address above instead.";
    }
  });
})();
