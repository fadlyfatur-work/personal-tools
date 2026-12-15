import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    '/api/ahsp/rab/ai/pdf-assets/*': ['node_modules/pdfjs-dist/cmaps/**/*', 'node_modules/pdfjs-dist/standard_fonts/**/*', 'node_modules/pdfjs-dist/wasm/**/*'],
  },
  async redirects() {
    return [
      { source: '/kamus-data', destination: '/kamus-data-fitur', permanent: false },
      { source: '/kamus-data/:path*', destination: '/kamus-data-fitur/:path*', permanent: false },
      { source: '/files', destination: '/office/files', permanent: true },
      { source: '/files/:path*', destination: '/office/files', permanent: true },
      { source: '/documents', destination: '/office/letters', permanent: true },
      { source: '/document', destination: '/office/letters', permanent: true },
      { source: '/documents/:code', destination: '/office/letters?surat=:code', permanent: true },
      { source: '/monitoring', destination: '/office/monitoring', permanent: true },
      { source: '/deployments', destination: '/office/deployments', permanent: true },
      { source: '/tools/users', destination: '/office/settings/users', permanent: true },
      { source: '/tools/workspaces', destination: '/office/settings/workspaces', permanent: true },
    ]
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
      {
        source: '/fintrack-sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
          { key: 'Service-Worker-Allowed', value: '/fintrack' },
        ],
      },
      { source: '/fintrack.webmanifest', headers: [{ key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' }] },
    ]
  },
};

export default nextConfig;
