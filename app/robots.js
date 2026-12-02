// 검색엔진 안내: 모든 페이지 수집 허용 + 사이트맵 위치
import { SITE_URL } from '@/lib/site';

export const dynamic = 'force-static';

export default function robots() {
  return {
    rules: { userAgent: '*', allow: '/' },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
