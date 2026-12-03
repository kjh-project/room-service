// 한 동네의 "답"만 크게: 무슨 기준으로 고른 동네인지 → 동네 이름 → 통학 시간·월세 두 숫자 → (짧은 덧붙임) → 이 동네 보기
// 첫 화면 예시와 학교 페이지 맨 위 세 장이 같이 씀
import Link from 'next/link';

export default function AnswerCard({ href, title, dong, gu, min, walkOnly, rent, note }) {
  return (
    <Link href={href} className="answer">
      <span className="answer-title">{title}</span>
      <span className="answer-dong">
        {dong}
        <small>{gu}</small>
      </span>
      <span className="answer-nums num">
        <span>
          <span className="answer-num"><b>{min}</b>분</span>
          <small>{walkOnly ? '걸어서 통학' : '통학 시간'}</small>
        </span>
        <span>
          <span className="answer-num"><b>{rent}</b>만 원</span>
          <small>원룸 월세 중간값</small>
        </span>
      </span>
      {note && <span className="answer-note">{note}</span>}
      <span className="answer-go">이 동네 보기 ›</span>
    </Link>
  );
}
