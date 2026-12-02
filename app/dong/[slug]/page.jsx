import { notFound } from 'next/navigation';
import Link from 'next/link';
import { RouteBar, Legend } from '@/components/Route';
import { RentLine } from '@/components/SchoolExplorer';
import StarterKit from '@/components/StarterKit';
import RoomLinks from '@/components/RoomLinks';
import { getDongs, getDongPage, MAX_MINUTES } from '@/lib/data';

export function generateStaticParams() {
  return getDongs().map((d) => ({ slug: d.slug }));
}
export const dynamicParams = false;

const ym = (s) => `${s.slice(0, 4)}년 ${Number(s.slice(4))}월`;
const won = (n) => (n == null ? '-' : n.toLocaleString('ko-KR'));

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const p = getDongPage(slug);
  if (!p) return {};
  const { dong } = p;
  return {
    title: `${dong.gu} ${dong.dong} 원룸 월세·통학 시간`,
    description: `부산 ${dong.gu} ${dong.dong}의 원룸 월세 실거래가와 부산 지역 대학교까지 통학 시간을 정리했어요.`,
  };
}

function histLabel(edges, i) {
  if (i === 0) return `${edges[0]} 미만`;
  if (i === edges.length) return `${edges.at(-1)} 이상`;
  return `${edges[i - 1]}~${edges[i]}`;
}

function kakaoRoute(dong, s) {
  return `https://map.kakao.com/link/by/traffic/${encodeURIComponent(dong.dong)},${dong.lat},${dong.lng}/${encodeURIComponent(s.name)},${s.lat},${s.lng}`;
}

const LEVEL = { many: '많은 편', mid: '보통', few: '적은 편' };

export default async function DongPage({ params }) {
  const { slug } = await params;
  const p = getDongPage(slug);
  if (!p) notFound();
  const { dong, rent, hist, histEdges, amenities, toSchools, period, house } = p;
  const maxH = hist ? Math.max(...hist, 1) : 1;
  const near = toSchools.filter((s) => s.min <= MAX_MINUTES);

  return (
    <>
      <section className="school-head">
        <p className="crumb"><Link href="/">처음으로</Link></p>
        <h1>{dong.dong} <span className="h1-sub">{dong.gu}</span></h1>
        <p>
          {near.length > 0
            ? `부산 지역 대학교 ${near.length}곳까지 ${MAX_MINUTES}분 안에 갈 수 있어요.`
            : `부산 지역 대학교까지 모두 ${MAX_MINUTES}분 넘게 걸리는 동네예요.`}
          {rent ? ` 원룸 월세 중간값은 ${rent.p50}만 원이에요.` : ''}
        </p>
      </section>

      <section className="block" aria-labelledby="h-rent">
        <h2 id="h-rent">원룸 월세</h2>
        {rent ? (
          <>
            <RentLine r={rent} />
            <p className="rent-kinds num">
              <span>보증금 중간값 {won(rent.deposit)}만 원</span>
              {rent.built && <span>건물 연식 중간값 {rent.built}년</span>}
              <span>{ym(period.from)}~{ym(period.to)} 거래 {rent.count.toLocaleString('ko-KR')}건 기준</span>
            </p>
            {rent.low && <span className="low">거래가 {rent.count}건뿐이라 숫자가 크게 흔들릴 수 있어요</span>}

            {hist && histEdges && (
              <figure className="hist">
                <div className="hist-bars" role="img" aria-label={`월세 구간별 거래 수: ${hist.map((n, i) => `${histLabel(histEdges, i)}만 원 ${n}건`).join(', ')}`}>
                  {hist.map((n, i) => (
                    <div key={i} className="hist-col">
                      <div className="hist-plot">
                        <span className="hist-bar" style={{ height: `${(n / maxH) * 100}%` }}>
                          <span className="hist-n num">{n || ''}</span>
                        </span>
                      </div>
                      <span className="hist-x num">{histLabel(histEdges, i)}</span>
                    </div>
                  ))}
                </div>
                <figcaption>월세(만 원) 구간마다 실제로 맺은 원룸 계약 수예요.</figcaption>
              </figure>
            )}

            <div className="kinds">
              {[['officetel', '오피스텔 원룸'], ['villa', '빌라(연립·다세대) 원룸']].map(([k, label]) => {
                const r = rent[k];
                return (
                  <div key={k} className="kind">
                    <h3>{label}</h3>
                    {r ? (
                      <>
                        <p className="num"><b>{r.count >= 5 ? `${r.p25}~${r.p75}만 원` : `중간값 ${r.p50}만 원`}</b></p>
                        <p className="num muted">
                          {r.count >= 5 && <>중간값 {r.p50}만 원<br /></>}
                          보증금 중간값 {won(r.deposit)}만 원<br />
                          전용 {r.area}㎡, 건물 {r.built}년 중간값<br />
                          거래 {r.count}건
                        </p>
                      </>
                    ) : (
                      <p className="muted">최근 1년 거래 기록이 없어요.</p>
                    )}
                  </div>
                );
              })}
            </div>
            {house && (
              <p className="muted small">
                참고: 단독·다가구 주택 월세 계약은 {house.count}건, 중간값 {house.p50}만 원이에요. 면적 기준을 확인하는 중이라 원룸 숫자에는 넣지 않았어요.
              </p>
            )}
          </>
        ) : (
          <p className="rent-none">최근 1년 동안 이 동네의 원룸 월세 거래 기록이 없어요.</p>
        )}
      </section>

      <RoomLinks dong={dong} />

      {amenities && (
        <section className="block" aria-labelledby="h-life">
          <h2 id="h-life">생활 편의</h2>
          <ul className="amen">
            {amenities.items.map((a) => (
              <li key={a.key}>
                <b className="num">{a.n.toLocaleString('ko-KR')}</b>
                <span>{a.label}</span>
                {a.level && <em className={`lv lv-${a.level}`}>{LEVEL[a.level]}</em>}
              </li>
            ))}
          </ul>
          {amenities.radius ? (
            <p className="muted small">
              동네 중심(가게가 모인 곳)에서 직선 {amenities.radius}m 안에 영업 중인 가게 수예요. 많은 편·적은 편은 부산 {amenities.total}개 동네 가운데 위쪽·아래쪽 4분의 1이에요.
              동네 끝자락은 중심보다 가게가 적을 수 있어요. 출처: 소상공인시장진흥공단 상가(상권)정보
            </p>
          ) : (
            <p className="muted small">소상공인시장진흥공단 상가(상권)정보에 영업 중으로 등록된 가게 수예요. 동네 넓이에 따라 차이가 커서 대략적인 분위기로 봐 주세요.</p>
          )}
        </section>
      )}

      <section className="block" aria-labelledby="h-school">
        <h2 id="h-school">부산 지역 대학교까지 통학 시간</h2>
        <Legend />
        {toSchools.length === 0 ? (
          <p className="empty">이 동네에서 계산한 통학 경로가 없어요.</p>
        ) : (
          <ol className="dong-list">
            {toSchools.map((s) => (
              <li key={s.slug} className="dong">
                <div className="dong-min num"><b>{s.min}</b><span>분</span></div>
                <div>
                  <div className="dong-title">
                    <h3><Link href={`/school/${s.slug}/`}>{s.name}</Link></h3>
                    <span>{s.kind}</span>
                  </div>
                  <RouteBar legs={s.legs} />
                  {dong.lat != null && (
                    <p className="dong-links">
                      <a href={kakaoRoute(dong, s)} target="_blank" rel="noopener noreferrer">
                        카카오맵에서 실제 경로 보기
                      </a>
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}
        <p className="muted small">공공데이터로 계산한 평일 출근 시간대 추정치예요. 계산 방법은 <Link href="/method/">여기</Link>에 정리했어요.</p>
      </section>

      <StarterKit />
    </>
  );
}
