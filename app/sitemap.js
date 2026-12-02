// 검색엔진(구글·네이버)에 알려줄 페이지 목록. 빌드할 때 out/sitemap.xml로 만들어짐
import { getSchools, getDongs } from '@/lib/data';
import { SITE_URL } from '@/lib/site';

export const dynamic = 'force-static';

export default function sitemap() {
  const u = (p) => `${SITE_URL}${p}`;
  return [
    { url: u('/'), changeFrequency: 'monthly', priority: 1 },
    ...getSchools().map((s) => ({ url: u(`/school/${s.slug}/`), changeFrequency: 'monthly', priority: 0.9 })),
    ...getDongs().map((d) => ({ url: u(`/dong/${d.slug}/`), changeFrequency: 'monthly', priority: 0.7 })),
    { url: u('/dong/'), changeFrequency: 'monthly', priority: 0.5 },
    { url: u('/method/'), changeFrequency: 'yearly', priority: 0.3 },
    { url: u('/about/'), changeFrequency: 'yearly', priority: 0.3 },
  ];
}
