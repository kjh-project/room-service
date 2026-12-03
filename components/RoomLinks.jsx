// "이 동네 방 보러 가기": 동네 중심 좌표로 매물 사이트 지도를 바로 엶 (매물은 저장하지 않음)
// 2026-12-02 확인한 주소 형식
// - 다방: /map/onetwo?m_lat=위도&m_lng=경도&m_zoom=15 (개금동으로 시험해서 확인)
// - 네이버 부동산 새 버전: center=경도코드-위도코드, 코드 = round(좌표×1e7)+2e9 를 62진수(0-9a-zA-Z)로
//   realEstateTypes=C01(원룸), tradeTypes=B2(월세) (개금동으로 시험해서 확인). 옛 주소 new.land.naver.com은 2026-12-23 종료
// - 직방: 지도 주소에 위치가 안 들어감. 대신 "역 주변" 페이지가 있어서, 동네에서 걸어서 가는 지하철역이 있으면 그 역으로 연결
//   (lib/zigbang.js). 역이 없거나 멀면 원룸 지도 첫 화면을 열고, 누를 때 동네 이름을 복사해 검색창에 붙여넣게 함
import { zigbangStationUrl } from '@/lib/zigbang';
import CopyNameLink from './CopyNameLink';

const STATION_WALK_MAX = 12; // 직방 역 주변 페이지는 역에서 걸어서 10분 안 방을 보여 줘서, 이보다 먼 동네는 역 링크를 안 씀
const B62 = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
function naverCode(x) {
  let n = Math.round(x * 1e7) + 2_000_000_000;
  let s = '';
  while (n > 0) { s = B62[n % 62] + s; n = Math.floor(n / 62); }
  return s;
}

export function roomLinks(lat, lng, dongName, station) {
  const zStation = station && station.walk <= STATION_WALK_MAX ? zigbangStationUrl(station.name) : null;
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
    zStation
      ? {
          key: 'zigbang',
          name: '직방',
          note: `${station.name} 주변 원룸 (동네에서 걸어서 ${Math.max(1, Math.round(station.walk))}분쯤)`,
          url: zStation,
        }
      : {
          key: 'zigbang',
          name: '직방',
          note: `누르면 '${dongName}'이 복사돼요. 직방 검색창에 붙여넣어 주세요`,
          url: 'https://www.zigbang.com/home/oneroom/map',
          copy: dongName,
        },
  ];
}

export default function RoomLinks({ dong }) {
  if (dong.lat == null || dong.lng == null) return null;
  return (
    <section className="block" aria-labelledby="h-rooms">
      <h2 id="h-rooms">{dong.dong} 방 보러 가기</h2>
      <ul className="rooms">
        {roomLinks(dong.lat, dong.lng, dong.dong, dong.station).map((l) => (
          <li key={l.key}>
            {l.copy ? (
              <CopyNameLink href={l.url} text={l.copy} name={l.name} note={l.note} />
            ) : (
              <a href={l.url} target="_blank" rel="noopener noreferrer">
                <b>{l.name}</b>
                <span>{l.note}</span>
              </a>
            )}
          </li>
        ))}
      </ul>
      <p className="muted small">지금 나와 있는 방은 각 사이트에서 볼 수 있어요. 매물 정보는 각 사이트의 것이고, 세 링크 모두 수수료와 관계없는 일반 링크예요.</p>
    </section>
  );
}
