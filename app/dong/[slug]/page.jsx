import { notFound } from 'next/navigation';
import Link from 'next/link';
import { Legend } from '@/components/Route';
import StarterKit from '@/components/StarterKit';
import RoomLinks from '@/components/RoomLinks';
import SchoolCommute, { MySchoolNote } from '@/components/SchoolCommute';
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
  const { dong, rent } = p;
  return {
    title: `${dong.gu} ${dong.dong} 원룸 월세·통학 시간`,
    description: rent && rent.count >= 5
      ? `부산 ${dong.gu} ${dong.dong} 원룸 월세 중간값 ${rent.p50}만 원(실거래 ${rent.count.toLocaleString('ko-KR')}건). 원룸 월세 실거래가와 부산 지역 대학교까지 통학 시간을 정리했어요.`
      : `부산 ${dong.gu} ${dong.dong}의 원룸 월세 실거래가와 부산 지역 대학교까지 통학 시간을 정리했어요.`,
    alternates: { canonical: `/dong/${slug}/` },
  };
}

function histLabel(edges, i) {
  if (i === 0) return `${edges[0]} 미만`;
  if (i === edges.length) return `${edges.at(-1)} 이상`;
  return `${edges[i - 1]}~${edges[i]}`;
}

const LEVEL = { many: '많은 편', mid: '보통', few: '적은 편' };

// 받침 있으면 "은", 없으면 "는"
const eunNeun = (w) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c <= 11171 && c % 28 ? '은' : '는'; };
const fmtMed = (v) => (Number.isInteger(v) ? v : v.toFixed(1));

// 생활 편의 한 줄 요약: 부산 동네들과 비교해 많은 편·적은 편인 것만 이름으로
function amenSummary(items) {
  const names = (lv) => items.filter((a) => a.level === lv).map((a) => a.label);
  const many = names('many');
  const few = names('few');
  const part = (list, word) => `${list.join(', ')}${eunNeun(list.at(-1))} ${word}`;
  const head = '부산 동네들과 비교하면';
  const rest = many.length + few.length < items.length ? ' 나머지는 보통이에요.' : '';
  if (!many.length && !few.length) return `${head} 모두 보통 수준이에요.`;
  if (many.length === items.length) return `${head} 모두 많은 편이에요.`;
  if (few.length === items.length) return `${head} 모두 적은 편이에요.`;
  if (many.length && few.length) return `${head} ${part(many, '많은 편이고')}, ${part(few, '적은 편이에요.')}${rest}`;
  if (many.length) return `${head} ${part(many, '많은 편이에요.')}${rest}`;
  return `${head} ${part(few, '적은 편이에요.')}${rest}`;
}

// 월세 분포 막대가 "보통" 범위(25%~75%)에 걸치는지. 구간 i = [앞 경계, 뒤 경계) 만 원
function inRange(edges, i, lo, hi) {
  const a = i === 0 ? -Infinity : edges[i - 1];
  const b = i === edges.length ? Infinity : edges[i];
  return a <= hi && b > lo;
}

// 방 종류 비교 표의 줄: [항목, 값 만드는 함수]
const KIND_ROWS = [
  ['월세 보통', (r) => (r.count >= 5 ? `${r.p25}~${r.p75}만 원` : '거래가 적어 범위 없음')],
  ['월세 중간값', (r) => `${r.p50}만 원`],
  ['보증금 중간값', (r) => `${won(r.deposit)}만 원`],
  ['전용 면적 중간값', (r) => (r.area != null ? `${r.area}㎡` : '-')],
  ['건물 연식 중간값', (r) => (r.built != null ? `${r.built}년` : '-')],
  ['거래', (r) => `${r.count.toLocaleString('ko-KR')}건`],
];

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
        <MySchoolNote toSchools={toSchools.map((s) => ({ slug: s.slug, name: s.name, min: s.min }))} />
      </section>

      <section className="block" aria-labelledby="h-rent">
        <h2 id="h-rent">원룸 월세</h2>
        {rent ? (
          <>
            <div className="rent-hero">
              <p className="rent-big num"><b>{rent.p50}</b>만 원</p>
              <p className="rent-big-label">원룸 월세 중간값</p>
              <p className="rent-sub num">
                {rent.count >= 5 && <span>보통 <b>{rent.p25}~{rent.p75}만 원</b></span>}
                <span>보증금 중간값 {won(rent.deposit)}만 원</span>
                {rent.built && <span>건물 연식 중간값 {rent.built}년</span>}
              </p>
              <p className="rent-period num">{ym(period.from)}~{ym(period.to)}에 신고된 원룸 월세 계약 {rent.count.toLocaleString('ko-KR')}건 기준</p>
              {rent.low && <span className="low">거래가 {rent.count}건뿐이라 숫자가 크게 흔들릴 수 있어요</span>}

              {hist && histEdges && (
                <figure className="hist">
                  <div className="hist-bars" role="img" aria-label={`월세 구간별 거래 수: ${hist.map((n, i) => `${histLabel(histEdges, i)}만 원 ${n}건`).join(', ')}`}>
                    {hist.map((n, i) => (
                      <div key={i} className={`hist-col${rent.count >= 5 && inRange(histEdges, i, rent.p25, rent.p75) ? ' on' : ''}`}>
                        <div className="hist-plot">
                          <span className="hist-bar" style={{ height: `${(n / maxH) * 100}%` }}>
                            <span className="hist-n num">{n || ''}</span>
                          </span>
                        </div>
                        <span className="hist-x num">{histLabel(histEdges, i)}</span>
                      </div>
                    ))}
                  </div>
                  <figcaption>
                    월세(만 원) 구간마다 실제로 맺은 원룸 계약 수예요.
                    {rent.count >= 5 && ` 진한 막대는 "보통"(${rent.p25}~${rent.p75}만 원)이 걸쳐 있는 구간이에요. 보통은 계약을 월세 순으로 줄 세웠을 때 가운데 절반이 들어가는 범위예요.`}
                  </figcaption>
                </figure>
              )}
            </div>

            <table className="kinds-table num">
              <caption>방 종류별로 보면</caption>
              <thead>
                <tr><th scope="col"><span className="sr">항목</span></th><th scope="col">오피스텔 원룸</th><th scope="col">빌라(연립·다세대) 원룸</th></tr>
              </thead>
              <tbody>
                {KIND_ROWS.map(([label, f]) => (
                  <tr key={label}>
                    <th scope="row">{label}</th>
                    {['officetel', 'villa'].map((k) => <td key={k}>{rent[k] ? f(rent[k]) : '거래 없음'}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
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
          {amenities.radius ? (
            <>
              <p className="amen-summary">{amenSummary(amenities.items)}</p>
              <ul className="amen-rows">
                {amenities.items.map((a) => (
                  <li key={a.key} className={`lv-row lv-${a.level}`}>
                    <span className="amen-label">{a.label}</span>
                    <span className="amen-n num"><b>{a.n.toLocaleString('ko-KR')}</b>곳</span>
                    <span className="amen-track" aria-hidden="true">
                      <i className="amen-mid" />
                      <i className="amen-dot" style={{ left: `${Math.round(a.pos * 100)}%` }} />
                    </span>
                    <span className="amen-lv">{LEVEL[a.level]}<small className="num">부산 중간값 {fmtMed(a.median)}곳</small></span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <ul className="amen">
              {amenities.items.map((a) => (
                <li key={a.key}>
                  <b className="num">{a.n.toLocaleString('ko-KR')}</b>
                  <span>{a.label}</span>
                </li>
              ))}
            </ul>
          )}
          {amenities.radius ? (
            <p className="muted small">
              동네 중심(가게가 모인 곳)에서 직선 {amenities.radius}m 안에 영업 중인 가게 수예요. 막대의 점은 부산 {amenities.total}개 동네 가운데 이 동네가 어디쯤인지 보여 줘요(오른쪽일수록 많음). 위쪽 4분의 1이면 많은 편, 아래쪽 4분의 1이면 적은 편, 가운데 칠한 부분이 보통이에요.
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
          <SchoolCommute dong={{ dong: dong.dong, lat: dong.lat, lng: dong.lng }} toSchools={toSchools} />
        )}
        <p className="muted small">공공데이터로 계산한 평일 출근 시간대 추정치예요. 계산 방법은 <Link href="/method/">여기</Link>에 정리했어요.</p>
      </section>

      <StarterKit />
    </>
  );
}
