// Cloudflare entry for the public web demo. One Durable Object holds the shared synthetic ward,
// so state resets when it goes idle. The Node server (server/src/index.ts) stays the local path.
import { DurableObject } from "cloudflare:workers";
import { z } from "zod";
import { Ward } from "../server/src/core.ts";
import { runRules } from "../server/src/assistant.ts";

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
  "default-src 'self'; connect-src 'self' wss:; style-src 'self'; script-src 'self'; font-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'self' https://mikohur.me http://localhost:*";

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

const staff = new Ward().staff.map((s) => ({ id: s.id, name: s.name }));

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (req.headers.get("Upgrade") === "websocket") {
      const origin = req.headers.get("Origin");
      if (origin && new URL(origin).host !== url.host) return new Response("Origin denied", { status: 403 });
      return env.WARD.get(env.WARD.idFromName("demo")).fetch(req);
    }
    if (url.pathname === "/api/staff") return Response.json(staff, { headers: { "Cache-Control": "no-store" } });
    if (url.pathname === "/health") return Response.json({ ok: true, mode: "synthetic-demo" });
    const r = await env.ASSETS.fetch(req);
    const headers = new Headers(r.headers);
    headers.set("Content-Security-Policy", CSP);
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
    if (url.pathname.startsWith("/fonts/")) headers.set("Cache-Control", "public, max-age=31536000, immutable");
    else headers.set("Cache-Control", "no-cache");
    return new Response(r.body, { status: r.status, headers });
  },
};
