// HospitalOS display screens drawn into a 640x640 2D canvas: the right-lens HUD shown over the
// product photo in the hero and in the step-by-step panel.
const MINT = "#B8FBEE";
const TEAL = "#1FADBE";

/* ---------- display content ---------- */

const S = 640;
let ctx;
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
}

// Loop all scenes in a canvas; calls onScene when a new one starts. Pauses while off screen.
export function loop(canvas, onScene) {
  const c = canvas.getContext("2d");
  let idx = -1, start = 0, raf = 0, running = false;
  const frame = (now) => {
    raf = requestAnimationFrame(frame);
    if (idx < 0 || now - start > SCENES[idx].ms) {
      idx = (idx + 1) % SCENES.length;
      start = now;
      onScene?.(idx, SCENES[idx]);
    }
    const t = now - start, ms = SCENES[idx].ms;
    drawScene(c, idx, t, Math.min(ease(t / 380), ease((ms - t) / 300)));
  };
  const play = () => { if (!running) { running = true; raf = requestAnimationFrame(frame); } };
  const pause = () => { running = false; cancelAnimationFrame(raf); };
  new IntersectionObserver(([e]) => (e.isIntersecting && !document.hidden ? play() : pause())).observe(canvas);
  document.addEventListener("visibilitychange", () => (document.hidden ? pause() : play()));
}


