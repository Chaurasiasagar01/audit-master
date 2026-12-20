import { cacheLife } from "next/cache";
import { ImageResponse } from "next/og";
import { LIVE_CACHE_LIFE } from "@/hyperliquid/platformCache";
import { SHARE_IMAGE_SIZE, type ShareImageContent, shareSentenceFontSize } from "@/lib/shareImage";

/**
 * Draws the share image (spec 05.3) with next/og: no headless browser, and
 * the font is the one next/og ships, so nothing is fetched over the network.
 *
 * The site's dark theme (ADR 0022): the brand in the accent colour on the
 * page background. Still no logo, no figure and no chart (ADR 0021).
 * next/og lays out with flexbox and inline styles, not the site's Tailwind
 * classes, so the colours are repeated here.
 */
const BACKGROUND = "#0a1216";
const INK = "#f6fefd";
const QUIET = "#94a3a1";
const RULE = "#1d2e35";
const ACCENT = "#50d2c1";

function ShareImage({ content }: { content: ShareImageContent }) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        backgroundColor: BACKGROUND,
        backgroundImage:
          "radial-gradient(circle at 100% 0%, rgba(80, 210, 193, 0.22) 0%, rgba(10, 18, 22, 0) 55%)",
        borderTop: `10px solid ${ACCENT}`,
        color: INK,
        padding: "50px 72px 56px",
      }}
    >
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", fontSize: 36, color: ACCENT }}>{content.brand}</div>
        {content.address === null ? null : (
          <div style={{ display: "flex", marginTop: 8, fontSize: 30, color: QUIET }}>
            {content.address}
          </div>
        )}
      </div>
      <div
        style={{
          display: "flex",
          fontSize: shareSentenceFontSize(content.sentence),
          lineHeight: 1.25,
        }}
      >
        {content.sentence}
      </div>
      <div
        style={{
          display: "flex",
          borderTop: `2px solid ${RULE}`,
          paddingTop: 20,
          fontSize: 30,
          color: QUIET,
        }}
      >
        {content.disclaimer}
      </div>
    </div>
  );
}

/**
 * The PNG for one image content, as base64. Cached by its content with the
 * report's own 10-minute lifetime (LIVE_CACHE_LIFE), so a crawler hitting
 * the same preview again does not draw it again. What the image says is
 * decided by `audit`, which has its own cache; this only saves the drawing.
 */
export async function shareImagePng(content: ShareImageContent): Promise<string> {
  "use cache: remote";
  cacheLife(LIVE_CACHE_LIFE);
  const image = new ImageResponse(<ShareImage content={content} />, { ...SHARE_IMAGE_SIZE });
  return Buffer.from(await image.arrayBuffer()).toString("base64");
}
