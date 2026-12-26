/** @type {import('next').NextConfig} */
const config = {
  poweredByHeader: false,
  outputFileTracingExcludes: {
    "/*": ["./.private/**/*", "./**/*.key", "./**/*.db*", "./.env*"],
  },
  ...(process.env.STUDIO_CONTAINER === "1" ? { output: "standalone" } : {}),
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          {
            key: "Content-Security-Policy",
            value:
              "base-uri 'self'; frame-ancestors 'none'; object-src 'none'; form-action 'self'",
          },
        ],
      },
    ];
  },
};
export default config;
