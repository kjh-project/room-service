'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { RouteBar, Legend } from './Route';
import CommuteMap from './CommuteMap';

const won = (n) => (n == null ? '-' : n.toLocaleString('ko-KR'));
const FEW = 5; // 거래가 이보다 적으면 범위(보통 ○~○만 원) 대신 건수와 값만 보여줌
const FIRST = 8; // 목록은 처음에 이만큼만 보여 주고 나머지는 "더 보기"로 (글이 너무 길어 집중이 흩어지지 않게)

const KINDS = {
  all: { label: '원룸', option: '전체 원룸' },
  officetel: { label: '오피스텔 원룸' },
  villa: { label: '빌라 원룸' },
};

function pick(rent, kind) {
  if (!rent) return null;
  if (kind === 'all') return rent;
  return rent[kind];
}

export function RentLine({ r, label = '원룸' }) {
  if (r.count >= FEW) {
    return (
      <p className="rent-main num">
        {label} 월세는 보통 <strong>{r.p25}~{r.p75}만 원</strong>, 중간값 {r.p50}만 원
      </p>
    );
  }
  return (
    <p className="rent-main num">
      {label} 월세 거래 {r.count}건, 중간값 <strong>{r.p50}만 원</strong>
    </p>
  );
}

export default function SchoolExplorer({ school, dongs, highlight }) {
  const [maxMin, setMaxMin] = useState(40);
  const [budget, setBudget] = useState(0);
  const [kind, setKind] = useState('all');
  const [sort, setSort] = useState('time');

  const list = useMemo(() => {
    const out = dongs.filter((d) => {
      if (d.min > maxMin) return false;
      if (budget) {
        const r = pick(d.rent, kind);
        if (!r || r.p50 > budget) return false;
      } else if (kind !== 'all' && !pick(d.rent, kind)) return false;
      return true;
    });
    if (sort === 'rent') {
      // 거래가 적은 동네는 한두 건 값으로 맨 위에 올라올 수 있어서 맨 뒤로 보냄
      const key = (d) => {
        const r = pick(d.rent, kind);
        return r ? (r.low ? 1000 : 0) + r.p50 : 9999;
      };
      out.sort((a, b) => key(a) - key(b) || a.min - b.min);
    }
    return out;
  }, [dongs, maxMin, budget, kind, sort]);

  const visible = useMemo(() => new Set(list.map((d) => d.id)), [list]);
  const [showAll, setShowAll] = useState(false);
  useEffect(() => setShowAll(false), [maxMin, budget, kind, sort]); // 조건을 바꾸면 다시 처음 몇 곳만
  const limit = showAll ? list.length : FIRST; // 숨긴 동네도 페이지 안에는 있음
  const [focusId, setFocusId] = useState(null); // 목록에서 마우스를 올린 동네 → 지도에서 표시

  return (
    <div className="explore">
      <form className="filters" onSubmit={(e) => e.preventDefault()} aria-label="동네 고르기">
        <label>
          통학 시간
          <select value={maxMin} onChange={(e) => setMaxMin(Number(e.target.value))}>
            {[20, 30, 40, 50, 60].map((m) => <option key={m} value={m}>{m}분 안</option>)}
          </select>
        </label>
        <label>
          월세 예산(중간값)
          <select value={budget} onChange={(e) => setBudget(Number(e.target.value))}>
            <option value={0}>상관없음</option>
            {[30, 35, 40, 45, 50].map((b) => <option key={b} value={b}>{b}만 원까지</option>)}
          </select>
        </label>
        <label>
          방 종류
          <select value={kind} onChange={(e) => setKind(e.target.value)}>
            {Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v.option ?? v.label}</option>)}
          </select>
        </label>
        <label>
          정렬
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="time">통학 시간 짧은 순</option>
            <option value="rent">월세 낮은 순</option>
          </select>
        </label>
      </form>

      <div className="explore-body">
      <div className="explore-map">
        <CommuteMap school={school} dongs={dongs} visible={visible} highlight={highlight} focusId={focusId} />
      </div>

      <div className="explore-list">
      <p className="result-count" aria-live="polite">조건에 맞는 동네 {list.length}곳</p>
      <Legend />

      {list.length === 0 ? (
        <p className="empty">조건에 맞는 동네가 없어요. 통학 시간을 늘리거나 월세 예산을 올려 보세요.</p>
      ) : (
        <ol className="dong-list">
          {list.map((d, i) => {
            const r = pick(d.rent, kind);
            return (
              <li
                key={d.id}
                className="dong"
                hidden={i >= limit}
                onMouseEnter={() => setFocusId(d.id)}
                onMouseLeave={() => setFocusId((f) => (f === d.id ? null : f))}
              >
                <div className="dong-min num">
                  <b>{d.min}</b>
                  <span>분</span>
                </div>
                <div>
                  <div className="dong-title">
                    <h2><Link href={`/dong/${d.id}/?s=${school.slug}`}>{d.dong}</Link></h2>
                    <span>{d.gu}</span>
                  </div>
                  <RouteBar legs={d.legs} />
                  {r ? (
                    <div className="rent">
                      <RentLine r={r} label={KINDS[kind].label} />
                      <p className="rent-kinds num">
                        <span>보증금 중간값 {won(r.deposit)}만 원</span>
                        {r.built && <span>건물 연식 중간값 {r.built}년</span>}
                        <span>거래 {r.count.toLocaleString('ko-KR')}건 기준</span>
                      </p>
                      {r.low && <span className="low">거래가 {r.count}건뿐이라 숫자가 크게 흔들릴 수 있어요</span>}
                    </div>
                  ) : (
                    <p className="rent-none">최근 1년 동안 이 조건의 원룸 월세 거래 기록이 없어요.</p>
                  )}
                  <p className="dong-links">
                    <Link href={`/dong/${d.id}/?s=${school.slug}`}>{d.dong} 자세히 보기</Link>
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {list.length > limit && (
        <button type="button" className="more" onClick={() => setShowAll(true)}>
          나머지 동네 {list.length - limit}곳 더 보기
        </button>
      )}
      </div>
      </div>
    </div>
  );
}
