import Link from 'next/link';
import { getSchools, getSchoolPage } from '@/lib/data';
import SchoolSearch from '@/components/SchoolSearch';

export const metadata = { alternates: { canonical: '/' } };

export default function Home() {
  const schools = getSchools().sort((a, b) => a.name.localeCompare(b.name, 'ko'));

  // 학교마다 "가장 가까운 동네" 한 줄 답 (학교 페이지 맨 위 첫 카드와 같은 동네)
  const answers = {};
  for (const s of schools) {
    const page = getSchoolPage(s.slug);
    const p = page?.picks?.find((x) => x.key === 'nearest');
    const d = p && page.dongs.find((x) => x.id === p.id);
    answers[s.slug] = {
      count: page?.dongs.length ?? 0,
      near: d ? { closer: p.closer, dong: d.dong, min: d.min, rent: d.rent.p50, walkOnly: d.legs.every((l) => l.m === 'walk') } : null,
    };
  }

  return (
    <>
      <section className="home-hero">
        <h1>자취방 보러 가기 전에,<br /> 동네부터</h1>
        <p>부산 대학교마다, 학교까지 몇 분 걸리는지와 원룸 월세가 얼마인지 동네별로 비교해요.</p>
      </section>

      <SchoolSearch schools={schools} answers={answers} />

      <p className="home-source">
        월세는 국토교통부에 실제로 신고된 원룸 계약이고, 통학 시간은 버스·지하철 공공데이터로 계산한 추정치예요. <Link href="/method/">계산 방법</Link>
      </p>
    </>
  );
}
