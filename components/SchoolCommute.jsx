'use client';
// 동네 페이지의 "부산 지역 대학교까지 통학 시간" 목록
// 학교 페이지에서 들어오면 주소 끝에 ?s=학교코드 가 붙음 → 그 학교를 맨 위로 올리고 맨 위 요약에도 보여줌
// 한 번 고른 학교는 이 브라우저에 기억해서(동네 전체 목록에서 들어와도) 같은 학교를 먼저 보여줌
// 학교 정보가 없으면 처음 화면 그대로(통학 시간 짧은 순)
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { RouteBar } from './Route';

const KEY = 'jachwidongne.school';
const FIRST = 5; // 처음엔 (보고 있던 학교 +) 가까운 학교 5곳만, 나머지는 "더 보기"

function kakaoRoute(dong, s) {
  return `https://map.kakao.com/link/by/traffic/${encodeURIComponent(dong.dong)},${dong.lat},${dong.lng}/${encodeURIComponent(s.name)},${s.lat},${s.lng}`;
}

// 주소의 ?s= → 없으면 이 브라우저에 기억한 학교. 목록에 없는 학교면 무시
function useMySchool(slugList) {
  const [mine, setMine] = useState(null);
  const key = slugList.join(',');
  useEffect(() => {
    const slugs = key.split(',');
    let s = null;
    try { s = new URLSearchParams(window.location.search).get('s'); } catch {}
    if (s && slugs.includes(s)) {
      try { localStorage.setItem(KEY, s); } catch {}
      setMine(s);
      return;
    }
    try { s = localStorage.getItem(KEY); } catch { s = null; }
    if (s && slugs.includes(s)) setMine(s);
  }, [key]);
  return mine;
}

export function MySchoolNote({ toSchools }) {
  const mine = useMySchool(toSchools.map((s) => s.slug));
  const s = mine && toSchools.find((x) => x.slug === mine);
  if (!s) return null;
  return (
    <p className="my-school-note">
      <b>{s.name}</b>까지 <b>{s.min}분</b>이에요. <a href="#h-school">경로 보기</a>
    </p>
  );
}

export default function SchoolCommute({ dong, toSchools }) {
  const mine = useMySchool(toSchools.map((s) => s.slug));
  const [showAll, setShowAll] = useState(false);
  const list = mine ? [...toSchools.filter((s) => s.slug === mine), ...toSchools.filter((s) => s.slug !== mine)] : toSchools;
  const limit = showAll ? list.length : mine ? FIRST + 1 : FIRST; // 숨긴 학교도 페이지 안에는 있어서 검색엔진은 다 읽음

  return (
    <>
    <ol className="dong-list">
      {list.map((s, i) => (
        <li key={s.slug} className={`dong${s.slug === mine ? ' mine' : ''}`} hidden={i >= limit}>
          <div className="dong-min num"><b>{s.min}</b><span>분</span></div>
          <div>
            <div className="dong-title">
              <h3><Link href={`/school/${s.slug}/`}>{s.name}</Link></h3>
              <span>{s.kind}</span>
              {s.slug === mine && <em className="mine-tag">보고 있던 학교</em>}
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
    {list.length > limit && (
      <button type="button" className="more" onClick={() => setShowAll(true)}>
        나머지 학교 {list.length - limit}곳 더 보기
      </button>
    )}
    </>
  );
}
