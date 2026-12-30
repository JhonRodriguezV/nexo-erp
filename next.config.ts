import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Genera una carpeta autónoma: es lo que corre dentro de Docker.
  output: 'standalone',
  poweredByHeader: false,
  serverExternalPackages: ['pdfkit'],
  outputFileTracingIncludes: { '/api/auditoria/[id]': ['./recursos/**'] },
  async headers() {
    return [{
      source: '/:path*',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Referrer-Policy', value: 'same-origin' },
      ],
    }];
  },
};

export default nextConfig;
