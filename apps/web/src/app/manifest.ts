import type { MetadataRoute } from "next";

/** Makes the web app installable (Add to Home Screen) on phones. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Aral — Learn Tagalog",
    short_name: "Aral",
    description: "A free Duolingo-style course teaching Tagalog to English speakers.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#58a700",
    lang: "en",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
