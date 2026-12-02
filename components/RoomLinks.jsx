// "이 동네 방 보러 가기": 동네 중심 좌표로 매물 사이트 지도를 바로 엶 (매물은 저장하지 않음)
// 2026-12-02 확인한 주소 형식
// - 다방: /map/onetwo?m_lat=위도&m_lng=경도&m_zoom=15 (개금동으로 시험해서 확인)
// - 네이버 부동산 새 버전: center=경도코드-위도코드, 코드 = round(좌표×1e7)+2e9 를 62진수(0-9a-zA-Z)로
//   realEstateTypes=C01(원룸), tradeTypes=B2(월세) (개금동으로 시험해서 확인). 옛 주소 new.land.naver.com은 2026-12-23 종료
// - 직방: 주소에 위치가 들어가지 않아서 원룸 지도 첫 화면으로만 연결
const B62 = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
function naverCode(x) {
  let n = Math.round(x * 1e7) + 2_000_000_000;
  let s = '';
  while (n > 0) { s = B62[n % 62] + s; n = Math.floor(n / 62); }
  return s;
}

export function roomLinks(lat, lng) {
  return [
    {
      key: 'naver',
      name: '네이버 부동산',
      note: '이 동네 원룸 월세 지도',
      url: `https://fin.land.naver.com/map?center=${naverCode(lng)}-${naverCode(lat)}&realEstateTypes=C01&tradeTypes=B2&zoom=15`,
    },
    {
      key: 'dabang',
      name: '다방',
      note: '이 동네 원·투룸 지도',
      url: `https://www.dabangapp.com/map/onetwo?m_lat=${lat}&m_lng=${lng}&m_zoom=15`,
    },
    {
      key: 'zigbang',
      name: '직방',
      note: '원룸 지도 첫 화면이 열려요. 동네 이름으로 검색해 주세요',
      url: 'https://www.zigbang.com/home/oneroom/map',
    },
  ];
}

export default function RoomLinks({ dong }) {
  if (dong.lat == null || dong.lng == null) return null;
  return (
    <section className="block" aria-labelledby="h-rooms">
      <h2 id="h-rooms">{dong.dong} 방 보러 가기</h2>
      <ul className="rooms">
        {roomLinks(dong.lat, dong.lng).map((l) => (
          <li key={l.key}>
            <a href={l.url} target="_blank" rel="noopener noreferrer">
              <b>{l.name}</b>
              <span>{l.note}</span>
            </a>
          </li>
        ))}
      </ul>
      <p className="muted small">지금 나와 있는 방은 각 사이트에서 볼 수 있어요. 매물 정보는 각 사이트의 것이고, 세 링크 모두 수수료와 관계없는 일반 링크예요.</p>
    </section>
  );
}
