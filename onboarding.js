const Onboarding = (function () {
  const STEPS = [
    { icon: "👋", tKey: "onb1Title", xKey: "onb1Text" },
    { icon: "💰", tKey: "onb2Title", xKey: "onb2Text" },
    { icon: "➕", tKey: "onb3Title", xKey: "onb3Text" },
    { icon: "🏦", tKey: "onb4Title", xKey: "onb4Text" },
    { icon: "📊", tKey: "onb5Title", xKey: "onb5Text" },
    { icon: "🔔", tKey: "onb6Title", xKey: "onb6Text" },
    { icon: "🔄", tKey: "onb7Title", xKey: "onb7Text" },
    { icon: "🎯", tKey: "onb8Title", xKey: "onb8Text" },
  ];
  let currentStep = 0,
    onFinish = null,
    overlay = null;

  function start(cb) {
    currentStep = 0;
    onFinish = cb;
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.id = "onboardingOverlay";
      overlay.className = "onboarding-overlay";
      overlay.setAttribute("role", "dialog");
      overlay.setAttribute("aria-modal", "true");
      document.body.appendChild(overlay);
    }
    render();
  }

  function render() {
    const step = STEPS[currentStep];
    const isLast = currentStep === STEPS.length - 1;
    const isFirst = currentStep === 0;
    const dots = STEPS.map(
      (_, i) =>
        `<span class="onb-dot ${i === currentStep ? "active" : ""}"></span>`,
    ).join("");
    overlay.innerHTML = `<div class="onb-card">
<button type="button" class="onb-skip" onclick="Onboarding.skip()">${t("onbSkip")}</button>
<div class="onb-icon">${step.icon}</div>
<div class="onb-counter">${currentStep + 1} / ${STEPS.length}</div>
<h2 class="onb-title">${t(step.tKey)}</h2>
<p class="onb-text">${t(step.xKey)}</p>
<div class="onb-dots">${dots}</div>
<div class="onb-buttons">
${!isFirst ? `<button type="button" class="onb-btn onb-btn-prev" onclick="Onboarding.prev()">${t("onbPrev")}</button>` : "<div></div>"}
<button type="button" class="onb-btn onb-btn-next" onclick="Onboarding.next()">${isLast ? t("onbFinish") : t("onbNext")}</button>
</div>
</div>`;
  }

  function next() {
    if (currentStep < STEPS.length - 1) {
      currentStep++;
      render();
    } else {
      finish(true);
    }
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
    if (overlay) {
      overlay.remove();
      overlay = null;
    }
    if (onFinish) onFinish(completed);
  }

  return { start, next, prev, skip };
})();
