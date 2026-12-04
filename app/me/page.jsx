// 운영자용: 이 브라우저의 방문을 Cloudflare 통계에서 빼기 / 다시 세기. 검색엔진에는 안 보이게 함
import NoTrackToggle from '@/components/NoTrackToggle';

export const metadata = {
  title: '내 방문 빼기',
  robots: { index: false, follow: false },
};

export default function MePage() {
  return (
    <article className="prose">
      <h1>내 방문은 세지 않기</h1>
      <p>운영자용 페이지예요. 아래 버튼을 켜면 지금 쓰는 이 브라우저에서 들어온 방문이 방문자 통계에서 빠져요.</p>
      <NoTrackToggle />
      <p className="hint">
        브라우저마다 따로 켜야 해요. PC 브라우저, 휴대폰 브라우저, 에브리타임·카카오톡 안에서 열리는 화면은 서로 다른 브라우저라서
        각각 이 페이지를 한 번씩 열어 켜 주세요. 방문 기록을 지우면 꺼져요.
      </p>
    </article>
  );
}
