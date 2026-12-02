/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'export', // 정적 페이지로 내보내서 Cloudflare Pages에 올림
  trailingSlash: true,
  images: { unoptimized: true },
};
export default nextConfig;
