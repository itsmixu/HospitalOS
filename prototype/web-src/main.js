import { loop, drawScene, SCENES } from "./scenes.js";

const $ = (s) => document.querySelector(s);
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

const CAPTIONS = [
  "Free or busy at a glance. Requests and messages one tap away.",
  "Speech is transcribed on the glasses. Nothing sends yet.",
  "The ward server picks free colleagues assigned to this patient.",
  "Their glasses received it. Not yet a promise to come.",
  "Acceptance is explicit, and by name.",
  "The camera reads a few frames of one supported monitor, then stops.",
  "The nurse confirms every value. Uncertain digits mean Retry.",
  "Completion is confirmed by the responder, never inferred.",
];

await document.fonts.ready;

/* Hero: the interface plays in the lens of the product photo */
function onScene(i, sc) {
  $("#stepNum").textContent = `${String(i + 1).padStart(2, "0")} / ${String(SCENES.length).padStart(2, "0")}`;
  const cap = $("#stepCard");
  cap.classList.remove("swap");
  void cap.offsetWidth;
  cap.classList.add("swap");
  $("#stepName").textContent = sc.label;
  $("#stepText").textContent = CAPTIONS[i];
}
if (reduced) drawScene($("#hud").getContext("2d"), 4, SCENES[4].ms - 1);
else loop($("#hud"), onScene);

/* How it works: scroll-driven display */
const flat = $("#flat");
const fctx = flat.getContext("2d");
const steps = [...document.querySelectorAll(".scrolly-step")];
let active = 0, since = performance.now();
const show = (i) => {
  if (i === active) return;
  active = i;
  since = performance.now();
  steps.forEach((s, n) => s.classList.toggle("on", n === i));
  $("#flatLabel").textContent = steps[i].dataset.label;
};
steps[0].classList.add("on");
const io = new IntersectionObserver(
  (entries) => entries.forEach((e) => e.isIntersecting && show(steps.indexOf(e.target))),
  { rootMargin: "-45% 0px -45% 0px" },
);
steps.forEach((s) => io.observe(s));
steps.forEach((s, n) => s.addEventListener("click", () => show(n)));

let flatVisible = false;
new IntersectionObserver(([e]) => (flatVisible = e.isIntersecting)).observe(flat);
(function loop(now) {
  requestAnimationFrame(loop);
  if (!flatVisible) return;
  const sceneIdx = +steps[active].dataset.scene;
  const ms = SCENES[sceneIdx].ms;
  const t = reduced ? ms - 1 : Math.min(now - since, ms - 1);
  drawScene(fctx, sceneIdx, t, Math.min(1, (now - since) / 300));
})(performance.now());

/* chrome */
const nav = $(".nav");
const onScroll = () => nav.classList.toggle("scrolled", scrollY > 8);
addEventListener("scroll", onScroll, { passive: true });
onScroll();

const reveal = new IntersectionObserver(
  (entries) => entries.forEach((e) => e.isIntersecting && (e.target.classList.add("in"), reveal.unobserve(e.target))),
  { rootMargin: "0px 0px -10% 0px" },
);
document.querySelectorAll("[data-reveal]").forEach((el) => reveal.observe(el));
