import { STARTER_ITEMS, COUPANG_NOTICE } from '@/lib/starter';

export default function StarterKit() {
  const items = STARTER_ITEMS.filter((i) => i.url);
  if (!items.length) return null;
  return (
    <section className="block" aria-labelledby="h-starter">
      <h2 id="h-starter">자취 시작할 때 필요한 것</h2>
      <ul className="starter">
        {items.map((i) => (
          <li key={i.key}>
            <a href={i.url} target="_blank" rel="sponsored nofollow noopener noreferrer">
              <b>{i.name}</b>
              <span>{i.note}</span>
              <em>쿠팡에서 보기</em>
            </a>
          </li>
        ))}
      </ul>
      <p className="muted small">{COUPANG_NOTICE} 상품 가격과 구성은 쿠팡에서 확인해 주세요.</p>
    </section>
  );
}
