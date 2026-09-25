/** @type {import('next').NextConfig} */

// Backend origin (NestJS). During development the frontend calls same-origin
// `/api/*` and Next.js proxies to the backend, avoiding CORS entirely. In
// production, set BACKEND_ORIGIN to the deployed backend URL (e.g. Render).
const BACKEND_ORIGIN = process.env.BACKEND_ORIGIN ?? 'http://localhost:3000';

const nextConfig = {
  reactStrictMode: true,
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${BACKEND_ORIGIN}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
