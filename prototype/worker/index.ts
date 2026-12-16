// Cloudflare entry for the public web demo. One Durable Object holds the shared synthetic ward,
// so state resets when it goes idle. The Node server (server/src/index.ts) stays the local path.
import { DurableObject } from "cloudflare:workers";
import { z } from "zod";
import { Ward } from "../server/src/core.ts";
import { runRules } from "../server/src/assistant.ts";
// @ts-expect-error bundled as text by wrangler rules
import page from "../server/public/index.html";

type Env = { WARD: DurableObjectNamespace<WardRoom>; ASSETS: Fetcher };

const assistantAsk = z.object({
  id: z.string().min(1).max(100),
  type: z.literal("assistant.ask"),
  payload: z.object({
    text: z.string().trim().min(1).max(500),
    patientId: z.string().max(100).optional(),
  }),
});

const CSP =
  "default-src 'self'; connect-src 'self' wss:; style-src 'self' 'unsafe-inline'; script-src 'self'";

export class WardRoom extends DurableObject<Env> {
  ward = new Ward();
  clients = new Map<WebSocket, string>();
  lastExpire = Date.now();

  async fetch(): Promise<Response> {
    const { 0: browser, 1: ws } = new WebSocketPair();
    ws.accept();
    const timeout = setTimeout(() => {
      if (!this.clients.has(ws)) ws.close(1008, "Authentication required");
    }, 5000);
    ws.addEventListener("message", (e) => this.onMessage(ws, e.data, timeout));
    const drop = () => {
      clearTimeout(timeout);
      this.clients.delete(ws);
    };
    ws.addEventListener("close", drop);
    ws.addEventListener("error", drop);
    return new Response(null, { status: 101, webSocket: browser });
  }

  send(ws: WebSocket, data: unknown) {
    try {
      ws.send(JSON.stringify(data));
    } catch {}
  }

  broadcast() {
    if (Date.now() - this.lastExpire > 60_000) {
      this.ward.expire();
      this.lastExpire = Date.now();
    }
    for (const [ws, id] of this.clients)
      this.send(ws, { type: "snapshot", payload: this.ward.snapshot(id) });
  }

  onMessage(ws: WebSocket, data: unknown, timeout: ReturnType<typeof setTimeout>) {
    try {
      if (typeof data !== "string" || data.length > 16384) throw Error("Invalid message");
      const msg = JSON.parse(data);
      if (!this.clients.has(ws)) {
        const staff = typeof msg.token === "string" ? msg.token.replace(/-demo$/, "") : "";
        if (msg.type !== "auth" || !this.ward.staff.some((s) => s.id === staff))
          throw Error("Invalid demo token");
        this.clients.set(ws, staff);
        clearTimeout(timeout);
        this.send(ws, { type: "snapshot", payload: this.ward.snapshot(staff) });
        return;
      }
      const actor = this.clients.get(ws)!;
      if (msg.type === "assistant.ask") {
        // Public demo: rule-based assistant only, never Claude.
        const v = assistantAsk.parse(msg);
        const reply = runRules(this.ward, actor, v.payload.text, { patientId: v.payload.patientId });
        this.send(ws, { type: "assistant.reply", id: v.id, payload: reply });
        this.broadcast();
        return;
      }
      this.ward.handle(actor, msg);
      this.send(ws, { type: "ok", id: msg.id });
      this.broadcast();
    } catch (e) {
      this.send(ws, { type: "error", message: e instanceof Error ? e.message : "Invalid command" });
    }
  }
}

function demoPage(): string {
  const ward = new Ward();
  const options = ward.staff
    .map((s) => `<option value="${s.id}-demo">${s.name}</option>`)
    .join("");
  return (page as string)
    .replace(
      /<input\s+id="token"[\s\S]*?\/>/,
      `<select id="token" aria-label="Sign in as">${options}</select>`,
    )
    .replace(
      "Synthetic development mode · typed input · the glasses assistant may use Claude if the server has an API key",
      "Junction 2026 · Meta challenge · web version of the ward the glasses connect to. Synthetic data, shared with everyone viewing; open two tabs as different nurses to see requests travel.",
    );
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (req.headers.get("Upgrade") === "websocket") {
      const origin = req.headers.get("Origin");
      if (origin && new URL(origin).host !== url.host) return new Response("Origin denied", { status: 403 });
      return env.WARD.get(env.WARD.idFromName("demo")).fetch(req);
    }
    const headers = { "Cache-Control": "no-store", "Content-Security-Policy": CSP };
    if (url.pathname === "/")
      return new Response(demoPage(), { headers: { ...headers, "Content-Type": "text/html; charset=utf-8" } });
    if (url.pathname === "/client.js") {
      const r = await env.ASSETS.fetch(req);
      return new Response(r.body, { status: r.status, headers: { ...headers, "Content-Type": "text/javascript" } });
    }
    if (url.pathname === "/health")
      return Response.json({ ok: true, mode: "synthetic-demo" });
    return new Response("Not found", { status: 404 });
  },
};
