/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  webpack: (config) => { config.resolve.alias.canvas = false; config.resolve.alias.encoding = false; return config; }, // pdf.js optional node deps
  experimental: {
    // exam papers, question images and answer keys live in /data (private, read by API routes) —
    // make sure they are bundled into the serverless functions on Vercel
    outputFileTracingIncludes: {
      "/api/exams/**": ["./data/**/*"],
      "/api/results": ["./data/**/*"],
      "/exam/**": ["./data/**/*"],
      "/dashboard": ["./data/**/*"],
    },
  },
};
export default nextConfig;
