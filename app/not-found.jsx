import Link from 'next/link';

export const metadata = { title: '페이지를 찾을 수 없어요' };

export default function NotFound() {
  return (
    <article className="prose">
      <h1>페이지를 찾을 수 없어요</h1>
      <p>주소가 바뀌었거나 잘못 입력된 것 같아요. 학교 이름으로 다시 찾아보세요.</p>
      <p>
        <Link href="/">처음으로</Link> · <Link href="/dong/">동네 전체 보기</Link>
      </p>
    </article>
  );
}
