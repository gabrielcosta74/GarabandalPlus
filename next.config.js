const path = require('path');
const withBundleAnalyzer = require('@next/bundle-analyzer')({
  enabled: process.env.ANALYZE === 'true',
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingRoot: path.join(__dirname),
  // Canonicalize trailing slashes in middleware so legacy `www` URLs can be
  // collapsed to the apex host and slashless path in a single 301.
  skipTrailingSlashRedirect: true,
  // Só em desenvolvimento: abrir a pré-visualização no telemóvel, pela rede de casa.
  ...(process.env.DEV_ORIGINS ? { allowedDevOrigins: process.env.DEV_ORIGINS.split(',') } : {}),
  // O leilão saiu do site público em dezembro de 2026. Temporário (307), para se
  // poder voltar a abrir; o admin e o código do leilão continuam a existir.
  async redirects() {
    return [
      { source: '/leilao/:path*', destination: '/donations', permanent: false },
      { source: '/en/auction/:path*', destination: '/en/donations', permanent: false },
    ];
  },
  experimental: {
    serverActions: {
      bodySizeLimit: '2mb',
    },
  },
  serverExternalPackages: ['@supabase/supabase-js', '@supabase/realtime-js', 'ws', 'imapflow', 'mailparser'],
  turbopack: {},
  webpack: (config, { isServer }) => {
    if (isServer) {
      config.externals = config.externals || [];
      config.externals.push('ws');
    }
    config.watchOptions = config.watchOptions || {};
    config.watchOptions.ignored = [
      '**/.next/**',
      '**/.next.bak.*/**',
      '**/node_modules.bak.*/**',
      '**/migration-output/**',
      '**/tmp/**',
    ];
    return config;
  },
  async headers() {
    return [
      // Note: Next.js already sets immutable caching on hashed /_next/static
      // assets. A manual Cache-Control here breaks dev HMR (Next 16 warns), so
      // we only manage caching for our own /images/* files.
      {
        source: '/images/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
          { key: 'X-Robots-Tag', value: 'index, follow, max-image-preview:large' },
        ],
      },
    ];
  },
  // The PostHog reverse proxy used to live here as rewrites. It moved to
  // src/app/maria-sinais/[...path]/route.ts: a rewrite to an external host does
  // not replace the `Host` header, so PostHog's Cloudflare received
  // `Host: apostoladodegarabandal.com`, resolved it to a Cloudflare IP and
  // returned error 1000 (403) for every asset request.
  images: {
    // Next 16 requires every `quality` used by <Image> to be declared here.
    qualities: [75, 85],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
      },
      {
        protocol: 'https',
        hostname: '*.supabase.co',
      },
      {
        protocol: 'https',
        hostname: '**.supabase.co',
      },
      {
        protocol: 'https',
        hostname: 'myportugalholiday.com',
      },
      {
        protocol: 'https',
        hostname: 'i.ytimg.com',
      },
      {
        protocol: 'https',
        hostname: '*.clvaw-cdnwnd.com',
      },
      {
        protocol: 'https',
        hostname: '**.clvaw-cdnwnd.com',
      },
      {
        protocol: 'https',
        hostname: 'portugaltravelguide.com',
      },
      {
        protocol: 'https',
        hostname: 'www.royalcaribbean.com',
      },
      {
        protocol: 'https',
        hostname: 'www.franceguide.info',
      },
      {
        protocol: 'https',
        hostname: 'cdnarautos.s3.amazonaws.com',
      },
      {
        protocol: 'https',
        hostname: 'burgundy-tours.com',
      },
      {
        protocol: 'https',
        hostname: 'upload.wikimedia.org',
      },
      {
        protocol: 'https',
        hostname: 'www.civitatis.com',
      },
      {
        protocol: 'https',
        hostname: 'www.impulsiveaddiction.com',
      },
    ],
  },
};

module.exports = withBundleAnalyzer(nextConfig);
