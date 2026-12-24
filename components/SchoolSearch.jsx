'use client';
import { schoolShort } from '@/lib/schoolShort';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

// "동의대", "부경대", "pnu"처럼 줄여 써도 찾히게 이름에서 띄어쓰기·괄호·"학교"·"국립"을 떼고 비교 ("동의대학교" → "동의대")
const norm = (s) => s.toLowerCase().replace(/\s|\(.*?\)|학교|국립/g, '');

// 학교 한 줄: 학교 이름 + 가장 가까운 동네의 통학 시간·월세 (answers가 없으면 이름만)
function SchoolRow({ s, a }) {
  return (
    <li>
      <Link href={`/school/${s.slug}/`} className="school-row">
        <span className="school-row-name">{s.name}</span>
        {a?.near ? (
          <span className="school-row-ans num">
            {a.near.closer ? '거래 30건 이상 중 가장 가까운 곳' : '가장 가까운 동네'} <b>{a.near.dong}</b>
            <span className="school-row-nums">
              {a.near.walkOnly ? '걸어서 ' : ''}<b>{a.near.min}</b>분 · 월세 중간값 <b>{a.near.rent}</b>만 원
            </span>
          </span>
        ) : (
          <span className="school-row-ans">동네 {a?.count ?? ''}곳 비교</span>
        )}
        <span className="school-row-go" aria-hidden="true">›</span>
      </Link>
    </li>
  );
}

export default function SchoolSearch({ schools, answers = {} }) {
  const [q, setQ] = useState('');
  const router = useRouter();
  const found = useMemo(() => {
    const n = norm(q);
    if (!n) return schools;
    return schools.filter((s) => norm(s.name).includes(n) || norm(schoolShort(s.name)).includes(n) || s.slug.includes(n) || s.name.includes(q.trim()));
  }, [q, schools]);

  const univ = found.filter((s) => s.kind !== '전문대학');
  const college = found.filter((s) => s.kind === '전문대학');

  return (
    <section className="search" aria-label="학교 찾기">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (found.length) router.push(`/school/${found[0].slug}/`);
        }}
      >
        <label htmlFor="school-q" className="search-label">학교 이름</label>
        <div className="search-row">
          <input
            id="school-q"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="예: 동의대, 부산대, 부경대"
            autoComplete="off"
          />
          <button type="submit" disabled={!found.length}>보기</button>
        </div>
      </form>
      {found.length === 0 ? (
        <p className="empty">"{q}"에 맞는 학교가 없어요. 지금은 부산에 있는 대학교 25곳을 볼 수 있어요.</p>
      ) : (
        <>
          {univ.length > 0 && (
            <>
              <h2>대학교</h2>
              <ul className="school-rows">
                {univ.map((s) => <SchoolRow key={s.slug} s={s} a={answers[s.slug]} />)}
              </ul>
            </>
          )}
          {college.length > 0 && (
            <>
              <h2>전문대학</h2>
              <ul className="school-rows">
                {college.map((s) => <SchoolRow key={s.slug} s={s} a={answers[s.slug]} />)}
              </ul>
            </>
          )}
        </>
      )}
    </section>
  );
}
