'use client';
// 학교를 기준으로 동네를 실제 위치에 점으로 찍고, 통학 시간으로 색칠한 지도 (배경 지도 없이 위치 관계만)
import { useEffect, useState } from 'react';
import Link from 'next/link';

// 폰처럼 좁은 화면에서는 세로로 긴 지도로 그려야 글씨가 읽힘
function useNarrow() {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 560px)');
    const on = () => setNarrow(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return narrow;
}

export const TIME_BANDS = [
  { max: 20, color: '#0b6b5a', label: '20분 안' },
  { max: 30, color: '#3a9480', label: '30분 안' },
  { max: 40, color: '#79b5a5', label: '40분 안' },
  { max: 50, color: '#b2d4ca', label: '50분 안' },
  { max: 60, color: '#dbe9e4', label: '60분 안' },
];
const bandOf = (min) => TIME_BANDS.find((b) => min <= b.max) ?? TIME_BANDS.at(-1);

export default function CommuteMap({ school, dongs, visible, highlight = [] }) {
  const narrow = useNarrow();
  const pts = dongs.filter((d) => d.lat != null);
  if (!pts.length || school.lat == null) return null;
  // 지금 조건에 맞는 동네에 맞춰 확대 (너무 적으면 가까운 순 8곳까지는 넣음)
  const inView = pts.filter((d) => visible.has(d.id));
  const frame = inView.length >= 8 ? inView : [...pts].sort((a, b) => a.min - b.min).slice(0, Math.max(8, inView.length));

  // 위도·경도 → 화면 좌표 (부산 정도 범위라 단순 투영으로 충분)
  const lat0 = school.lat;
  const k = Math.cos((lat0 * Math.PI) / 180);
  const xs = [...frame.map((d) => (d.lng - school.lng) * k), 0];
  const ys = [...frame.map((d) => -(d.lat - school.lat)), 0];
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const W = narrow ? 380 : 800, H = narrow ? 460 : 520, pad = narrow ? 24 : 36;
  const s = Math.min((W - pad * 2) / (maxX - minX || 1), (H - pad * 2) / (maxY - minY || 1));
  const ox = (W - (maxX - minX) * s) / 2, oy = (H - (maxY - minY) * s) / 2;
  const P = (lat, lng) => [ox + ((lng - school.lng) * k - minX) * s, oy + (-(lat - school.lat) - minY) * s];
  const r = (d) => (narrow ? 3 : 4) + Math.min(narrow ? 7 : 10, Math.sqrt(d.rent?.count ?? 0) / 3);
  const [sx, sy] = P(school.lat, school.lng);
  const hl = new Set(highlight);

  // 동네 이름: 요약에 나온 동네 → 가까운 순으로 붙이되, 이미 붙인 이름과 겹치면 건너뜀
  const boxes = [[sx + 10, sy - 26, sx + 14 + school.name.length * 14, sy - 6]];
  const labeled = new Map(); // id → 'r'(오른쪽) | 'l'(왼쪽)
  const order = [...highlight.map((id) => pts.find((d) => d.id === id)).filter(Boolean), ...[...inView].sort((a, b) => a.min - b.min)];
  for (const d of order) {
    if (labeled.has(d.id) || labeled.size >= (narrow ? 8 : 12)) continue;
    const [x, y] = P(d.lat, d.lng);
    if (x < 0 || x > W || y < 0 || y > H) continue;
    const w = d.dong.length * 13.5 + 4;
    const right = [x + r(d) + 2, y - 10, x + r(d) + 2 + w, y + 7];
    const left = [x - r(d) - 2 - w, y - 10, x - r(d) - 2, y + 7];
    const hits = (bx) => bx[0] < 0 || bx[2] > W || boxes.some((o) => bx[0] < o[2] && bx[2] > o[0] && bx[1] < o[3] && bx[3] > o[1]);
    const side = !hits(right) ? 'r' : !hits(left) ? 'l' : null;
    if (!side) continue;
    boxes.push(side === 'r' ? right : left);
    labeled.set(d.id, side);
  }

  return (
    <figure className="map">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${school.name}을 기준으로 동네 위치와 통학 시간을 색으로 나타낸 지도`}>
        {[...pts].sort((a, b) => b.min - a.min).map((d) => {
          const [x, y] = P(d.lat, d.lng);
          const on = visible.has(d.id);
          return (
            <Link key={d.id} href={`/dong/${d.id}/?s=${school.slug}`} className={`map-dot${on ? '' : ' off'}`} aria-label={`${d.dong} ${d.min}분`}>
              <title>{`${d.dong}(${d.gu}) 통학 ${d.min}분${d.rent ? `, 원룸 월세 중간값 ${d.rent.p50}만 원` : ''}`}</title>
              <circle cx={x} cy={y} r={r(d)} fill={bandOf(d.min).color} stroke={hl.has(d.id) ? '#15201c' : '#ffffff'} strokeWidth={hl.has(d.id) ? 2.5 : 1.2} />
              {labeled.has(d.id) && on && (
                labeled.get(d.id) === 'r'
                  ? <text x={x + r(d) + 4} y={y + 4} className="map-label">{d.dong}</text>
                  : <text x={x - r(d) - 4} y={y + 4} className="map-label" textAnchor="end">{d.dong}</text>
              )}
            </Link>
          );
        })}
        <g className="map-school" aria-hidden="true">
          <rect x={sx - 9} y={sy - 9} width="18" height="18" rx="3" transform={`rotate(45 ${sx} ${sy})`} />
          <text x={sx + 14} y={sy - 10}>{school.name}</text>
        </g>
      </svg>
      <figcaption>
        <ul className="map-key">
          {TIME_BANDS.map((b) => <li key={b.max}><i style={{ background: b.color }} />{b.label}</li>)}
        </ul>
        <span>점 크기는 원룸 거래 수예요. 점을 누르면 그 동네를 자세히 볼 수 있어요. 위치는 실제 방향과 거리 그대로예요.</span>
      </figcaption>
    </figure>
  );
}
