/** @type {import('next').NextConfig} */
const nextConfig = {
  eslint: { ignoreDuringBuilds: true },
  typescript: { ignoreBuildErrors: false },
  async redirects() {
    return [
      { source: "/construction", destination: "/", permanent: false },
      { source: "/construction/:path*", destination: "/", permanent: false },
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
