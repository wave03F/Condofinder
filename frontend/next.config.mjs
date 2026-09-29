/** @type {import('next').NextConfig} */

// Backend origin (NestJS). During development the frontend calls same-origin
// `/api/*` and Next.js proxies to the backend, avoiding CORS entirely. In
// production, set BACKEND_ORIGIN to the deployed backend URL (e.g. Render).
const BACKEND_ORIGIN = process.env.BACKEND_ORIGIN ?? 'http://localhost:3000';

const isDev = process.env.NODE_ENV !== 'production';

/**
 * Content Security Policy.
 *
 * This app stores JWTs in localStorage (see lib/auth-storage.ts) — a deliberate
 * trade-off for a demo (documented in the READMEs). A CSP is the main mitigation
 * against XSS-driven token theft, so it is defined here rather than left off.
 *
 * The directives are tuned to the app's real runtime dependencies:
 *   - script-src: Google Identity Services (accounts.google.com). Next.js and
 *     GSAP inject inline scripts, hence 'unsafe-inline'; dev also needs
 *     'unsafe-eval' for React Refresh / fast refresh.
 *   - img-src: presigned image URLs (arbitrary storage host), OSM map tiles,
 *     Google avatars, plus data:/blob: for generated content -> allow https:.
 *   - connect-src: same-origin /api, the Socket.IO backend (ws/wss), and Google.
 *   - frame-src: the Google sign-in iframe.
 *
 * NOTE: 'unsafe-inline' in script-src weakens the policy. Removing it would
 * require nonces/hashes for Next.js's inline bootstrap scripts — a larger change
 * left out of scope for this demo but recommended for production hardening.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' ${isDev ? "'unsafe-eval' " : ''}https://accounts.google.com`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https: wss: ws:",
  "frame-src https://accounts.google.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  'upgrade-insecure-requests',
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: csp },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
];

const nextConfig = {
  reactStrictMode: true,
  // Strip the X-Powered-By header and enable gzip for smaller responses.
  poweredByHeader: false,
  compress: true,
  // Tree-shake large icon/query packages so only used exports ship.
  experimental: {
    optimizePackageImports: ['lucide-react', '@tanstack/react-query'],
  },
  async headers() {
    return [
      {
        // Apply the security headers to every route.
        source: '/:path*',
        headers: securityHeaders,
      },
    ];
  },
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
