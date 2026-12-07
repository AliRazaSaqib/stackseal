import { ImageResponse } from "next/og";
import { site } from "@/lib/site";
import { tokenColor } from "@/lib/tokens";

export const dynamic = "force-static";
export const alt = `${site.name}: ${site.tagline}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  const bg = tokenColor("background", "dark");
  const fg = tokenColor("foreground", "dark");
  const muted = tokenColor("muted-foreground", "dark");
  const primary = tokenColor("primary", "dark");
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: 80,
        background: bg,
        color: fg,
      }}
    >
      <div style={{ fontSize: 40, color: primary, fontWeight: 700 }}>{site.name}</div>
      <div style={{ fontSize: 72, fontWeight: 700, marginTop: 16 }}>{site.tagline}</div>
      <div style={{ fontSize: 30, color: muted, marginTop: 28, maxWidth: 980 }}>
        Engineering governance for AI-built React, Next.js, Vue, Nuxt and Angular apps.
      </div>
    </div>,
    size,
  );
}
