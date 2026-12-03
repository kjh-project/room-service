import Link from 'next/link';
import { getSchools, getSchoolPage } from '@/lib/data';
import AnswerCard from '@/components/AnswerCard';
import SchoolSearch from '@/components/SchoolSearch';

export default function Home() {
  const schools = getSchools().sort((a, b) => a.name.localeCompare(b.name, 'ko'));

  // 첫 화면 예시: 동의대 요약에서 그대로 가져옴 (가장 가까운 동네, 30분 안에서 월세가 가장 낮은 동네)
  const deu = getSchoolPage('deu');
  const examples = (deu?.picks ?? []).slice(0, 2).map((p) => ({ p, d: deu.dongs.find((x) => x.id === p.id) }));

  return (
    <>
      {/* 맨 위에서 바로 "답"을 보여 줌: 동의대 학생 예시 두 동네 */}
      <section className="home-hero">
        <h1>자취방 보러 가기 전에,<br /> 동네부터</h1>
        <p>학교까지 몇 분 걸리는지, 원룸 월세는 얼마인지 동네별로 비교해요.</p>
        {examples.length > 0 && (
          <div className="home-answer">
            <p className="home-answer-q">예를 들어 <b>{deu.school.name}</b> 학생이라면</p>
            <div className="answers">
              {examples.map(({ p, d }) => (
                <AnswerCard
                  key={p.key}
                  href={`/dong/${d.id}/?s=${deu.school.slug}`}
                  title={p.title}
                  dong={d.dong}
                  gu={d.gu}
                  min={d.min}
                  walkOnly={d.legs.every((l) => l.m === 'walk')}
                  rent={d.rent.p50}
                />
              ))}
            </div>
            <p className="home-answer-more"><Link href="/school/deu/">{deu.school.name} 근처 동네 {deu.dongs.length}곳 전부 보기 ›</Link></p>
          </div>
        )}
      </section>

      <SchoolSearch schools={schools} />

      <p className="home-source">
        월세는 국토교통부에 실제로 신고된 원룸 계약이고, 통학 시간은 버스·지하철 공공데이터로 계산한 추정치예요. <Link href="/method/">계산 방법</Link>
      </p>
    </>
  );
}
