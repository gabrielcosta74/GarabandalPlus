import { randomUUID } from "node:crypto";
import { after } from "next/server";
import { supabaseServer } from "./supabase";
import { headers } from "next/headers";
import { getPostHogClient } from "./posthog-server";
import {
  buildAppLinks,
  isBotUserAgent,
  platformFromUserAgent,
  sanitizeSource,
  type AppLinks,
  type AppPlatform,
} from "./app-links";

// Cloudflare uses XX for "unknown" and T1 for Tor.
const UNKNOWN_COUNTRIES = new Set(["XX", "T1", ""]);

/** Visitor country from the edge, or null. Pages are cached, so only call this from dynamic routes. */
export function countryFromHeaders(h: Headers): string | null {
  const raw = (
    h.get("cf-ipcountry") ||
    h.get("x-vercel-ip-country") ||
    ""
  ).toUpperCase();
  return UNKNOWN_COUNTRIES.has(raw) ? null : raw;
}

/** Everything the /app entry point needs to choose between redirecting and showing the landing page. */
export async function resolveAppEntry(
  locale: "pt" | "en",
  rawSource: string | string[] | undefined,
): Promise<{ links: AppLinks; platform: AppPlatform; country: string | null }> {
  const h = await headers();
  const ua = h.get("user-agent") ?? "";
  const country = countryFromHeaders(h);
  const source = sanitizeSource(rawSource);
  const links = buildAppLinks({ country, locale, source });
  const bot = isBotUserAgent(ua);
  const platform = bot ? "desktop" : platformFromUserAgent(ua);
  // Phones are redirected before any page loads, so the browser never reports a
  // pageview: this is the only place a tap on a shared link can be counted.
  // Anonymous on purpose (a fresh id per tap, no cookies, no IP).
  if (!bot) {
    // Count store redirects after the response. No IP, account, cookie or raw URL.
    after(async () => {
      if (!supabaseServer) return;
      const path = locale === "en" ? "/en/app" : "/app";
      try {
        const { error } = await supabaseServer.rpc("site_track", {
          p_visitor: { id: "app-" + randomUUID(), persistent: false },
          p_session: {
            id: "app-" + randomUUID(),
            landing_path: path,
            utm_source: "app_link",
            utm_medium: source,
            device: platform === "desktop" ? "desktop" : "mobile",
            os:
              platform === "ios"
                ? "iOS"
                : platform === "android"
                  ? "Android"
                  : null,
            country,
            locale,
          },
          p_events: [
            { name: "app_link_click", path, props: { src: source, platform } },
          ],
        });
        if (error)
          console.warn("[app-link] Could not record redirect", error.code);
      } catch {
        console.warn("[app-link] Could not record redirect");
      }
    });
    getPostHogClient()?.capture({
      distinctId: randomUUID(),
      event: "app_link_opened",
      properties: {
        $process_person_profile: false,
        country,
        locale,
        platform,
        source,
      },
    });
  }
  return { links, platform, country };
}
