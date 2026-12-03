import { notFound } from 'next/navigation';
import Link from 'next/link';
import SchoolExplorer from '@/components/SchoolExplorer';
import { RouteBar } from '@/components/Route';
import { getSchools, getSchoolPage, getMeta, MAX_MINUTES } from '@/lib/data';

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
  return {
    title: `${n} 근처 자취방 동네 비교`,
    description: `${n}까지 통학 시간과 원룸 월세 실거래가를 동네별로 비교해요. 가장 가까운 동네, 월세가 낮은 동네를 한눈에 봐요.`,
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
        <p>
          학교까지 {MAX_MINUTES}분 안에 갈 수 있는 부산 동네 {dongs.length}곳을 통학 시간과 원룸 월세로 비교해요.
          월세는 {ym(meta.rentPeriod.from)}부터 {ym(meta.rentPeriod.to)}까지 실제로 신고된 계약이에요.
        </p>
      </section>

      {picks.length > 0 && (
        <section className="picks" aria-label="한눈에 보기">
          {picks.map((p) => {
            const d = byId[p.id];
            return (
              <Link key={p.key} href={`/dong/${d.id}/?s=${school.slug}`} className="pick">
                <span className="pick-title">{p.title}</span>
                <span className="pick-dong">{d.dong}<small>{d.gu}</small></span>
                <RouteBar legs={d.legs} showText={false} compact />
                <span className="pick-nums num">
                  <span><b>{d.min}</b>분</span>
                  <span>월세 중간값 <b>{d.rent.p50}</b>만 원</span>
                </span>
                {p.track && (
                  <span className="pick-track">
                    <span className="pick-track-label">{p.track.label}</span>
                    <span className="amen-track" aria-hidden="true">
                      <i className="amen-mid" />
                      <i className="amen-dot" style={{ left: `${Math.round(p.track.pos * 100)}%` }} />
                    </span>
                    <span className="pick-track-ends" aria-hidden="true"><span>{p.track.left}</span><span>{p.track.right}</span></span>
                  </span>
                )}
                {p.note && <span className="pick-note">{p.note}</span>}
              </Link>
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
          <p>원룸 거래가 30건 이상인 동네 가운데서, 세 장이 서로 겹치지 않게 골랐어요. 카드 안 막대의 점은 같은 조건의 동네들 가운데 이 동네가 어디쯤인지 보여 줘요(같은 값인 동네가 여럿이면 그 가운데쯤).</p>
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
