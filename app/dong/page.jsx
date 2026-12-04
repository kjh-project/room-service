import Link from 'next/link';
import { getDongs } from '@/lib/data';

export const metadata = { title: '부산 동네 전체', alternates: { canonical: '/dong/' }, description: '부산 동네별 원룸 월세와 대학교까지 통학 시간을 볼 수 있어요.' };

export default function DongIndex() {
  const byGu = {};
  for (const d of getDongs()) (byGu[d.gu] ??= []).push(d);
  const gus = Object.keys(byGu).sort((a, b) => a.localeCompare(b, 'ko'));
  return (
    <article className="prose">
      <h1>부산 동네 전체</h1>
      <p>동네를 누르면 원룸 월세와 부산 지역 대학교까지 통학 시간을 볼 수 있어요.</p>
      {gus.map((gu) => (
        <section key={gu}>
          <h2>{gu}</h2>
          <ul className="school-list">
            {byGu[gu].sort((a, b) => a.dong.localeCompare(b.dong, 'ko')).map((d) => (
              <li key={d.slug}><Link href={`/dong/${d.slug}/`}>{d.dong}</Link></li>
            ))}
          </ul>
        </section>
      ))}
    </article>
  );
}
