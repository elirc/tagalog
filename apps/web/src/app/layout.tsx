import type { Metadata, Viewport } from "next";
import { ProgressProvider } from "@/lib/progress";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Aral — Learn Tagalog",
    template: "%s · Aral",
  },
  description: "A free Duolingo-style course teaching Tagalog to English speakers.",
  applicationName: "Aral",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Aral", statusBarStyle: "default" },
  openGraph: {
    title: "Aral — Learn Tagalog",
    description: "A free Duolingo-style course teaching Tagalog to English speakers.",
    type: "website",
    siteName: "Aral",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#20262e" },
  ],
};

// Runs before first paint so a saved dark preference never flashes light.
// No saved choice → follow the OS preference.
const themeInit = `(function(){try{var t=localStorage.getItem("aral.theme");if(t==="dark"||(!t&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.dataset.theme="dark";}catch(e){}})()`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
      </head>
      <body>
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <ProgressProvider>{children}</ProgressProvider>
      </body>
    </html>
  );
}
