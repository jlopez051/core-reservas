import { ImageResponse } from "next/og";
import { shareImageContent } from "@/lib/landing-extras";
import { getPublicTenant } from "@/lib/public-api";

/**
 * `GET /{slug}/imagen-compartir` (Hito 24c, approved public route): the 1200×630 PNG a link to the business's
 * website shows on WhatsApp, social networks and search results when the business has no photo of its own.
 * Brand colour, name, headline and town, from the PUBLIC tenant DTO only; no remote image is fetched (a
 * business-supplied URL is never requested from the server). `404` without a published landing.
 */
export async function GET(_request: Request, { params }: RouteContext<"/[slug]/imagen-compartir">) {
  const { slug } = await params;
  const tenant = await getPublicTenant(slug);
  if (!tenant?.landing) {
    return new Response(null, { status: 404 });
  }
  const content = shareImageContent(tenant, tenant.landing);
  const nameSize = content.name.length > 28 ? 72 : 96;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "88px 96px",
          background: content.background,
          color: content.foreground,
        }}
      >
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: nameSize, lineHeight: 1.02, letterSpacing: "-0.03em" }}>{content.name}</div>
          {content.line ? <div style={{ marginTop: 32, fontSize: 40, lineHeight: 1.25, maxWidth: 940, opacity: 0.9 }}>{content.line}</div> : null}
        </div>
        <div style={{ display: "flex", alignItems: "center", fontSize: 30, opacity: 0.85 }}>
          <div style={{ width: 48, height: 4, marginRight: 20, background: content.foreground }} />
          {content.place ?? content.name}
        </div>
      </div>
    ),
    { width: 1200, height: 630, headers: { "Cache-Control": "public, max-age=3600" } },
  );
}
