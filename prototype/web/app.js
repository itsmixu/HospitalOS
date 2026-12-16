// Live ward client: same {id,type,payload} WebSocket protocol as the glasses and the dev browser.
const $ = (id) => document.getElementById(id);

function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "text") el.textContent = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c);
  return el;
}

/* ---------- page chrome ---------- */

const nav = document.querySelector(".nav");
const onScroll = () => nav.classList.toggle("scrolled", scrollY > 8);
addEventListener("scroll", onScroll, { passive: true });
onScroll();

const reveal = new IntersectionObserver(
  (entries) => entries.forEach((e) => e.isIntersecting && (e.target.classList.add("in"), reveal.unobserve(e.target))),
  { rootMargin: "0px 0px -8% 0px" },
);
document.querySelectorAll(".sec-head, .cols-3, .flow, .flow-label, .privacy, .about, .disclaimer, .console").forEach((el) => {
  el.classList.add("reveal");
  reveal.observe(el);
});

/* ---------- ward state ---------- */

const STEPS = ["sent", "delivered", "accepted", "completed"];
let staffList = [];
let who = null;
let ws = null;
let state = null;
let lastReply = null;
let initial = true;
let lensView = "home";
const acked = new Set();
const dismissed = new Set();
const prevStatus = new Map();
let flashTimer;

function flash(text, err = false) {
  const f = $("flash");
  f.textContent = text;
  f.classList.toggle("err", err);
  clearTimeout(flashTimer);
  if (text) flashTimer = setTimeout(() => (f.textContent = ""), 5000);
}

function cmd(type, payload) {
  if (ws?.readyState !== 1) return flash("Not connected. Nothing was sent.", true);
  ws.send(JSON.stringify({ id: crypto.randomUUID(), type, payload }));
}

const name = (id) => staffList.find((s) => s.id === id)?.name ?? state?.staff.find((s) => s.id === id)?.name ?? id;
const isObserver = () => who === "observer";
const roomOf = (t) => t.room ?? state?.patients.find((p) => p.id === t.patientId)?.room ?? "?";
const key = (t) => `${t.id}:${t.status}`;

function setConn(kind, text) {
  $("connDot").className = "conn-dot " + kind;
  $("connText").textContent = text;
  $("reconnect").hidden = kind !== "off";
}

function connect(id) {
  if (ws) {
    ws.onclose = null;
    ws.close();
  }
  who = id;
  state = null;
  lastReply = null;
  initial = true;
  lensView = "home";
  acked.clear();
  dismissed.clear();
  prevStatus.clear();
  flash("");
  renderSignin();
  const url = new URL(location.href);
  url.searchParams.set("as", id);
  history.replaceState(null, "", url);
  const other = id === "aino" ? "ben" : "aino";
  $("openOther").href = `/?as=${other}#demo`;
  $("openOtherLabel").textContent = `Open as ${name(other)}`;
  setConn("", "Connecting…");
  renderLens();

  const sock = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`);
  ws = sock;
  sock.onopen = () => sock.send(JSON.stringify({ type: "auth", token: `${id}-demo` }));
  sock.onclose = () => {
    if (ws !== sock) return;
    setConn("off", "Disconnected. Requests are not replayed.");
  };
  sock.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.type === "error") return flash(m.message, true);
    if (m.type === "assistant.reply") {
      lastReply = { ...m.payload, at: Date.now() };
      setTimeout(renderLens, 8200);
      return renderLens();
    }
    if (m.type !== "snapshot") return;
    state = m.payload;
    $("payload").textContent = JSON.stringify(m, null, 2);
    setConn("live", "Live · synthetic data");
    onSnapshot();
  };
}

function onSnapshot() {
  const me = state.me.id;
  // Delivery = this client received it, which is what a glasses client acknowledges.
  for (const t of state.tasks)
    if (t.to === me && t.status === "sent" && !acked.has(t.id)) {
      acked.add(t.id);
      cmd("message.delivered", { taskId: t.id });
    }
  if (initial) {
    for (const t of state.tasks) if (["completed", "cancelled"].includes(t.status)) dismissed.add(key(t));
    initial = false;
  }
  render();
  for (const t of state.tasks) prevStatus.set(t.id, t.status);
}

/* ---------- glasses lens ---------- */

function lensCard(meta, title, body, actions = [], extra) {
  return h(
    "div",
    { class: "lens-card" },
    meta && h("p", { class: "l-meta", text: meta }),
    title && h("p", { class: "l-title", text: title }),
    body && h("p", { class: "l-body", text: body }),
    extra,
    actions.length > 0 &&
      h(
        "div",
        { class: "l-actions" },
        actions.map(([label, fn, primary]) => h("button", { class: "l-btn" + (primary ? " l-btn-primary" : ""), onclick: fn, text: label })),
      ),
  );
}

function steps(status) {
  const n = STEPS.indexOf(status);
  return h(
    "ol",
    { class: "l-steps l-steps-live" },
    ["Sent", "Delivered", "Accepted", "Done"].map((s, i) => h("li", { class: i <= n ? "on" : "", text: s })),
  );
}

function lensContent() {
  if (!who) return lensCard("Glasses", "Not signed in", "Pick a nurse above to see their right-lens display.");
  if (!state) return lensCard("Glasses", "Connecting…", "Joining the shared ward.");
  const me = state.me.id;
  const home = () => {
    lensView = "home";
    renderLens();
  };

  if (lastReply && Date.now() - lastReply.at < 8000)
    return lensCard("Heard", `"${lastReply.heard}"`, lastReply.say, [["OK", () => ((lastReply = null), renderLens()), true]]);

  if (isObserver()) {
    const open = state.tasks.filter((t) => !["completed", "cancelled"].includes(t.status)).slice(-4).reverse();
    return h(
      "div",
      { class: "lens-card l-home" },
      h("p", { class: "l-meta", text: "Ward overview" }),
      h("p", { class: "l-title", text: open.length ? `${open.length} open request${open.length > 1 ? "s" : ""}` : "No open requests" }),
      h("p", { class: "l-body", text: "Rooms and status only. No patient details reach this view." }),
      open.length > 0 &&
        h("ul", { class: "l-list l-list-gap" }, open.map((t) => h("li", {}, h("span", { text: `Room ${roomOf(t)}` }), h("span", { text: t.status })))),
    );
  }

  const incoming = state.tasks.filter((t) => t.to === me && ["sent", "delivered"].includes(t.status)).at(-1);
  if (incoming)
    return lensCard(`Request · Room ${roomOf(incoming)}`, `${name(incoming.from)} needs help`, incoming.summary ?? "Assistance", [
      ["Accept", () => cmd("help.response", { taskId: incoming.id, accept: true }), true],
      ["Decline", () => cmd("help.response", { taskId: incoming.id, accept: false })],
    ]);

  const unread = state.messages.filter((m) => m.to === me && m.status === "sent").at(-1);
  if (unread)
    return lensCard(`Message · ${unread.at.slice(11, 16)}`, name(unread.from), unread.text, [
      ["Mark read", () => cmd("msg.read", { messageId: unread.id }), true],
    ]);

  const helping = state.tasks.filter((t) => t.to === me && t.status === "accepted" && !dismissed.has(key(t))).at(-1);
  if (helping)
    return lensCard(`Room ${roomOf(helping)}`, `Helping ${name(helping.from)}`, helping.summary ?? "Assistance", [
      ["Done", () => cmd("help.complete", { taskId: helping.id }), true],
      ["Later", () => (dismissed.add(key(helping)), renderLens())],
    ]);

  const out = state.tasks.filter((t) => t.from === me && !dismissed.has(key(t))).at(-1);
  if (out) {
    const to = name(out.to);
    const title = {
      sent: `Sent to ${to}`,
      delivered: `Received by ${to}`,
      accepted: `${to} is coming`,
      completed: `Done by ${to}`,
      cancelled: `Not accepted by ${to}`,
    }[out.status];
    const body = {
      sent: "Waiting for their glasses to receive it.",
      delivered: "Waiting for them to accept.",
      accepted: "Accepted. They will mark it done.",
      completed: "Confirmed by the responder.",
      cancelled: "Declined or cancelled. Ask someone else.",
    }[out.status];
    const actions = [];
    if (["sent", "delivered"].includes(out.status)) actions.push(["Cancel", () => cmd("help.cancel", { taskId: out.id })]);
    actions.push([out.status === "completed" || out.status === "cancelled" ? "OK" : "Home", () => (dismissed.add(key(out)), renderLens()), true]);
    return lensCard(`Room ${roomOf(out)}`, title, body, actions.reverse(), out.status !== "cancelled" && steps(out.status));
  }

  if (lensView === "requests") {
    const mine = state.tasks.filter((t) => (t.from === me || t.to === me) && !["completed", "cancelled"].includes(t.status)).slice(-4).reverse();
    return lensCard(
      "Requests",
      mine.length ? null : "No open requests",
      null,
      [["Back", home, true]],
      mine.length > 0 &&
        h("ul", { class: "l-list" }, mine.map((t) => h("li", {}, h("span", { text: `${t.from === me ? "To " + name(t.to) : "From " + name(t.from)} · ${roomOf(t)}` }), h("span", { text: t.status })))),
    );
  }

  const status = state.me.status;
  const open = state.tasks.filter((t) => (t.from === me || t.to === me) && !["completed", "cancelled"].includes(t.status)).length;
  const msgs = state.messages.filter((m) => m.to === me).length;
  return h(
    "div",
    { class: "lens-card l-home" },
    h(
      "div",
      { class: "l-home-head" },
      h("p", { class: "l-title", text: state.me.name }),
      h(
        "button",
        { class: "l-pill" + (status === "busy" ? " busy" : ""), onclick: () => cmd("presence.update", { status: status === "free" ? "busy" : "free" }), "aria-label": "Toggle availability" },
        h("i"),
        status ?? "—",
      ),
    ),
    h(
      "ul",
      { class: "l-list" },
      h("li", { class: "tap" + (open ? " hot" : ""), onclick: () => ((lensView = "requests"), renderLens()) }, h("span", { text: "Requests" }), h("span", { text: String(open) })),
      h("li", {}, h("span", { text: "Messages" }), h("span", { text: String(msgs) })),
      h("li", {}, h("span", { text: "Ask assistant" }), h("span", { text: "voice" })),
    ),
  );
}

function renderLens() {
  $("lens").replaceChildren(lensContent());
  $("lensCaption").textContent = !who ? "Glasses view" : isObserver() ? "Ward overview screen" : `${name(who)}'s glasses · right lens`;
}

/* ---------- dashboard ---------- */

function renderSignin() {
  $("signin").replaceChildren(
    ...staffList.map((s) =>
      h("button", { role: "radio", "aria-checked": String(s.id === who), onclick: () => s.id !== who && connect(s.id), text: s.id === "observer" ? "Overview" : s.name }),
    ),
  );
}

function fill(select, items, keep = true) {
  const old = select.value;
  select.replaceChildren(...items.map(([v, label]) => new Option(label, v)));
  if (keep && items.some(([v]) => v === old)) select.value = old;
}

function taskRow(t) {
  const me = state.me.id;
  const actions = [];
  if (t.to === me && ["sent", "delivered"].includes(t.status)) {
    actions.push(["Accept", () => cmd("help.response", { taskId: t.id, accept: true }), true]);
    actions.push(["Decline", () => cmd("help.response", { taskId: t.id, accept: false })]);
  }
  if (t.to === me && t.status === "accepted") actions.push(["Mark done", () => cmd("help.complete", { taskId: t.id }), true]);
  if (t.from === me && ["sent", "delivered"].includes(t.status)) actions.push(["Cancel", () => cmd("help.cancel", { taskId: t.id })]);
  const n = STEPS.indexOf(t.status);
  const changed = prevStatus.has(t.id) ? prevStatus.get(t.id) !== t.status : !initial && prevStatus.size > 0;
  const people = isObserver() ? "" : ` · ${t.from === me ? "You" : name(t.from)} → ${t.to === me ? "you" : name(t.to)}`;
  return h(
    "li",
    { class: "task" + (changed ? " fresh" : "") },
    h(
      "div",
      { class: "task-main" },
      h("p", { class: "task-title" }, t.summary ?? "Assistance request", t.status === "cancelled" && h("span", { class: "status-x", text: "Cancelled" })),
      h("p", { class: "task-meta", text: `Room ${roomOf(t)}${people}` }),
      h(
        "div",
        { class: "pipe" + (t.status === "cancelled" ? " cancelled" : "") },
        ["Sent", "Delivered", "Accepted", "Done"].map((s, i) => h("span", { class: i <= n ? "on" : "", text: s })),
      ),
    ),
    actions.length > 0 &&
      h("div", { class: "task-actions" }, actions.map(([label, fn, primary]) => h("button", { class: "btn " + (primary ? "btn-ink" : "btn-quiet"), onclick: fn, text: label }))),
  );
}

function render() {
  const me = state.me;
  const obs = isObserver();
  $("meName").textContent = obs ? "Ward overview" : me.name;
  $("presence").hidden = obs;
  for (const b of $("presence").children) b.setAttribute("aria-checked", String(b.dataset.status === me.status));
  $("helpForm").hidden = obs;
  $("msgForm").hidden = obs;
  $("askForm").hidden = obs;

  fill($("helpPatient"), state.patients.map((p) => [p.id, `${p.name} · Room ${p.room}`]));
  const colleagues = state.staff.filter((s) => s.status && s.id !== me.id);
  fill($("helpTo"), [["auto", "First free colleague"], ...colleagues.map((s) => [s.id, `${s.name}${s.status === "busy" ? " (busy)" : ""}`])]);
  fill($("msgTo"), colleagues.map((s) => [s.id, s.name]));

  const tasks = [...state.tasks].reverse().slice(0, 8);
  $("tasks").replaceChildren(...(tasks.length ? tasks.map(taskRow) : [h("li", { class: "empty", text: "No requests yet. Send one, or ask the assistant." })]));

  const msgs = [...state.messages].reverse().slice(0, 20);
  $("msgs").replaceChildren(
    ...(msgs.length
      ? msgs.map((m) =>
          h(
            "li",
            { class: "msg" },
            h(
              "p",
              { class: "msg-head" },
              h("b", { text: m.from === me.id ? `You → ${name(m.to)}` : name(m.from) }),
              h("span", { text: `${m.at.slice(11, 16)} UTC · ${m.status}` }),
            ),
            h("p", { class: "msg-text", text: m.text }),
          ),
        )
      : [h("li", { class: "empty", text: obs ? "Messages are never shown to the overview." : "No messages." })]),
  );

  $("staff").replaceChildren(
    ...state.staff
      .filter((s) => s.status)
      .map((s) =>
        h(
          "li",
          {},
          h("i", { class: "s-dot" + (s.status === "busy" ? " busy" : "") }),
          s.name,
          s.id === me.id && h("span", { class: "you", text: "you" }),
          h("span", { class: "s-status", text: s.status }),
        ),
      ),
  );
  renderLens();
}

/* ---------- forms ---------- */

for (const b of $("presence").children) b.onclick = () => cmd("presence.update", { status: b.dataset.status });

$("helpForm").onsubmit = (e) => {
  e.preventDefault();
  const patientId = $("helpPatient").value;
  const summary = $("helpSummary").value.trim() || "Assistance requested";
  if (!patientId) return flash("Pick a patient first.", true);
  const to = $("helpTo").value;
  if (to === "auto") cmd("help.auto", { patientId, count: 1, summary });
  else cmd("help.request", { patientId, to, summary });
};

$("msgForm").onsubmit = (e) => {
  e.preventDefault();
  const text = $("msgText").value.trim();
  if (!text || !$("msgTo").value) return;
  cmd("msg.send", { to: $("msgTo").value, text });
  $("msgText").value = "";
};

$("askForm").onsubmit = (e) => {
  e.preventDefault();
  const text = $("askText").value.trim() || $("askText").placeholder;
  if (ws?.readyState !== 1) return flash("Not connected. Nothing was sent.", true);
  ws.send(JSON.stringify({ id: crypto.randomUUID(), type: "assistant.ask", payload: { text, patientId: $("helpPatient").value || undefined } }));
  $("askText").value = "";
};

$("reconnect").onclick = () => connect(who);

/* ---------- boot ---------- */

const res = await fetch("/api/staff");
staffList = await res.json();
const asked = new URL(location.href).searchParams.get("as");
const start = staffList.some((s) => s.id === asked) ? asked : null;
renderSignin();
renderLens();
if (start) connect(start);
else {
  const lazy = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting) && !who) {
      lazy.disconnect();
      connect("aino");
    }
  }, { rootMargin: "200px" });
  lazy.observe($("console"));
}
