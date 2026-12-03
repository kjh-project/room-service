'use client';
// 학교를 기준으로 동네를 실제 위치에 점으로 찍고, 통학 시간으로 색칠한 지도 (배경 지도 없이 위치 관계만)
// 확대·이동: +/− 버튼(학교를 중심으로), 마우스 휠(넓은 화면 옆 지도에서는 그냥, 그 밖에는 Ctrl+휠), 끌어서 옮기기, 두 번 눌러 확대
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';

// 화면 폭에 따라 지도 모양을 바꿈: 폰(세로로 긴 지도) / 보통 / 넓은 PC(목록 옆에 붙는 지도)
function useMode() {
  const [mode, setMode] = useState('mid');
  useEffect(() => {
    const narrow = window.matchMedia('(max-width: 560px)');
    const side = window.matchMedia('(min-width: 1100px)');
    const on = () => setMode(narrow.matches ? 'narrow' : side.matches ? 'side' : 'mid');
    on();
    narrow.addEventListener('change', on);
    side.addEventListener('change', on);
    return () => {
      narrow.removeEventListener('change', on);
      side.removeEventListener('change', on);
    };
  }, []);
  return mode;
}

const SIZE = {
  narrow: { W: 380, H: 460, pad: 24 },
  mid: { W: 800, H: 520, pad: 36 },
  side: { W: 640, H: 680, pad: 32 },
};
const Z_MAX = 8;
const RINGS_KM = [2, 5, 10];

// 통학 시간 색: 가까울수록 진한 초록, 멀수록 노랑 → 주황 → 빨강 (색이 서로 다르고, 밝기도 달라서 색 구별이 어려워도 순서가 보이게)
export const TIME_BANDS = [
  { max: 20, color: '#0a6b47', label: '20분 안' },
  { max: 30, color: '#2f9e8f', label: '30분 안' },
  { max: 40, color: '#e2b93b', label: '40분 안' },
  { max: 50, color: '#ee8a3c', label: '50분 안' },
  { max: 60, color: '#d1495b', label: '60분 안' },
];
const bandOf = (min) => TIME_BANDS.find((b) => min <= b.max) ?? TIME_BANDS.at(-1);

const overlap = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
const HOME = { z: 1, tx: 0, ty: 0 };

export default function CommuteMap({ school, dongs, visible, highlight = [], focusId = null }) {
  const mode = useMode();
  const { W, H, pad } = SIZE[mode];
  const pts = useMemo(() => dongs.filter((d) => d.lat != null), [dongs]);
  const inView = useMemo(() => pts.filter((d) => visible.has(d.id)), [pts, visible]);
  const frameKey = `${mode}|${inView.map((d) => d.id).join(',')}`;

  // 확대 상태: 화면 좌표 = 기본 좌표 × z + (tx, ty)
  const [view, setView] = useState(HOME);
  useEffect(() => setView(HOME), [frameKey]); // 조건이 바뀌면 처음 모습으로
  const [hover, setHover] = useState(null);
  const [hint, setHint] = useState(false);
  const svgRef = useRef(null);
  const drag = useRef({ pointers: new Map(), moved: false, last: null, pinch: null });

  const clamp = useCallback(
    (v) => {
      const z = Math.min(Z_MAX, Math.max(1, v.z));
      return { z, tx: Math.min(0, Math.max(W - W * z, v.tx)), ty: Math.min(0, Math.max(H - H * z, v.ty)) };
    },
    [W, H]
  );
  // (px, py) 화면 위치를 고정한 채로 배율을 f배
  const zoomAt = useCallback(
    (f, px = W / 2, py = H / 2) =>
      setView((v) => {
        const z = Math.min(Z_MAX, Math.max(1, v.z * f));
        const k = z / v.z;
        return clamp({ z, tx: px - (px - v.tx) * k, ty: py - (py - v.ty) * k });
      }),
    [W, H, clamp]
  );
  // 마우스·손가락 위치 → 지도(viewBox) 좌표
  const toSvg = (e) => {
    // 화면 높이에 맞춰 지도가 가운데 정렬로 줄어든 경우(여백 생김)까지 계산
    const rect = svgRef.current.getBoundingClientRect();
    const sc = Math.min(rect.width / W, rect.height / H);
    const offX = (rect.width - W * sc) / 2, offY = (rect.height - H * sc) / 2;
    return [(e.clientX - rect.left - offX) / sc, (e.clientY - rect.top - offY) / sc];
  };

  // 휠 확대: 페이지 스크롤을 막아야 해서 passive가 아닌 리스너로 붙임
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    let timer;
    const onWheel = (e) => {
      if (mode !== 'side' && !e.ctrlKey) {
        // 페이지를 내리다 지도 위를 지나갈 때 지도가 멋대로 확대되지 않게
        setHint(true);
        clearTimeout(timer);
        timer = setTimeout(() => setHint(false), 1400);
        return;
      }
      e.preventDefault();
      const [px, py] = toSvg(e);
      zoomAt(e.deltaY < 0 ? 1.25 : 0.8, px, py);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
      clearTimeout(timer);
    };
  });

  const onPointerDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const st = drag.current;
    st.pointers.set(e.pointerId, toSvg(e));
    if (st.pointers.size === 1) {
      st.moved = false;
      st.last = toSvg(e);
    }
  };
  const onPointerMove = (e) => {
    const st = drag.current;
    if (!st.pointers.has(e.pointerId)) return;
    const p = toSvg(e);
    st.pointers.set(e.pointerId, p);
    if (st.pointers.size === 2) {
      // 두 손가락: 벌린 만큼 확대
      const [a, b] = [...st.pointers.values()];
      const dist = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (st.pinch) zoomAt(dist / st.pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      st.pinch = dist;
      st.moved = true;
      return;
    }
    const [dx, dy] = [p[0] - st.last[0], p[1] - st.last[1]];
    if (!st.moved && Math.hypot(dx, dy) < 4) return;
    if (!st.moved) svgRef.current.setPointerCapture?.(e.pointerId);
    st.moved = true;
    st.last = p;
    setView((v) => clamp({ ...v, tx: v.tx + dx, ty: v.ty + dy }));
  };
  const onPointerUp = (e) => {
    const st = drag.current;
    st.pointers.delete(e.pointerId);
    if (st.pointers.size < 2) st.pinch = null;
    if (st.pointers.size === 1) st.last = [...st.pointers.values()][0];
  };
  // 끌어서 옮긴 뒤 손을 뗄 때 점(링크)이 눌리지 않게
  const onClickCapture = (e) => {
    if (drag.current.moved) {
      e.preventDefault();
      e.stopPropagation();
      drag.current.moved = false;
    }
  };
  const onDoubleClick = (e) => {
    e.preventDefault();
    const [px, py] = toSvg(e);
    zoomAt(2, px, py);
  };

  if (!pts.length || school.lat == null) return null;

  // 지금 조건에 맞는 동네에 맞춰 기본 화면을 잡음 (너무 적으면 가까운 순 8곳까지는 넣음)
  const frame = inView.length >= 8 ? inView : [...pts].sort((a, b) => a.min - b.min).slice(0, Math.max(8, inView.length));
  // 위도·경도 → 화면 좌표 (부산 정도 범위라 단순 투영으로 충분)
  const k = Math.cos((school.lat * Math.PI) / 180);
  const xs = [...frame.map((d) => (d.lng - school.lng) * k), 0];
  const ys = [...frame.map((d) => -(d.lat - school.lat)), 0];
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const s = Math.min((W - pad * 2) / (maxX - minX || 1), (H - pad * 2) / (maxY - minY || 1));
  const ox = (W - (maxX - minX) * s) / 2, oy = (H - (maxY - minY) * s) / 2;
  const { z, tx, ty } = view;
  const P = (lat, lng) => [(ox + ((lng - school.lng) * k - minX) * s) * z + tx, (oy + (-(lat - school.lat) - minY) * s) * z + ty];
  // 점 크기: 모두 같게(위 카드의 세 동네만 조금 크게), 확대하면 조금만 커짐 (점끼리 벌어져야 보기 쉬워서)
  const grow = Math.pow(z, 0.35);
  const hl = new Set(highlight);
  const r = (d) => ((mode === 'narrow' ? 5 : 6) + (hl.has(d.id) ? 2 : 0)) * grow;
  const [sx, sy] = P(school.lat, school.lng);
  // 학교 이름표: 어두운 바탕에 흰 글씨. 위·아래·오른쪽·왼쪽 중 가까운 동네 점을 가장 적게 가리는 자리에
  const tagW = school.name.length * 15 + 22;
  const tagSpots = [
    [sx - tagW / 2, sy - 52, sx + tagW / 2, sy - 24],
    [sx - tagW / 2, sy + 24, sx + tagW / 2, sy + 52],
    [sx + 26, sy - 14, sx + 26 + tagW, sy + 14],
    [sx - 26 - tagW, sy - 14, sx - 26, sy + 14],
  ];
  const tagCost = (b) =>
    (b[0] < 0 || b[2] > W || b[1] < 0 || b[3] > H ? 100 : 0) +
    pts.filter((d) => visible.has(d.id)).filter((d) => {
      const [x, y] = P(d.lat, d.lng);
      return x > b[0] - 8 && x < b[2] + 8 && y > b[1] - 8 && y < b[3] + 8;
    }).length;
  const tag = tagSpots.reduce((best, b) => (tagCost(b) < tagCost(best) ? b : best));
  const inside = (x, y) => x > -20 && x < W + 20 && y > -20 && y < H + 20;
  const pos = new Map(pts.map((d) => [d.id, P(d.lat, d.lng)]));
  const byId = new Map(pts.map((d) => [d.id, d]));

  // 이름 붙이기: 짚은 동네와 위 카드의 세 동네는 꼭, 그다음 가까운 동네부터 붙임.
  // 이름끼리, 그리고 다른 점과 겹치는 자리는 피하고, 네 방향 다 막히면 그 이름은 건너뜀
  const ringLabels = RINGS_KM.map((km) => [km, sy - (km / 111) * s * z - 4]).filter(([, y]) => y > 12 && y < H);
  const boxes = [tag, [sx - 16, sy - 16, sx + 16, sy + 16], ...ringLabels.map(([, y]) => [sx - 18, y - 11, sx + 18, y + 2])];
  const dotBoxes = inView
    .filter((d) => inside(...pos.get(d.id)))
    .map((d) => {
      const [x, y] = pos.get(d.id);
      const rr = r(d);
      return [d.id, [x - rr, y - rr, x + rr, y + rr]];
    });
  const must = [...new Set([hover, focusId, ...highlight].filter(Boolean))];
  // 처음 화면은 위 카드의 세 동네만, 확대하면 가까운 동네부터 더 (자리가 있을 때만)
  const cap = z < 1.4 ? 0 : Math.round(5 * z);
  const extra = [...inView].sort((a, b) => a.min - b.min).map((d) => d.id);
  const labels = new Map(); // id → [x, y, anchor]
  let extraCount = 0;
  for (const id of [...new Set([...must, ...extra])]) {
    const forced = must.includes(id);
    if (!forced && extraCount >= cap) break;
    const d = byId.get(id);
    if (!d || (!forced && !visible.has(id))) continue;
    const [x, y] = pos.get(id);
    if (!inside(x, y)) continue;
    const w = d.dong.length * 13.5 + 4;
    const rr = r(d);
    const cands = [
      [[x + rr + 3, y - 10, x + rr + 3 + w, y + 7], [x + rr + 5, y + 4, 'start']],
      [[x - rr - 3 - w, y - 10, x - rr - 3, y + 7], [x - rr - 5, y + 4, 'end']],
      [[x - w / 2, y - rr - 20, x + w / 2, y - rr - 3], [x, y - rr - 7, 'middle']],
      [[x - w / 2, y + rr + 3, x + w / 2, y + rr + 20], [x, y + rr + 16, 'middle']],
    ];
    const free = (bx, withDots) =>
      bx[0] >= 0 && bx[2] <= W && bx[1] >= 0 && bx[3] <= H &&
      !boxes.some((o) => overlap(bx, o)) &&
      (!withDots || !dotBoxes.some(([oid, o]) => oid !== id && overlap(bx, o)));
    let spot = cands.find(([bx]) => free(bx, true));
    if (!spot && forced) spot = cands.find(([bx]) => free(bx, false));
    if (!spot) continue;
    boxes.push(spot[0]);
    labels.set(id, spot[1]);
    if (!forced) extraCount++;
  }

  // 그리는 순서: 먼 동네부터, 짚은 동네는 맨 위
  const front = new Set([hover, focusId].filter(Boolean));
  const order = [...pts].sort((a, b) => front.has(a.id) - front.has(b.id) || b.min - a.min);
  const zoomed = z > 1.01;

  return (
    <figure className={`map map-${mode}`}>
      <div className="map-stage">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={`${school.name}을 기준으로 동네 위치와 통학 시간을 색으로 나타낸 지도`}
          className={zoomed ? 'zoomed' : undefined}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onClickCapture={onClickCapture}
          onDoubleClick={onDoubleClick}
        >
          <rect width={W} height={H} className="map-bg" />
          {/* 학교에서 직선거리 2·5·10km 동그라미: 거리 감을 잡게 (확대하면 같이 커짐) */}
          <g className="map-rings" aria-hidden="true">
            {RINGS_KM.map((km) => <circle key={km} cx={sx} cy={sy} r={(km / 111) * s * z} />)}
          </g>
          {order.map((d) => {
            const [x, y] = pos.get(d.id);
            const on = visible.has(d.id);
            // 조건에 안 맞는 동네는 아예 안 그림 (흐리게 남겨 두면 복잡해 보여서)
            if (!inside(x, y) || (!on && !front.has(d.id))) return null;
            const strong = hl.has(d.id) || front.has(d.id);
            return (
              <Link
                key={d.id}
                href={`/dong/${d.id}/?s=${school.slug}`}
                className={`map-dot${on ? '' : ' off'}${front.has(d.id) ? ' front' : ''}`}
                aria-label={`${d.dong} ${d.min}분`}
                draggable={false}
                onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(d.id)}
                onPointerLeave={() => setHover((h) => (h === d.id ? null : h))}
                onFocus={() => setHover(d.id)}
                onBlur={() => setHover((h) => (h === d.id ? null : h))}
              >
                <title>{`${d.dong}(${d.gu}) 통학 ${d.min}분${d.rent ? `, 원룸 월세 중간값 ${d.rent.p50}만 원` : ''}`}</title>
                <circle cx={x} cy={y} r={r(d)} fill={bandOf(d.min).color} stroke={strong ? '#15201c' : '#ffffff'} strokeWidth={strong ? 2.5 : 1.2} />
              </Link>
            );
          })}
          <g className="map-school" aria-hidden="true">
            <circle cx={sx} cy={sy} r="22" className="map-school-halo" />
            <rect x={sx - 10} y={sy - 10} width="20" height="20" rx="3" transform={`rotate(45 ${sx} ${sy})`} />
          </g>
          {/* 이름은 점들 위 맨 앞에 그려서 다른 점에 가리지 않게 */}
          <g className="map-labels" aria-hidden="true">
            {ringLabels.map(([km, y]) => (
              <text key={km} x={sx} y={y} textAnchor="middle" className="map-ring-label">{km}km</text>
            ))}
            <rect x={tag[0]} y={tag[1]} width={tagW} height="28" rx="14" className="map-school-tag" />
            <text x={(tag[0] + tag[2]) / 2} y={tag[1] + 19} textAnchor="middle" className="map-school-name">{school.name}</text>
            {[...labels].map(([id, [x, y, anchor]]) => (
              <text key={id} x={x} y={y} textAnchor={anchor} className={`map-label${front.has(id) ? ' front' : ''}`}>
                {byId.get(id).dong}
              </text>
            ))}
          </g>
        </svg>
        <div className="map-zoom">
          <button type="button" onClick={() => zoomAt(1.6, sx, sy)} disabled={z >= Z_MAX} aria-label="지도 확대">+</button>
          <button type="button" onClick={() => zoomAt(1 / 1.6, sx, sy)} disabled={!zoomed} aria-label="지도 축소">−</button>
          {zoomed && <button type="button" className="map-reset" onClick={() => setView(HOME)}>전체 보기</button>}
        </div>
        {hint && <p className="map-hint" role="status">Ctrl을 누른 채 휠을 굴리면 확대돼요</p>}
      </div>
      <figcaption>
        <ul className="map-key">
          {TIME_BANDS.map((b) => <li key={b.max}><i style={{ background: b.color }} />{b.label}</li>)}
        </ul>
        <span>
          {mode === 'side' ? '휠이나 + 버튼으로 확대하면 동네 이름이 더 보여요.' : '+ 버튼으로 확대하면 동네 이름이 더 보여요.'} 점을 누르면 그 동네로 가요.
        </span>
      </figcaption>
    </figure>
  );
}
