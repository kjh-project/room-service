'use client';
import { useEffect, useState } from 'react';
import { NOTRACK_KEY } from '@/lib/notrack';

export default function NoTrackToggle() {
  const [on, setOn] = useState(null); // null = 아직 확인 전
  useEffect(() => {
    try {
      setOn(localStorage.getItem(NOTRACK_KEY) === '1');
    } catch {
      setOn(false);
    }
  }, []);
  const set = (v) => {
    try {
      if (v) localStorage.setItem(NOTRACK_KEY, '1');
      else localStorage.removeItem(NOTRACK_KEY);
      setOn(v);
    } catch {
      alert('이 브라우저에서는 저장할 수 없어요.');
    }
  };
  if (on === null) return <p className="notrack-status">확인하는 중…</p>;
  return (
    <div className="notrack">
      <p className="notrack-status" role="status">
        {on ? '이 브라우저의 방문은 통계에서 빠지고 있어요.' : '이 브라우저의 방문도 통계에 세고 있어요.'}
      </p>
      <button type="button" className="more" onClick={() => set(!on)}>
        {on ? '다시 세기' : '내 방문 빼기 켜기'}
      </button>
    </div>
  );
}
