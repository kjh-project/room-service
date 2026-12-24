import { notFound } from 'next/navigation';
import Link from 'next/link';
import SchoolExplorer from '@/components/SchoolExplorer';
import AnswerCard from '@/components/AnswerCard';
import { getSchools, getSchoolPage, getMeta, MAX_MINUTES } from '@/lib/data';
import { schoolShort } from '@/lib/schoolShort';

export function generateStaticParams() {
  return getSchools().map((s) => ({ slug: s.slug }));
}
export const dynamicParams = false;

const ym = (s) => `${s.slice(0, 4)}년 ${Number(s.slice(4))}월`;

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const page = getSchoolPage(slug);
  if (!page) return {};
  const n = page.school.name;
  const short = schoolShort(n);
  const full = n.replace(/\s*\((.*?)\)/, ' $1');
  const both = short === n ? n : `${full}(${short})`;
  const pick = page.picks?.find((x) => x.key === 'nearest');
  const d = pick && page.dongs.find((x) => x.id === pick.id);
  const eun = (w) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c <= 11171 && c % 28 ? '은' : '는'; };
  const near = d
    ? ` ${pick.closer ? '거래가 30건 이상인 동네 가운데 ' : ''}가장 가까운 ${d.dong}${eun(d.dong)} ${d.legs.every((l) => l.m === 'walk') ? '걸어서 ' : ''}약 ${d.min}분, 원룸 월세 중간값 ${d.rent.p50}만 원이에요.`
    : '';
  return {
    title: `${short} 자취방 동네 비교: 원룸 월세·통학 시간`,
    description: `${both} 근처 자취방, 어느 동네가 좋을까요?${near} 학교까지 ${MAX_MINUTES}분 안 동네 ${page.dongs.length}곳의 원룸 월세 실거래가와 통학 시간을 비교해요.`,
    alternates: { canonical: `/school/${slug}/` },
  };
}

export default async function SchoolPage({ params }) {
  const { slug } = await params;
  const page = getSchoolPage(slug);
  if (!page) notFound();
  const meta = getMeta();
  const { school, dongs, accessStops, picks } = page;
  const byId = Object.fromEntries(dongs.map((d) => [d.id, d]));

  return (
    <div className="wide">
      <section className="school-head">
        <p className="crumb"><Link href="/">학교 바꾸기</Link></p>
        <h1>{school.name} 근처, 어느 동네에 살까</h1>
        <p>{schoolShort(school.name)} 자취방 구할 때, 학교까지 {MAX_MINUTES}분 안 동네 {dongs.length}곳을 통학 시간과 원룸 월세로 비교해요.</p>
        <p className="head-meta">월세: {ym(meta.rentPeriod.from)}~{ym(meta.rentPeriod.to)} 실제 신고된 계약 · 통학 시간: 공공데이터로 계산한 추정치</p>
      </section>

      {/* 맨 위 세 장: 동네 이름과 두 숫자(통학 시간·월세)만 크게 */}
      {picks.length > 0 && (
        <section className="answers answers-3" aria-label="먼저 볼 만한 동네 세 곳">
          {picks.map((p) => {
            const d = byId[p.id];
            return (
              <AnswerCard
                key={p.key}
                href={`/dong/${d.id}/?s=${school.slug}`}
                title={p.title}
                dong={d.dong}
                gu={d.gu}
                min={d.min}
                walkOnly={d.legs.every((l) => l.m === 'walk')}
                rent={d.rent.p50}
                note={p.note}
              />
            );
          })}
        </section>
      )}
      {picks.length > 0 && (
        <details className="picks-how">
          <summary>세 동네는 어떻게 골랐나요?</summary>
          <ul>
            {picks.map((p) => <li key={p.key}><b>{p.title}</b>: {p.rule}</li>)}
          </ul>
          <p>원룸 거래가 30건 이상인 동네 가운데서, 세 장이 서로 겹치지 않게 골랐어요.</p>
        </details>
      )}

      <SchoolExplorer school={school} dongs={dongs} highlight={picks.map((p) => p.id)} />

      <details className="note-box">
        <summary>통학 시간과 월세는 이렇게 계산했어요</summary>
        <p>
          통학 시간은 평일 출근 시간대를 기준으로 공공데이터로 계산한 추정치예요. 동네 중심에서 가까운 정류장·역까지 걷고, 버스·마을버스·지하철을
          타고(갈아타기 포함), 학교까지 걷는 경로 중 가장 빠른 것을 골랐어요. 실제 시간은 날씨와 교통 상황에 따라 달라지니 동네 페이지의 카카오맵 경로도 함께 확인해 보세요.
        </p>
        <p>
          학교에 내리는 곳은 이름에 학교 이름이 들어간 정류장·역으로 잡았어요
          {Array.isArray(accessStops) && accessStops.length ? ` (${accessStops.join(', ')})` : ''}. 학교까지 걷는 시간은 교육부 자료의 학교
          기준점까지 계산해서, 건물 위치에 따라 몇 분 차이가 날 수 있어요.
        </p>
        <p>
          원룸 월세는 오피스텔과 빌라(연립·다세대) 중 전용면적 33㎡ 이하의 신규 월세 계약만 모았어요. 보증금이 월세의 240배를 넘는 반전세 계약은
          월세가 낮게 보이는 착시가 생겨서 따로 뺐어요. "보통"은 거래된 계약 가운데 가운데 절반(하위 25%~상위 25%)의 범위예요.
        </p>
        <p>쓴 숫자와 데이터는 <Link href="/method/">계산 방법</Link>에 모두 정리했어요.</p>
      </details>
    </div>
  );
}
