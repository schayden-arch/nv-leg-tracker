import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  devIndicators: false,
  serverExternalPackages: ["pdfjs-dist"],
  experimental: {
    authInterrupts: true,
    // The host in front of the published app hands requests on under another name, so Next sees
    // a save as coming from a different site and refuses it (error E80). Name the real address.
    serverActions: { allowedOrigins: ["bill-desk.apps.grok.bot"] },
  },
  outputFileTracingIncludes: {
    "/*": ["./migrations/**/*", "./scripts/**/*", "./seed/**/*", "./data/**/*", "./lib/**/*", "./config/**/*", "./cursor/**/*", "./node_modules/pdfjs-dist/legacy/build/*.mjs", "./node_modules/pdfjs-dist/standard_fonts/*"],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
          },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
    ];
  },
};

export default nextConfig;
