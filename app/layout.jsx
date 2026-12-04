import './globals.css';
import Link from 'next/link';
import { SITE_NAME, SITE_DESC, SITE_URL, CONTACT_EMAIL, BLOG_URL, SITE_VERIFICATION } from '@/lib/site';
import { NOTRACK_SCRIPT } from '@/lib/notrack';

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: `${SITE_NAME} — 부산 대학생 자취방 동네 비교`, template: `%s — ${SITE_NAME}` },
  description: SITE_DESC,
  openGraph: { type: 'website', siteName: SITE_NAME, locale: 'ko_KR', images: [{ url: '/og.png?v=2', width: 1200, height: 630, alt: `${SITE_NAME}: 자취방 보러 가기 전에, 동네부터` }] },
  twitter: { card: 'summary_large_image', images: ['/og.png?v=2'] },
  verification: {
    ...(SITE_VERIFICATION.google && { google: SITE_VERIFICATION.google }),
    ...(SITE_VERIFICATION.naver && { other: { 'naver-site-verification': SITE_VERIFICATION.naver } }),
  },
};

export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#e4eaee' };

export default function RootLayout({ children }) {
  return (
    <html lang="ko">
      <head>
        {/* 운영자 브라우저의 방문은 통계에서 빼기 (/me/ 에서 켬) */}
        <script dangerouslySetInnerHTML={{ __html: NOTRACK_SCRIPT }} />
        <link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/sun-typeface/SUIT@2/fonts/variable/woff2/SUIT-Variable.css" />
      </head>
      <body>
        <a className="skip" href="#main">본문으로 바로가기</a>
        <header className="site-head">
          <Link href="/" className="brand">
            <span className="brand-mark" aria-hidden="true"><i className="seg-walk" /><i className="seg-village" /><i className="seg-2" /></span>
            {SITE_NAME}
          </Link>
          <nav aria-label="사이트 메뉴">
            <Link href="/dong/">동네 전체</Link>
            <Link href="/method/">계산 방법</Link>
            <Link href="/about/">소개</Link>
          </nav>
        </header>
        <main id="main">{children}</main>
        <footer className="site-foot">
          <p>이 사이트는 정보 전달을 목적으로 해요. 방을 고를 때는 직접 둘러보고 계약 조건을 꼭 확인하세요.</p>
          <p>
            데이터 출처: 국토교통부 전월세 실거래가, 부산광역시 버스정보시스템, 부산교통공사 도시철도 정보, 소상공인시장진흥공단 상가(상권)정보,
            교육부 대학교 주소기반 좌표정보 (모두 공공데이터포털)
          </p>
          <p>
            문의: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> · <Link href="/about/">사이트 소개</Link> · <a href={BLOG_URL} target="_blank" rel="noopener noreferrer">블로그</a>
          </p>
        </footer>
      </body>
    </html>
  );
}
