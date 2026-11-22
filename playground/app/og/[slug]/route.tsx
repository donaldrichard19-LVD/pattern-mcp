import { ImageResponse } from "next/og";
import { getPublicPrototype } from "@/lib/prototypes";

// Fallback og:image for public prototypes that have no captured screenshot yet.
// Captured assets live at /og/<slug>.png and /og/<slug>.mp4 (public/og/).
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    const proto = getPublicPrototype(slug);
    if (!proto) return new Response("Not found", { status: 404 });
    return new ImageResponse(
      (
        <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: 80, background: "#0a0a0a", color: "#fafafa" }}>
          <div style={{ fontSize: 72, fontWeight: 700 }}>{proto.title}</div>
          <div style={{ fontSize: 32, marginTop: 24, color: "#a3a3a3" }}>{proto.description}</div>
        </div>
      ),
      { width: 1200, height: 630 },
    );
  } catch {
    return new Response("Failed to render image", { status: 500 });
  }
}
