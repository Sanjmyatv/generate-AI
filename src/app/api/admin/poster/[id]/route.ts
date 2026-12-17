import { getAdmin } from "@/lib/admin";
import { getHiggsfieldTask } from "@/lib/higgsfield";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/poster/{higgsfield request id}
 *
 * Admin only. Downloads a finished Poster Studio poster as a file. The image address is looked up
 * from Higgsfield by request id, so the browser can't make the server fetch anything else.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getAdmin())) return Response.json({ error: "forbidden" }, { status: 403 });
  const { id } = await params;
  if (!/^[\w-]{6,80}$/.test(id)) return Response.json({ error: "invalid_request" }, { status: 400 });

  const task = await getHiggsfieldTask(id).catch(() => null);
  if (task?.status !== "completed") return Response.json({ error: "not_ready" }, { status: 404 });

  const res = await fetch(task.videoUrl, { signal: AbortSignal.timeout(30_000) }).catch(() => null);
  if (!res?.ok || !res.body) return Response.json({ error: "download_failed" }, { status: 502 });
  const type = res.headers.get("content-type") ?? "image/png";
  const ext = type.includes("jpeg") ? "jpg" : type.includes("webp") ? "webp" : "png";
  return new Response(res.body, {
    headers: {
      "Content-Type": type,
      "Content-Disposition": `attachment; filename="zyro-poster-${id.slice(0, 8)}.${ext}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
