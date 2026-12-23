const Onboarding = (function () {
  const STEPS = [
    {
      target: null,
      page: "anasayfa",
      icon: "👋",
      tKey: "onb1Title",
      xKey: "onb1Text",
      pos: "center",
    },
    {
      target: "#totalTL",
      page: "anasayfa",
      icon: "💰",
      tKey: "onb2Title",
      xKey: "onb2Text",
      pos: "bottom",
    },
    {
      target: "#addBtn",
      page: "anasayfa",
      icon: "➕",
      tKey: "onb3Title",
      xKey: "onb3Text",
      pos: "top",
    },
    {
      target: "#walletChips",
      page: "anasayfa",
      icon: "🏦",
      tKey: "onb4Title",
      xKey: "onb4Text",
      pos: "bottom",
    },
    {
      target: "#chart",
      page: "hareketler",
      icon: "📊",
      tKey: "onb5Title",
      xKey: "onb5Text",
      pos: "top",
    },
    {
      target: '[data-page="hesabim"]',
      page: "hesabim",
      icon: "🔔",
      tKey: "onb6Title",
      xKey: "onb6Text",
      pos: "top",
    },
    {
      target: '[data-page="anasayfa"]',
      page: "hesabim",
      icon: "🔄",
      tKey: "onb7Title",
      xKey: "onb7Text",
      pos: "top",
    },
    {
      target: null,
      page: "anasayfa",
      icon: "🎯",
      tKey: "onb8Title",
      xKey: "onb8Text",
      pos: "center",
    },
  ];
  let currentStep = 0,
    onFinish = null;
  let overlay = null,
    svg = null,
    mask = null,
    hole = null,
    tipEl = null;
  let currentTarget = null,
    currentPos = "center";
  let scrollHandler = null,
    resizeHandler = null;
  let waitTimer = null;

  function start(cb) {
    currentStep = 0;
    onFinish = cb;
    render();
  }

  function render() {
    cleanup();
    const step = STEPS[currentStep];

    // Sayfayı değiştir
    if (step.page && typeof window.nav === "function") {
      try {
        window.nav(step.page);
      } catch (e) {}
    }

    // Render + scrollIntoView tamamlansın diye bekle
    waitTimer = setTimeout(() => {
      currentTarget = step.target ? document.querySelector(step.target) : null;
      currentPos = step.pos || "center";

      if (currentTarget) {
        try {
          currentTarget.scrollIntoView({ block: "center", behavior: "auto" });
        } catch (e) {}
      }

      requestAnimationFrame(() => requestAnimationFrame(() => createOverlay()));
    }, 450);
  }

  function createOverlay() {
    const step = STEPS[currentStep];
    const isLast = currentStep === STEPS.length - 1;
    const isFirst = currentStep === 0;
    const rect = currentTarget ? currentTarget.getBoundingClientRect() : null;

    overlay = document.createElement("div");
    overlay.className = "onb-overlay";
    overlay.id = "onboardingOverlay";

    if (rect && currentPos !== "center") {
      const W = window.innerWidth,
        H = window.innerHeight;
      const svgNS = "http://www.w3.org/2000/svg";
      svg = document.createElementNS(svgNS, "svg");
      svg.setAttribute("class", "onb-svg");
      svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
      svg.setAttribute("preserveAspectRatio", "none");
      svg.style.width = "100%";
      svg.style.height = "100%";
      svg.style.position = "fixed";
      svg.style.inset = "0";

      const defs = document.createElementNS(svgNS, "defs");
      mask = document.createElementNS(svgNS, "mask");
      mask.setAttribute("id", "onbMask");

      const fr = document.createElementNS(svgNS, "rect");
      fr.setAttribute("x", "0");
      fr.setAttribute("y", "0");
      fr.setAttribute("width", W);
      fr.setAttribute("height", H);
      fr.setAttribute("fill", "white");
      mask.appendChild(fr);

      hole = document.createElementNS(svgNS, "rect");
      hole.setAttribute("x", rect.left - 8);
      hole.setAttribute("y", rect.top - 8);
      hole.setAttribute("width", rect.width + 16);
      hole.setAttribute("height", rect.height + 16);
      hole.setAttribute("rx", "16");
      hole.setAttribute("fill", "black");
      mask.appendChild(hole);

      defs.appendChild(mask);
      svg.appendChild(defs);

      const bg = document.createElementNS(svgNS, "rect");
      bg.setAttribute("x", "0");
      bg.setAttribute("y", "0");
      bg.setAttribute("width", W);
      bg.setAttribute("height", H);
      bg.setAttribute("fill", "rgba(0,0,0,0.78)");
      bg.setAttribute("mask", "url(#onbMask)");
      svg.appendChild(bg);

      overlay.appendChild(svg);
    } else {
      overlay.style.background = "rgba(0,0,0,0.78)";
    }

    tipEl = document.createElement("div");
    tipEl.className = "onb-tip";
    tipEl.innerHTML = `<button type="button" class="onb-skip" onclick="Onboarding.skip()">${t("onbSkip")}</button>
<div class="onb-tip-icon">${step.icon}</div>
<div class="onb-tip-counter">${currentStep + 1} / ${STEPS.length}</div>
<h2 class="onb-tip-title">${t(step.tKey)}</h2>
<p class="onb-tip-text">${t(step.xKey)}</p>
<div class="onb-tip-dots">${STEPS.map((_, i) => `<span class="onb-tip-dot ${i === currentStep ? "active" : ""}"></span>`).join("")}</div>
<div class="onb-tip-buttons">${!isFirst ? `<button type="button" class="onb-tip-btn onb-tip-prev" onclick="Onboarding.prev()">${t("onbPrev")}</button>` : "<div></div>"}<button type="button" class="onb-tip-btn onb-tip-next" onclick="Onboarding.next()">${isLast ? t("onbFinish") : t("onbNext")}</button></div>`;
    overlay.appendChild(tipEl);
    document.body.appendChild(overlay);

    if (currentPos === "center" || !rect) {
      tipEl.style.position = "fixed";
      tipEl.style.left = "50%";
      tipEl.style.top = "50%";
      tipEl.style.transform = "translate(-50%, -50%)";
      tipEl.style.visibility = "visible";
    } else {
      tipEl.style.position = "fixed";
      tipEl.style.visibility = "hidden";
      requestAnimationFrame(() =>
        requestAnimationFrame(() => positionTip(rect, currentPos)),
      );

      scrollHandler = () => updatePositions();
      window.addEventListener("scroll", scrollHandler, true);
      resizeHandler = () => updatePositions();
      window.addEventListener("resize", resizeHandler);
    }
  }

  function updatePositions() {
    if (!currentTarget || !hole) return;
    const rect = currentTarget.getBoundingClientRect();
    hole.setAttribute("x", rect.left - 8);
    hole.setAttribute("y", rect.top - 8);
    hole.setAttribute("width", rect.width + 16);
    hole.setAttribute("height", rect.height + 16);
    if (currentPos !== "center") positionTip(rect, currentPos);
  }

  function positionTip(rect, pos) {
    if (!tipEl) return;
    tipEl.style.transform = "none";
    tipEl.style.visibility = "hidden";

    requestAnimationFrame(() => {
      if (!tipEl) return;
      const tr = tipEl.getBoundingClientRect();
      const gap = 16;
      let left, top;

      if (pos === "bottom") {
        left = rect.left + rect.width / 2 - tr.width / 2;
        top = rect.bottom + gap;
      } else if (pos === "top") {
        left = rect.left + rect.width / 2 - tr.width / 2;
        top = rect.top - tr.height - gap;
      } else if (pos === "left") {
        left = rect.left - tr.width - gap;
        top = rect.top + rect.height / 2 - tr.height / 2;
      } else if (pos === "right") {
        left = rect.right + gap;
        top = rect.top + rect.height / 2 - tr.height / 2;
      }

      const pad = 12;
      if (left < pad) left = pad;
      if (top < pad) top = pad;
      if (left + tr.width > window.innerWidth - pad)
        left = window.innerWidth - tr.width - pad;
      if (top + tr.height > window.innerHeight - pad)
        top = window.innerHeight - tr.height - pad;

      tipEl.style.left = left + "px";
      tipEl.style.top = top + "px";
      tipEl.style.visibility = "visible";
    });
  }

  function cleanup() {
    if (waitTimer) {
      clearTimeout(waitTimer);
      waitTimer = null;
    }
    if (scrollHandler) {
      window.removeEventListener("scroll", scrollHandler, true);
      scrollHandler = null;
    }
    if (resizeHandler) {
      window.removeEventListener("resize", resizeHandler);
      resizeHandler = null;
    }
    if (overlay) {
      overlay.remove();
      overlay = null;
    }
    tipEl = null;
    svg = null;
    mask = null;
    hole = null;
    currentTarget = null;
  }

  function next() {
    if (currentStep < STEPS.length - 1) {
      currentStep++;
      render();
    } else finish(true);
  }
  function prev() {
    if (currentStep > 0) {
      currentStep--;
      render();
    }
  }
  function skip() {
    finish(false);
  }
  function finish(completed) {
    cleanup();
    if (onFinish) onFinish(completed);
  }

  return { start, next, prev, skip };
})();
