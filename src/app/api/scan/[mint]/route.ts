import { getJob } from "@/lib/scanManager";
import { validMint } from "@/lib/http";

export const dynamic = "force-dynamic";

// Server-sent events with the live progress of a running scan.
export async function GET(_req: Request, ctx: { params: Promise<{ mint: string }> }) {
  const mint = validMint((await ctx.params).mint);
  const job = mint ? getJob(mint) : null;
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      const send = (e: { step: string; detail: string }) => controller.enqueue(enc.encode(`data: ${JSON.stringify(e)}\n\n`));
      if (!job) {
        send({ step: "none", detail: "no running scan" });
        controller.close();
        return;
      }
      for (const s of job.steps) send(s);
      if (job.done) {
        controller.close();
        return;
      }
      const l = (e: { step: string; detail: string }) => {
        send(e);
        if (e.step === "done" || e.step === "error") {
          job.listeners.delete(l);
          try { controller.close(); } catch {}
        }
      };
      job.listeners.add(l);
    },
  });
  return new Response(stream, { headers: { "content-type": "text/event-stream", "cache-control": "no-cache, no-transform", connection: "keep-alive" } });
}
