// 3D mock of display glasses (chunky glossy acetate, monocular display in the wearer's right lens),
// seen from behind like the wearer, with the HospitalOS display flow rendered into the lens.
// Bundled to web/glasses.js by `npm run build:web`.
import {
  ACESFilmicToneMapping, AdditiveBlending, CanvasTexture, CylinderGeometry, DirectionalLight, DoubleSide,
  ExtrudeGeometry, Group, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, PerspectiveCamera, PlaneGeometry,
  PMREMGenerator, Scene, Shape, SRGBColorSpace, Vector2, Vector3, WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

const MINT = "#B8FBEE";
const TEAL = "#1FADBE";

/* ---------- geometry ---------- */

// Polygon with each corner rounded by radius r (clamped to half the adjacent edges).
function roundedPath(path, pts, r) {
  const n = pts.length;
  const at = (i) => pts[(i + n) % n];
  for (let i = 0; i < n; i++) {
    const p = at(i), a = at(i - 1), b = at(i + 1);
    const rr = Array.isArray(r) ? r[i] : r;
    const da = p.distanceTo(a), db = p.distanceTo(b);
    const k = Math.min(rr, da / 2, db / 2);
    const p1 = p.clone().add(a.clone().sub(p).setLength(k));
    const p2 = p.clone().add(b.clone().sub(p).setLength(k));
    if (i === 0) path.moveTo(p1.x, p1.y);
    else path.lineTo(p1.x, p1.y);
    path.quadraticCurveTo(p.x, p.y, p2.x, p2.y);
  }
  path.closePath();
  return path;
}
const v = (x, y) => new Vector2(x, y);
const mirror = (pts) => pts.map((p) => v(-p.x, p.y)).reverse();

const CX = 33;
// Wearer's right lens (x > 0 when seen from behind). Wayfarer-like: wide top, outer corner highest.
const lensR = [v(CX - 22, 17.5), v(CX + 26, 22), v(CX + 23, -6), v(CX + 15, -19), v(CX, -22), v(CX - 16, -19.5), v(CX - 21.5, -2)];
const lensL = mirror(lensR);


// Right half of the front outline (wearer's right), without the two centre points.
const rimR = [v(78, 30.5), v(84, 22), v(82, 9), v(CX + 29, -4), v(CX + 22, -22), v(CX, -27.5), v(CX - 20, -24.5), v(7.5, -5), v(3, 6.5)];
const rimRadii = [10, 6, 8, 18, 14, 22, 14, 8, 5];
const outline = [v(0, 28), ...rimR, v(0, 8), ...mirror(rimR)];
const outlineRadii = [0, ...rimRadii, 4, ...[...rimRadii].reverse()];

function buildGlasses(finish) {
  const g = new Group();
  const acetate = new MeshPhysicalMaterial({
    color: finish, roughness: 0.14, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, 
  });
  const glass = new MeshPhysicalMaterial({
    color: "#d8f3f5", roughness: 0.04, metalness: 0, transparent: true, opacity: 0.14, clearcoat: 1, clearcoatRoughness: 0.02,
    envMapIntensity: 1.4, side: DoubleSide, depthWrite: false,
  });
  // Temples: thick near the hinge where the electronics sit, tapering toward the ear.
  const side = new Shape();
  roundedPath(side, [v(0, 13), v(38, 12), v(124, 6.5), v(128, 1), v(124, -2.5), v(46, -4), v(0, -8)], [2, 30, 6, 3, 6, 30, 2]);
  const dark = new MeshPhysicalMaterial({ color: "#020304", roughness: 0.05, clearcoat: 1 });

  const front = roundedPath(new Shape(), outline, outlineRadii);
  for (const lens of [lensR, lensL]) front.holes.push(roundedPath(new Shape(), lens, 12));
  g.add(new Mesh(new ExtrudeGeometry(front, { depth: 6.5, bevelEnabled: true, bevelThickness: 1.8, bevelSize: 1.6, bevelSegments: 6, curveSegments: 32 }), acetate));

  const halves = {};
  for (const s of [1, -1]) {
    const half = new Group();
    const lens = s > 0 ? lensR : lensL;
    const lensGeo = new ExtrudeGeometry(roundedPath(new Shape(), lens.map((p) => p.clone().multiplyScalar(1.02)), 12), { depth: 1, bevelEnabled: false, curveSegments: 32 });
    lensGeo.translate(0, 0, 2.8);
    half.add(new Mesh(lensGeo, glass));

    const tg = new ExtrudeGeometry(side, { depth: 5.2, bevelEnabled: true, bevelThickness: 1.2, bevelSize: 1.2, bevelSegments: 4, curveSegments: 20 });
    tg.rotateY(-Math.PI / 2);
    const temple = new Mesh(tg, acetate);
    temple.position.set(s > 0 ? 82 : -76.8, 16, 6);
    temple.rotation.y = s * 0.06;
    half.add(temple);

    // Camera on one front corner, capture LED on the other.
    const r = s > 0 ? 1.4 : 2.6;
    const c = new Mesh(new CylinderGeometry(r, r, 1, 32), dark);
    c.rotation.x = Math.PI / 2;
    c.position.set(s * 70, 21, -2.2);
    half.add(c);

    g.add(half);
    halves[s > 0 ? "right" : "left"] = half;
  }
  return { group: g, right: halves.right };
}

/* ---------- display content ---------- */

const S = 640;
const hudCanvas = document.createElement("canvas");
hudCanvas.width = hudCanvas.height = S;
const hudCtx = hudCanvas.getContext("2d");
let ctx = hudCtx;
const ease = (t) => 1 - Math.pow(1 - Math.min(Math.max(t, 0), 1), 3);
const font = (w, px, fam = "Instrument Sans") => `${w} ${px}px "${fam}", sans-serif`;

function panel(h, alpha = 1) {
  const y = (S - h) / 2;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = "rgba(184,251,238,0.07)";
  ctx.strokeStyle = "rgba(184,251,238,0.28)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(70, y, S - 140, h, 34);
  ctx.fill();
  ctx.stroke();
  return y;
}
function text(str, x, y, f, color = "#fff", align = "left") {
  ctx.font = f;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.fillText(str, x, y);
}
function meta(str, y) {
  ctx.save();
  ctx.font = font(500, 20, "Plex Mono");
  ctx.letterSpacing = "3px";
  text(str.toUpperCase(), 108, y, ctx.font, MINT);
  ctx.restore();
}
function button(label, x, y, w, primary, pressed) {
  ctx.fillStyle = pressed ? TEAL : primary ? "rgba(255,255,255,0.92)" : "rgba(255,255,255,0.14)";
  ctx.beginPath();
  ctx.roundRect(x, y, w, 64, 32);
  ctx.fill();
  if (pressed) {
    ctx.strokeStyle = "rgba(184,251,238,0.55)";
    ctx.lineWidth = 6;
    ctx.stroke();
  }
  text(label, x + w / 2, y + 41, font(500, 26), primary && !pressed ? "#06202a" : "#fff", "center");
}
function steps(y, n, grow = 1) {
  const labels = ["Sent", "Delivered", "Accepted", "Done"];
  const w = (S - 216 - 30) / 4;
  labels.forEach((l, i) => {
    const x = 108 + i * (w + 10);
    ctx.fillStyle = "rgba(255,255,255,0.2)";
    ctx.fillRect(x, y, w, 4);
    const fill = i < n - 1 ? 1 : i === n - 1 ? grow : 0;
    if (fill > 0) {
      ctx.fillStyle = MINT;
      ctx.fillRect(x, y, w * fill, 4);
    }
    ctx.save();
    ctx.font = font(500, 15, "Plex Mono");
    ctx.letterSpacing = "1.5px";
    text(l.toUpperCase(), x, y + 30, ctx.font, i < n ? "#fff" : "rgba(255,255,255,0.45)");
    ctx.restore();
  });
}

export const SCENES = [
  { label: "Home", ms: 2400, draw() {
    const y = panel(300);
    text("Aino", 108, y + 76, font(500, 40));
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    ctx.beginPath(); ctx.roundRect(S - 220, y + 44, 112, 42, 21); ctx.fill();
    ctx.fillStyle = MINT; ctx.beginPath(); ctx.arc(S - 196, y + 65, 6, 0, 7); ctx.fill();
    text("FREE", S - 180, y + 73, font(500, 18, "Plex Mono"));
    [["Requests", "0"], ["Messages", "2"], ["Ask assistant", "voice"]].forEach(([a, b], i) => {
      const yy = y + 120 + i * 58;
      ctx.fillStyle = "rgba(255,255,255,0.12)"; ctx.fillRect(108, yy, S - 216, 2);
      text(a, 108, yy + 40, font(400, 26));
      text(b, S - 108, yy + 40, font(500, 20, "Plex Mono"), "rgba(255,255,255,0.6)", "right");
    });
  } },
  { label: "Listen", ms: 3200, draw(t) {
    const y = panel(240);
    ctx.fillStyle = "rgba(31,173,190,0.25)"; ctx.beginPath(); ctx.arc(140, y + 70, 30 + 4 * Math.sin(t / 180), 0, 7); ctx.fill();
    ctx.fillStyle = MINT; ctx.beginPath(); ctx.arc(140, y + 70, 11, 0, 7); ctx.fill();
    for (let i = 0; i < 18; i++) {
      const h = 10 + 34 * Math.abs(Math.sin(t / 160 + i * 0.9) * Math.cos(t / 410 + i * 0.4));
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.beginPath(); ctx.roundRect(196 + i * 17, y + 70 - h / 2, 7, h, 3.5); ctx.fill();
    }
    const said = "Two nurses to room 12";
    const n = Math.floor(Math.max(0, t - 450) / 65);
    ctx.font = font(500, 40);
    const shown = said.slice(0, n);
    const split = shown.length > 13 ? shown.lastIndexOf(" ", 13) : -1;
    const l1 = split > 0 ? shown.slice(0, split) : shown, l2 = split > 0 ? shown.slice(split + 1) : "";
    text(l1, 108, y + 160, ctx.font);
    text(l2, 108, y + 210, ctx.font);
    if (Math.floor(t / 400) % 2 === 0) {
      const w = ctx.measureText(l2 || l1).width;
      ctx.fillStyle = MINT; ctx.fillRect(110 + w, l2 ? y + 178 : y + 128, 3, 38);
    }
  } },
  { label: "Review", ms: 2800, draw(t) {
    const y = panel(312);
    meta("Room 12 · Demo Patient A", y + 62);
    text("Send to Ben", 108, y + 118, font(500, 40));
    text("and Sara?", 108, y + 166, font(500, 40));
    text("Free, and assigned to this patient.", 108, y + 208, font(400, 23), "rgba(255,255,255,0.7)");
    const pressed = t > 1800;
    button("Send", 108, y + 232, 200, true, pressed);
    button("Edit", 322, y + 232, 210, false, false);
  } },
  { label: "Delivered", ms: 2500, draw(t) {
    const y = panel(280);
    meta("Room 12", y + 62);
    text("Received by", 108, y + 118, font(500, 40));
    text("Ben and Sara", 108, y + 166, font(500, 40));
    text("Waiting for someone to accept.", 108, y + 206, font(400, 23), "rgba(255,255,255,0.7)");
    steps(y + 236, 2, ease(t / 700));
  } },
  { label: "Accepted", ms: 2700, draw(t) {
    const y = panel(280);
    meta("Room 12 · 14:02", y + 62);
    text("Ben and Sara", 108, y + 118, font(500, 40));
    text("are coming", 108, y + 166, font(500, 40));
    text("Both accepted.", 108, y + 206, font(400, 23), "rgba(255,255,255,0.7)");
    steps(y + 236, 3, ease(t / 700));
  } },
  { label: "Capture", ms: 3200, draw(t) {
    const y = panel(330);
    meta("Capture · Demo Patient A", y + 62);
    const bx = 108, by = y + 92, bw = S - 216, bh = 160, c = 34;
    ctx.strokeStyle = MINT; ctx.lineWidth = 4; ctx.lineCap = "round";
    for (const [x, yy, dx, dy] of [[bx, by, 1, 1], [bx + bw, by, -1, 1], [bx, by + bh, 1, -1], [bx + bw, by + bh, -1, -1]]) {
      ctx.beginPath(); ctx.moveTo(x, yy + dy * c); ctx.lineTo(x, yy); ctx.lineTo(x + dx * c, yy); ctx.stroke();
    }
    text("128 / 82", S / 2, by + 102, font(400, 62), "rgba(255,255,255,0.28)", "center");
    const sy = by + 14 + (bh - 28) * (0.5 - 0.5 * Math.cos(t / 420));
    const grad = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    grad.addColorStop(0, "rgba(184,251,238,0)"); grad.addColorStop(0.5, MINT); grad.addColorStop(1, "rgba(184,251,238,0)");
    ctx.fillStyle = grad; ctx.fillRect(bx + 20, sy, bw - 40, 2.5);
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = t > 800 + i * 750 ? MINT : "rgba(255,255,255,0.2)";
      ctx.beginPath(); ctx.roundRect(108 + i * 44, y + 290, 34, 7, 3.5); ctx.fill();
    }
    ctx.save(); ctx.font = font(500, 18, "Plex Mono"); ctx.letterSpacing = "2px";
    text("HOLD STEADY", S - 108, y + 299, ctx.font, "rgba(255,255,255,0.7)", "right"); ctx.restore();
  } },
  { label: "Confirm", ms: 3000, draw(t) {
    const y = panel(330);
    meta("Demo Patient A · 78", y + 62);
    text("128", 108, y + 150, font(400, 82));
    ctx.font = font(400, 82); const w1 = ctx.measureText("128").width;
    text("/", 108 + w1 + 6, y + 150, font(300, 58), "rgba(255,255,255,0.45)");
    text("82", 108 + w1 + 36, y + 150, font(400, 82));
    ctx.font = font(400, 82); const w2 = ctx.measureText("82").width;
    text("mmHg", 108 + w1 + 44 + w2, y + 150, font(400, 22), "rgba(255,255,255,0.6)");
    text("Pulse 74 bpm · captured 14:03", 108, y + 198, font(400, 23), "rgba(255,255,255,0.7)");
    button("Confirm", 108, y + 236, 200, true, t > 2000);
    button("Retry", 322, y + 236, 210, false, false);
  } },
  { label: "Done", ms: 3000, draw(t) {
    const y = panel(310);
    const k = ease((t - 200) / 600);
    ctx.strokeStyle = MINT; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(140, y + 74, 32, 0, 7); ctx.stroke();
    ctx.lineWidth = 5; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath(); ctx.moveTo(126, y + 75);
    if (k < 0.4) ctx.lineTo(126 + 10 * (k / 0.4), y + 75 + 10 * (k / 0.4));
    else { ctx.lineTo(136, y + 85); ctx.lineTo(136 + 20 * ((k - 0.4) / 0.6), y + 85 - 22 * ((k - 0.4) / 0.6)); }
    ctx.stroke();
    text("Task complete", 108, y + 166, font(500, 40));
    text("Confirmed by Ben. Reading", 108, y + 206, font(400, 23), "rgba(255,255,255,0.7)");
    text("attached, saved locally.", 108, y + 236, font(400, 23), "rgba(255,255,255,0.7)");
    steps(y + 262, 4, 1);
  } },
];

// Draw one scene at time t into any 640x640 2D context (used by the flat step-by-step panel too).
export function drawScene(target, i, t, alpha = 1) {
  ctx = target;
  ctx.clearRect(0, 0, S, S);
  ctx.save();
  ctx.globalAlpha = alpha;
  SCENES[i].draw(t);
  ctx.restore();
  ctx = hudCtx;
}

/* ---------- mount ---------- */

export function mount(host, { onScene, finish = "#0d0e10" } = {}) {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  host.append(renderer.domElement);

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
  scene.environmentIntensity = 0.45;
  const rim = new DirectionalLight(TEAL, 2.2);
  rim.position.set(-120, 160, -80);
  scene.add(rim);
  const key = new DirectionalLight("#ffffff", 0.6);
  key.position.set(150, 120, 220);
  scene.add(key);

  const { group: glasses, right } = buildGlasses(finish);
  scene.add(glasses);

  const tex = new CanvasTexture(hudCanvas);
  tex.colorSpace = SRGBColorSpace;
  const hud = new Mesh(
    new PlaneGeometry(38, 38),
    new MeshBasicMaterial({ map: tex, transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false }),
  );
  // Virtual image sits just past the lens, a little below and outward of its centre.
  hud.position.set(CX + 2, -1.5, 1.2);
  right.add(hud);

  const camera = new PerspectiveCamera(28, 1, 1, 2000);
  const from = { pos: new Vector3(-30, 70, 330), look: new Vector3(0, -2, 20) };
  const to = { pos: new Vector3(58, 16, 235), look: new Vector3(14, -6, 0) };
  const pos = new Vector3(), look = new Vector3();
  const mouse = new Vector2(), smooth = new Vector2();
  addEventListener("pointermove", (e) => mouse.set(e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5));

  function resize() {
    const w = host.clientWidth, h = host.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Keep the lens framed on narrow screens.
    camera.fov = w / h < 1 ? 40 : 28;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(host);
  resize();

  let idx = -1, sceneStart = 0, start = performance.now(), running = false, raf = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const intro = ease((now - start - 200) / 2600);
    smooth.lerp(mouse, 0.05);
    pos.lerpVectors(from.pos, to.pos, intro).add(new Vector3(-smooth.x * 26, smooth.y * 16, 0));
    look.lerpVectors(from.look, to.look, intro);
    camera.position.copy(pos);
    camera.lookAt(look);
    glasses.rotation.z = Math.sin(now / 2400) * 0.008;
    glasses.position.y = Math.sin(now / 1900) * 0.6;

    if (intro > 0.55) {
      if (idx < 0 || now - sceneStart > SCENES[idx].ms) {
        idx = (idx + 1) % SCENES.length;
        sceneStart = now;
        onScene?.(idx, SCENES[idx]);
      }
      const t = now - sceneStart;
      const sc = SCENES[idx];
      const fade = Math.min(ease(t / 380), ease((sc.ms - t) / 300));
      drawScene(hudCtx, idx, t, fade);
      tex.needsUpdate = true;
    }
    renderer.render(scene, camera);
  }
  const play = () => { if (!running) { running = true; raf = requestAnimationFrame(frame); } };
  const pause = () => { running = false; cancelAnimationFrame(raf); };
  new IntersectionObserver(([e]) => (e.isIntersecting ? play() : pause())).observe(host);
  document.addEventListener("visibilitychange", () => (document.hidden ? pause() : play()));
  return { play, pause };
}
