/** @type {import('next').NextConfig} */
const nextConfig = {
  // A folder of static files that any free host can serve
  output: "export",
  // Set when the site lives under a path, e.g. natee.biz/radio
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || "",
};

module.exports = nextConfig;
