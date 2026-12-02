// 통학 경로 막대: 걷기·마을버스·버스·지하철 노선을 실제 시간 비율대로 칠함 (이 사이트의 기본 표시)
const MODE_NAME = { walk: '걷기', bus: '버스', village: '마을버스', subway: '지하철' };

export function segClass(leg) {
  if (leg.m === 'subway') return `seg-${(leg.l ?? '').replace(/[^0-9]/g, '') || '2'}`;
  return `seg-${leg.m}`;
}

export function legText(leg) {
  if (leg.m === 'walk') return `걷기 ${Math.max(1, leg.min)}분`;
  const name = leg.m === 'subway' ? leg.l : `${MODE_NAME[leg.m]} ${leg.l}`;
  return leg.f && leg.t ? `${name} ${leg.f}→${leg.t}` : name;
}

export function RouteBar({ legs, showText = true, compact = false }) {
  const shown = legs.filter((l) => !(l.m === 'walk' && l.min < 1));
  const label = shown.map(legText).join(', ');
  return (
    <>
      <div className={`route-bar${compact ? ' compact' : ''}`} role="img" aria-label={`경로: ${label}`}>
        {shown.map((l, i) => (
          <span key={i} className={segClass(l)} style={{ flexGrow: Math.max(l.min, 1) }} title={legText(l)} />
        ))}
      </div>
      {showText && <p className="route-text">{shown.map(legText).join(' → ')}</p>}
    </>
  );
}

export function Legend() {
  return (
    <ul className="legend" aria-label="경로 색 안내">
      <li><i className="seg-walk" />걷기</li>
      <li><i className="seg-village" />마을버스</li>
      <li><i className="seg-bus" />버스</li>
      <li><i className="seg-1" />1호선</li>
      <li><i className="seg-2" />2호선</li>
      <li><i className="seg-3" />3호선</li>
      <li><i className="seg-4" />4호선</li>
    </ul>
  );
}
