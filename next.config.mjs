/** @type {import('next').NextConfig} */
const nextConfig = {
  eslint: { ignoreDuringBuilds: true },
  typescript: { ignoreBuildErrors: false },
  async headers() {
    return [
      {
        source: "/",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      {
        source: "/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
    ];
  },
  async redirects() {
    return [
      { source: "/dev-planning/:group/:item", destination: "/dev-planning", permanent: false },
      {
        source: "/water-systems/utility-financial-operations/:item",
        destination: "/water-systems",
        permanent: false,
      },
      {
        source: "/water-systems/operations-report/:item",
        destination: "/water-systems",
        permanent: false,
      },
    ];
  },
};
export default nextConfig;
