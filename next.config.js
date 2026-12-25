/** @type {import('next').NextConfig} */
const supabaseHost = (() => {
  try {
    const raw = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (!raw) return null;
    return new URL(raw).hostname;
  } catch {
    return null;
  }
})();

const nextConfig = {
  // Keep this simple + stable. Add allowedDevOrigins only if you truly need it.
  reactStrictMode: true,
  productionBrowserSourceMaps: true,
  // Lets a page tell when it was loaded from an older cached copy (see TopBar).
  env: { NEXT_PUBLIC_BUILD_SHA: process.env.VERCEL_GIT_COMMIT_SHA || "" },
  images: {
    remotePatterns: supabaseHost
      ? [
          {
            protocol: "https",
            hostname: supabaseHost,
            pathname: "/storage/v1/object/public/**"
          }
        ]
      : []
  }
};

module.exports = nextConfig;
