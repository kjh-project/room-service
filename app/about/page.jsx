import Link from 'next/link';
import { SITE_NAME, CONTACT_EMAIL, BLOG_URL } from '@/lib/site';

export const metadata = {
  title: '소개',
  alternates: { canonical: '/about/' },
  description: `${SITE_NAME}는 부산 대학생이 학교 근처에서 살 동네를 고를 수 있도록 원룸 월세 실거래가와 통학 시간을 동네별로 정리한 사이트예요.`,
};

export default function About() {
  return (
    <article className="prose">
      <h1>{SITE_NAME} 소개</h1>
      <p>
        {SITE_NAME}는 자취방을 처음 구하는 부산 대학생을 위해 만든 사이트예요. 방을 보러 다니기 전에
        &ldquo;우리 학교 다니면 어느 동네에 살면 좋을까&rdquo;를 먼저 정할 수 있도록, 학교 근처 동네들을 통학 시간과 원룸 월세로 나란히 보여 줘요.
      </p>

      <h2>무엇을 볼 수 있나요</h2>
      <ul>
        <li>학교마다 버스·지하철로 갈 수 있는 동네와 예상 통학 시간, 경로</li>
        <li>동네마다 최근 1년 동안 실제로 신고된 원룸 월세 계약의 범위와 분포</li>
        <li>편의점, 빨래방, 병원 같은 생활 편의 시설 수</li>
        <li>그 동네 지금 나와 있는 방을 볼 수 있는 네이버 부동산·다방·직방 링크</li>
      </ul>
      <p>
        숫자는 모두 공공데이터로 계산했고, 어떤 데이터와 가정을 썼는지 <Link href="/method/">계산 방법</Link>에 정리했어요.
        통학 시간은 추정치라 실제와 다를 수 있으니, 동네 페이지의 카카오맵 링크로 실제 경로도 함께 확인해 주세요.
      </p>

      <h2>운영</h2>
      <p>
        개인이 운영하는 사이트예요. 동네 페이지의 &ldquo;자취 시작할 때 필요한 것&rdquo; 칸은 쿠팡 파트너스 링크라서,
        그 링크로 구매하면 이 사이트가 쿠팡에서 일정액의 수수료를 받아요. 월세와 통학 정보는 수수료와 관계없이 같은 규칙으로 계산해요.
      </p>

      <h2>블로그</h2>
      <p>
        학교마다 근처 동네를 통학 시간과 실거래 월세로 비교한 글을 네이버 블로그에 올려요.{' '}
        <a href={BLOG_URL} target="_blank" rel="noopener noreferrer">자취동네 블로그</a>
      </p>

      <h2>문의</h2>
      <p>
        숫자가 실제와 다르거나, 빠진 학교·동네가 있거나, 더 있었으면 하는 정보가 있으면 알려 주세요.
      </p>
      <p>
        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
      </p>
    </article>
  );
}
