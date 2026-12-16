// Scripted loop of the glasses display flow. Static content only, no network.
const hud = document.getElementById("hud");
const rail = [...document.querySelectorAll("#rail li")];
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

const steps = (n) =>
  `<div class="c-steps">${["Sent", "Delivered", "Accepted", "Done"].map((s, i) => `<span class="${i < n ? "on" : ""}">${s}</span>`).join("")}</div>`;
const check = `<div class="c-check"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" stroke-linecap="round" stroke-linejoin="round"/></svg></div>`;

// rail: index into the step rail, or -1. at: timed actions within the scene.
const scenes = [
  {
    rail: -1, ms: 2200,
    html: `<div class="c-home-head"><p class="c-title">Aino</p><span class="c-pill"><i></i>Free</span></div>
      <ul class="c-list"><li><span>Requests</span><span>0</span></li><li><span>Messages</span><span>2</span></li><li><span>Ask assistant</span><span>voice</span></li></ul>`,
  },
  {
    rail: 0, ms: 3000,
    html: `<div class="c-mic"><span class="c-mic-dot"></span><div class="c-bars">${"<i></i>".repeat(14)}</div></div>
      <p class="c-typed" data-type="Two nurses to room 12"></p>`,
  },
  {
    rail: 1, ms: 2600,
    html: `<p class="c-meta">Room 12 · Demo Patient A</p><p class="c-title">Send to Ben and Sara?</p>
      <p class="c-body">Free, and assigned to this patient.</p>
      <div class="c-actions"><span class="c-btn pri" data-press="1700">Send</span><span class="c-btn">Edit</span></div>`,
  },
  {
    rail: 2, ms: 2300,
    html: `<p class="c-meta">Room 12</p><p class="c-title">Received by Ben and Sara</p>
      <p class="c-body">Waiting for someone to accept.</p>${steps(2)}`,
  },
  {
    rail: 3, ms: 2600,
    html: `<p class="c-meta">Room 12 · 14:02</p><p class="c-title">Ben and Sara are coming</p>
      <p class="c-body">Both accepted.</p>${steps(3)}`,
  },
  {
    rail: 4, ms: 3000,
    html: `<p class="c-meta">Capture · Demo Patient A</p>
      <div class="c-aim"><b></b><b></b><b></b><b></b><span class="ghost">128 / 82</span><span class="scan"></span></div>
      <div class="c-frames"><i data-on="700"></i><i data-on="1400"></i><i data-on="2100"></i><span>Hold steady</span></div>`,
  },
  {
    rail: 5, ms: 2800,
    html: `<p class="c-meta">Demo Patient A · 78</p>
      <p class="c-reading"><b>128<small>/</small>82</b><em>mmHg</em></p>
      <p class="c-body">Pulse 74 bpm · captured 14:03</p>
      <div class="c-actions"><span class="c-btn pri" data-press="1900">Confirm</span><span class="c-btn">Retry</span></div>`,
  },
  {
    rail: 6, ms: 3000,
    html: `${check}<p class="c-title">Task complete</p><p class="c-body">Confirmed by Ben. Reading attached, saved locally.</p>${steps(4)}`,
  },
];

let i = 0;
let timers = [];
let running = false;
let current = null;

function show(scene) {
  const card = document.createElement("div");
  card.className = "card";
  card.innerHTML = scene.html;
  hud.append(card);
  requestAnimationFrame(() => requestAnimationFrame(() => card.classList.add("show")));
  if (current) {
    const old = current;
    old.classList.replace("show", "hide");
    setTimeout(() => old.remove(), 600);
  }
  current = card;

  rail.forEach((li, n) => {
    li.classList.toggle("done", scene.rail > n);
    li.classList.remove("on");
  });
  if (scene.rail >= 0) {
    const li = rail[scene.rail];
    li.style.setProperty("--d", `${scene.ms}ms`);
    void li.offsetWidth;
    li.classList.add("on");
  }

  const typed = card.querySelector("[data-type]");
  if (typed) {
    const text = typed.dataset.type;
    for (let c = 1; c <= text.length; c++) timers.push(setTimeout(() => (typed.textContent = text.slice(0, c)), 500 + c * 60));
  }
  card.querySelectorAll("[data-press]").forEach((b) => timers.push(setTimeout(() => b.classList.add("press"), +b.dataset.press)));
  card.querySelectorAll("[data-on]").forEach((f) => timers.push(setTimeout(() => f.classList.add("on"), +f.dataset.on)));
}

function next() {
  show(scenes[i]);
  timers.push(setTimeout(next, scenes[i].ms));
  i = (i + 1) % scenes.length;
}

function play() {
  if (running) return;
  running = true;
  next();
}
function pause() {
  running = false;
  timers.forEach(clearTimeout);
  timers = [];
}

if (reduced) show(scenes[4]);
else {
  const fig = document.querySelector(".glasses");
  new IntersectionObserver(([e]) => (e.isIntersecting && !document.hidden ? play() : pause())).observe(fig);
  document.addEventListener("visibilitychange", () => (document.hidden ? pause() : play()));

  // Slight parallax: frame and display drift against the scene behind them.
  const frame = fig.querySelector(".frame");
  const display = fig.querySelector(".hud");
  addEventListener("pointermove", (e) => {
    const x = e.clientX / innerWidth - 0.5;
    const y = e.clientY / innerHeight - 0.5;
    frame.style.transform = `translate(${x * -14}px, ${y * -10}px)`;
    display.style.transform = `translate(${x * -8}px, ${y * -6}px)`;
  });
}

/* page chrome */
const nav = document.querySelector(".nav");
const onScroll = () => nav.classList.toggle("scrolled", scrollY > 8);
addEventListener("scroll", onScroll, { passive: true });
onScroll();

const reveal = new IntersectionObserver(
  (entries) => entries.forEach((e) => e.isIntersecting && (e.target.classList.add("in"), reveal.unobserve(e.target))),
  { rootMargin: "0px 0px -8% 0px" },
);
document.querySelectorAll(".sec-head, .cols-3, .steps, .privacy, .about, .disclaimer").forEach((el) => {
  el.classList.add("reveal");
  reveal.observe(el);
});
