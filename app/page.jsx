import Link from 'next/link';
import { getSchools, getSchoolPage } from '@/lib/data';
import { RouteBar } from '@/components/Route';
import SchoolSearch from '@/components/SchoolSearch';

export default function Home() {
  const schools = getSchools().sort((a, b) => a.name.localeCompare(b.name, 'ko'));

  // 첫 화면 예시: 동의대 요약에서 그대로 가져옴 (가장 가까운 동네, 30분 안에서 월세가 가장 낮은 동네)
  const deu = getSchoolPage('deu');
  const examples = (deu?.picks ?? []).slice(0, 2).map((p) => ({ p, d: deu.dongs.find((x) => x.id === p.id) }));

  return (
    <>
      <section className="home-hero">
        <h1>자취방 보러 가기 전에,<br /> 동네부터</h1>
        <p>
          부산에 있는 대학교마다 동네별 통학 시간과 원룸 월세를 한 화면에 모았어요. 버스·지하철 경로는 공공데이터로 계산했고, 월세는 실제로 신고된 계약이에요.
        </p>
      </section>

      <SchoolSearch schools={schools} />

      {examples.length > 0 && (
        <section className="home-sample" aria-labelledby="h-sample">
          <h2 id="h-sample">{deu.school.name} 학생이라면</h2>
          {examples.map(({ p, d }) => (
            <Link key={p.key} href={`/dong/${d.id}/?s=${deu.school.slug}`} className="sample-row">
              <span className="dong-min num"><b>{d.min}</b><span>분</span></span>
              <span className="sample-body">
                <span className="pick-title">{p.title}</span>
                <span className="sample-dong">{d.dong} <small>{d.gu}</small></span>
                <RouteBar legs={d.legs} />
                <span className="rent-main num">원룸 월세 중간값 <strong>{d.rent.p50}만 원</strong></span>
              </span>
            </Link>
          ))}
          <p><Link href="/school/deu/">{deu.school.name} 근처 동네 전부 보기</Link></p>
        </section>
      )}
    </>
  );
}
