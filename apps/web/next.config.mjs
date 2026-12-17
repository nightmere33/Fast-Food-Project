import path from "node:path";
const api = process.env.API_ORIGIN || "http://127.0.0.1:8000";
export default {
  distDir: process.env.NEXT_DIST || ".next",
  poweredByHeader: false,
  devIndicators: false,
  turbopack: {
    root: path.resolve("../.."),
    rules: {
      "*.tailwind.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
  async redirects() {
    return ["", "/admin"].map((route) => ({
      source: route || "/",
      destination: "/fr" + route,
      permanent: false,
    }));
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: api + "/api/:path*" }];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
    ];
  },
};
