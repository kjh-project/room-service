// 부산 버스 노선·정류장을 받아서 data/bus-busan.json을 만드는 스크립트
// 필요: 공공데이터포털 "부산광역시_부산버스정보시스템" 활용신청 (자동승인), 인증키는 전월세 때와 같은 키
// 실행 (PowerShell):
//   $env:DATA_GO_KR_KEY="공공데이터포털 일반 인증키(Decoding)"
//   node fetch-bus.mjs
// API 호출: 노선 목록 1번 + 정류장 목록 약 10번 + 노선마다 1번(약 300번). 받은 원본은 cache/bus/에 저장해서
// 다시 돌리면 새로 받지 않음 (노선이 바뀌었을 때만 cache/bus 폴더를 지우고 다시 실행)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ENDPOINT = 'https://apis.data.go.kr/6260000/BusanBIMS';
const KEY = process.env.DATA_GO_KR_KEY;
const fetchImpl = globalThis.__mockFetch ?? globalThis.fetch;
const CACHE_DIR = path.join('cache', 'bus');
const OUT_FILE = path.join('data', 'bus-busan.json');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const decode = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const tag = (xml, name) => {
  const m = xml.match(new RegExp(`<${name}>([^<]*)</${name}>`));
  return m ? decode(m[1].trim()) : null;
};
function items(xml) {
  const out = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const o = {};
    for (const f of m[1].matchAll(/<(\w+)>([^<]*)<\/\1>/g)) o[f[1]] = decode(f[2].trim());
    out.push(o);
  }
  return out;
}

async function call(fn, params = {}, cacheName = null) {
  const cacheFile = cacheName ? path.join(CACHE_DIR, cacheName) : null;
  if (cacheFile && fs.existsSync(cacheFile)) return fs.readFileSync(cacheFile, 'utf8');
  const qs = new URLSearchParams({ serviceKey: KEY, ...params });
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetchImpl(`${ENDPOINT}/${fn}?${qs}`);
      const xml = await res.text();
      const code = tag(xml, 'resultCode');
      if (code !== '00') throw new Error(`${code ?? ''} ${tag(xml, 'resultMsg') ?? xml.slice(0, 150).replace(/\s+/g, ' ')}`);
      if (cacheFile) {
        fs.mkdirSync(CACHE_DIR, { recursive: true });
        fs.writeFileSync(cacheFile, xml);
      }
      if (!globalThis.__mockFetch) await sleep(100); // 서버에 무리 주지 않게 조금씩
      return xml;
    } catch (e) {
      if (attempt >= 3) throw new Error(`${fn} ${JSON.stringify(params)} 실패: ${e.message}`);
      if (!globalThis.__mockFetch) await sleep(1000 * attempt);
    }
  }
}

// "17-18" → 17.5, "14" → 14, 빈값·"-" → null
function headwayMin(...vals) {
  for (const v of vals) {
    const nums = String(v ?? '').match(/\d+(\.\d+)?/g)?.map(Number).filter((n) => n > 0);
    if (nums?.length) return nums.reduce((a, b) => a + b, 0) / nums.length;
  }
  return null;
}

export async function main() {
  if (!KEY && !globalThis.__mockFetch) {
    console.error('DATA_GO_KR_KEY 환경변수에 인증키(Decoding)를 넣어 주세요.');
    process.exit(1);
  }

  // 1) 정류장 전체 (좌표)
  const first = await call('busStopList', { pageNo: '1', numOfRows: '1000' }, 'stops-1.xml');
  const total = Number(tag(first, 'totalCount'));
  const rawStops = items(first);
  for (let p = 2; p <= Math.ceil(total / 1000); p++) {
    rawStops.push(...items(await call('busStopList', { pageNo: String(p), numOfRows: '1000' }, `stops-${p}.xml`)));
  }
  const stops = new Map();
  let badCoord = 0;
  for (const s of rawStops) {
    const lat = Number(s.gpsy);
    const lng = Number(s.gpsx);
    if (!s.bstopid || stops.has(s.bstopid)) continue;
    if (!(lat > 34 && lat < 36 && lng > 128 && lng < 130)) { badCoord++; continue; }
    stops.set(s.bstopid, { id: s.bstopid, name: s.bstopnm ?? '', lat: +lat.toFixed(6), lng: +lng.toFixed(6) });
  }
  console.log(`정류장 ${stops.size}개 (전체 ${total}개, 좌표 이상해서 뺀 것 ${badCoord}개)`);

  // 2) 노선 목록 (배차간격)
  const lines = items(await call('busInfo', {}, 'lines.xml')).filter((l) => l.lineid && !/심야/.test(l.bustype ?? '') && !/심야/.test(l.buslinenum ?? ''));
  console.log(`노선 ${lines.length}개 (심야버스 제외, 마을버스 포함)`);

  // 3) 노선별 정류장 순서
  const routes = [];
  const notes = [];
  let i = 0;
  for (const l of lines) {
    i++;
    let xml;
    try {
      xml = await call('busInfoByRouteId', { lineid: l.lineid }, `route-${l.lineid}.xml`);
    } catch (e) {
      notes.push(`${l.buslinenum}: ${e.message}`);
      continue;
    }
    const seq = items(xml)
      .map((r) => ({ idx: Number(r.bstopidx), id: r.nodeid }))
      .filter((r) => r.id && Number.isFinite(r.idx))
      .sort((a, b) => a.idx - b.idx);
    const known = seq.filter((r) => stops.has(r.id)).map((r) => r.id);
    if (known.length < 2) { notes.push(`${l.buslinenum}: 좌표 있는 정류장이 ${known.length}개뿐이라 뺌`); continue; }
    if (known.length < seq.length) notes.push(`${l.buslinenum}: 정류장 ${seq.length - known.length}개 좌표 없음(건너뜀)`);
    routes.push({
      id: l.lineid,
      no: l.buslinenum ?? '',
      type: l.bustype ?? '',
      // 출근 시간대 배차간격(분). 없으면 평시, 그것도 없으면 대표값
      headwayPeak: headwayMin(l.headwaypeak, l.headwaynorm, l.headway),
      headwayNormal: headwayMin(l.headwaynorm, l.headwaypeak, l.headway),
      stops: known,
    });
    if (i % 50 === 0) console.log(`  노선 받는 중 ${i}/${lines.length}`);
  }

  const used = new Set(routes.flatMap((r) => r.stops));
  const out = {
    source: '부산광역시_부산버스정보시스템(BIMS) 공공데이터',
    fetchedAt: new Date().toISOString(),
    stops: [...stops.values()].filter((s) => used.has(s.id)),
    routes,
    notes,
  };
  fs.mkdirSync('data', { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(out));
  const noHeadway = routes.filter((r) => r.headwayPeak == null).length;
  console.log(`\n노선 ${routes.length}개, 노선이 지나는 정류장 ${out.stops.length}개 저장 (배차간격 없는 노선 ${noHeadway}개)`);
  if (notes.length) {
    console.log(`참고 ${notes.length}건 (처음 5건):`);
    notes.slice(0, 5).forEach((n) => console.log('  ' + n));
  }
  console.log(`저장: ${OUT_FILE}`);
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((e) => { console.error(e.message); process.exit(1); });
}
