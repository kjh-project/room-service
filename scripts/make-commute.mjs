// 부산 대학교마다 "각 동네 → 학교" 평소 출근 시간대 통학 시간을 계산하는 스크립트 (지하철 + 버스 + 걷기)
// 필요한 파일:
//   data/dongs-busan.json, data/schools-busan.json  ← make-dongs.mjs
//   data/bus-busan.json                             ← fetch-bus.mjs (없으면 지하철만으로 계산하고 알려줌)
//   raw/ 안에 부산교통공사_도시철도역사정보 CSV, 부산교통공사_역간 거리 및 소요시간 정보 CSV
// 실행: node make-commute.mjs
// 결과: data/commute-busan.json, 화면엔 동의대 미리보기
//
// 계산 방식: 동네 중심점에서 가까운 정류장·역까지 걷고 → 버스·지하철(환승 포함) → 학교까지 걷는 경로 중 가장 빠른 것.
// 실시간 정보가 아니라 공공데이터(노선·정류장 위치·배차간격·역간 소요시간)로 계산한 "평소 기준 추정"이다.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// ───────── 가정 (사이트에도 그대로 공개) ─────────
export const ASSUME = {
  walkKmh: 4.0, // 걷는 속도
  walkDetour: 1.3, // 실제 길은 직선보다 돌아가서 직선거리 × 1.3
  maxAccessKm: 1.0, // 동네 중심에서 정류장·역까지 걸어갈 최대 직선거리
  schoolNamedKm: 2.0, // 학교로 걸어 들어가는 곳 = 이 거리 안에서 이름에 학교 이름이 들어간 정류장·역("동의대역", "동의대학교본관")
  schoolFallbackKm: 0.7, // 학교 이름이 들어간 정류장·역이 하나도 없는 학교만, 학교 좌표에서 이 거리 안 정류장·역 인정
  // 학교 좌표가 캠퍼스 끝(산 능선 쪽)에 찍혀 있으면 거리만으로는 산 너머 정류장이 섞여서, 이름이 있으면 이름만 씀
  boardPenalty: 2, // 경로를 고를 때만 탈 때마다 더하는 분 (갈아타기 많은 경로를 피하려고). 보여주는 시간엔 안 들어감
  maxDirectWalkKm: 1.5, // 학교까지 아예 걸어가는 경우 최대 직선거리 (더 멀면 산을 넘는 직선일 수 있어서 대중교통만 봄)
  transferWalkKm: 0.3, // 갈아탈 때 걸어서 옮길 수 있는 정류장·역 사이 직선거리
  busKmh: 15, // 버스 평균 속도 (정차 포함)
  busRoadFactor: 1.2, // 정류장 사이 실제 도로 거리 = 직선 × 1.2
  busWaitMax: 15, // 버스 기다리는 시간 상한(분). 기다림 = 출근 시간대 배차간격의 절반
  busWaitDefault: 7, // 배차간격 정보가 없는 노선의 기다림(분)
  subwayWait: { 1: 3, 2: 3, 3: 4, 4: 4 }, // 지하철 호선별 기다림(분)
  subwayEnterMin: 3, // 지상에서 승강장까지
  subwayExitMin: 2, // 승강장에서 지상까지
  subwayTransferMin: 4, // 환승역에서 다른 호선 승강장까지 걷기 (기다림은 따로 더함)
};

const CONFIG = {
  previewSchool: '동의대학교',
  previewCount: 25,
  rawDir: 'raw',
  outFile: path.join('data', 'commute-busan.json'),
};

// ───────── 공통 ─────────
function distKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const toR = (d) => (d * Math.PI) / 180;
  const a = Math.sin(toR(lat2 - lat1) / 2) ** 2 + Math.cos(toR(lat1)) * Math.cos(toR(lat2)) * Math.sin(toR(lng2 - lng1) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
const walkMin = (km) => (km * ASSUME.walkDetour * 60) / ASSUME.walkKmh;

function readText(file) {
  const buf = fs.readFileSync(file);
  if (buf[0] === 0xff && buf[1] === 0xfe) return new TextDecoder('utf-16le').decode(buf.subarray(2));
  if (buf[0] === 0xfe && buf[1] === 0xff) return new TextDecoder('utf-16be').decode(buf.subarray(2));
  const utf8 = new TextDecoder('utf-8').decode(buf);
  const bad = (utf8.slice(0, 5000).match(/�/g) || []).length;
  return bad > 5 ? new TextDecoder('euc-kr').decode(buf) : utf8.replace(/^﻿/, '');
}

function readTable(file) {
  const lines = readText(file).split(/\r?\n/).filter((l) => l.trim());
  const sep = lines[0].includes('\t') ? '\t' : ',';
  const split = (l) => l.split(sep).map((s) => s.trim().replace(/^"|"$/g, ''));
  const header = split(lines[0]);
  return lines.slice(1).map((l) => Object.fromEntries(split(l).map((v, i) => [header[i], v])));
}

// ───────── 지하철 ─────────
function loadSubway() {
  const files = fs.readdirSync(CONFIG.rawDir).filter((f) => /\.(csv|tsv|txt)$/i.test(f)).map((f) => path.join(CONFIG.rawDir, f));
  let stationRows, segRows;
  for (const f of files) {
    const head = readText(f).split(/\r?\n/, 1)[0];
    if (head.includes('역사명') && head.includes('역위도')) stationRows = readTable(f);
    else if (head.includes('소요시간') && head.includes('역간거리')) segRows = readTable(f);
  }
  if (!stationRows) throw new Error('raw 폴더에서 "부산교통공사_도시철도역사정보" 파일을 못 찾았어요.');
  if (!segRows) throw new Error('raw 폴더에서 "부산교통공사_역간 거리 및 소요시간 정보" 파일을 못 찾았어요.');

  const stations = new Map(); // code → {code, name, line, lat, lng}
  for (const r of stationRows) {
    const lat = Number(r['역위도']);
    const lng = Number(r['역경도']);
    if (!r['역번호'] || !Number.isFinite(lat)) continue;
    const name = r['역사명'].replace(/\(.*?\)/g, '').replace(/역$/, '').trim();
    stations.set(r['역번호'], { code: r['역번호'], name, lat, lng });
  }

  const lines = {}; // line → [{code, minFromPrev}]
  const missing = [];
  for (const r of segRows) {
    const code = r['역번호'];
    const line = r['호선'];
    const [m, s] = String(r['소요시간(분)']).split(':').map(Number);
    if (!stations.has(code)) { missing.push(`${line}호선 ${r['역명']}(${code})`); continue; }
    stations.get(code).line = line;
    (lines[line] ??= []).push({ code, minFromPrev: m + (s || 0) / 60, order: Number(r['연번']) });
  }
  for (const l of Object.values(lines)) l.sort((a, b) => a.order - b.order);

  // 이름이 같은 역(서면 119·219 등) = 환승역
  const byName = {};
  for (const s of stations.values()) if (s.line) (byName[s.name] ??= []).push(s.code);
  const transfers = Object.values(byName).filter((c) => c.length > 1);
  return { stations, lines, transfers, missing };
}

// ───────── 그래프 ─────────
class Graph {
  constructor() { this.ids = new Map(); this.rev = []; this.label = []; }
  node(key, label = null) {
    let i = this.ids.get(key);
    if (i === undefined) { i = this.rev.length; this.ids.set(key, i); this.rev.push([]); this.label.push(label); }
    return i;
  }
  // 앞으로 가는 간선 u→v를 거꾸로 저장 (학교에서 거꾸로 탐색하기 위해)
  edge(u, v, cost, meta) { this.rev[v].push([u, cost, meta]); }
}

class Heap {
  constructor() { this.a = []; }
  push(d, n) { const a = this.a; a.push([d, n]); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop() {
    const a = this.a; const top = a[0]; const last = a.pop();
    if (a.length) { a[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } }
    return top;
  }
  get size() { return this.a.length; }
}

// 가까운 점 찾기용 격자
function makeGrid(points) {
  const cell = 0.01; // 약 1km
  const g = new Map();
  for (const p of points) {
    const k = `${Math.floor(p.lat / cell)},${Math.floor(p.lng / cell)}`;
    (g.get(k) ?? g.set(k, []).get(k)).push(p);
  }
  return (lat, lng, km) => {
    const out = [];
    const r = Math.ceil(km / 0.9) ;
    const ci = Math.floor(lat / cell), cj = Math.floor(lng / cell);
    for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++) {
      for (const p of g.get(`${i},${j}`) ?? []) {
        const d = distKm(lat, lng, p.lat, p.lng);
        if (d <= km) out.push([p, d]);
      }
    }
    return out;
  };
}

function buildNetwork(subway, bus) {
  const G = new Graph();
  const points = []; // 지상의 정류장·역 (걷기로 연결되는 곳)

  // 지하철 역 (지상)
  for (const s of subway.stations.values()) {
    if (!s.line) continue;
    const n = G.node(`m:${s.code}`, { kind: 'station', name: `${s.name}역` });
    points.push({ lat: s.lat, lng: s.lng, n, kind: 'station' });
  }
  // 지하철 노선: 호선마다 양방향 승강장 줄
  const platformAt = {}; // code → [platform node...]
  for (const [line, seq] of Object.entries(subway.lines)) {
    const wait = ASSUME.subwayWait[line] ?? 4;
    for (const dir of [1, -1]) {
      const order = dir === 1 ? seq : [...seq].reverse();
      for (let k = 0; k < order.length; k++) {
        const code = order[k].code;
        const p = G.node(`p:${line}:${dir}:${k}`, { kind: 'platform', line, code, name: `${subway.stations.get(code).name}역` });
        (platformAt[code] ??= []).push({ p, line, wait });
        const street = G.ids.get(`m:${code}`);
        G.edge(street, p, ASSUME.subwayEnterMin + wait + ASSUME.boardPenalty, { t: 'board', mode: 'subway', line: `${line}호선`, penalty: ASSUME.boardPenalty });
        G.edge(p, street, ASSUME.subwayExitMin, { t: 'alight' });
        if (k > 0) {
          const prev = G.ids.get(`p:${line}:${dir}:${k - 1}`);
          // 역간 소요시간은 "앞 역 → 이 역" 시간. 반대 방향도 같은 구간이라 같은 시간을 씀
          const minutes = dir === 1 ? order[k].minFromPrev : order[k - 1].minFromPrev;
          G.edge(prev, p, minutes, { t: 'ride' });
        }
      }
    }
  }
  // 환승: 같은 이름 역의 다른 호선 승강장으로
  for (const codes of subway.transfers) {
    for (const a of codes) for (const b of codes) {
      if (a === b) continue;
      for (const pa of platformAt[a] ?? []) for (const pb of platformAt[b] ?? []) {
        if (pa.line === pb.line) continue;
        G.edge(pa.p, pb.p, ASSUME.subwayTransferMin + pb.wait + ASSUME.boardPenalty, { t: 'board', mode: 'subway', line: `${pb.line}호선`, transfer: true, penalty: ASSUME.boardPenalty });
      }
    }
  }

  // 버스
  if (bus) {
    const stopById = new Map(bus.stops.map((s) => [s.id, s]));
    for (const s of bus.stops) {
      const n = G.node(`b:${s.id}`, { kind: 'stop', name: s.name });
      points.push({ lat: s.lat, lng: s.lng, n, kind: 'stop' });
    }
    bus.routes.forEach((r, ri) => {
      const wait = Math.min(r.headwayPeak != null ? r.headwayPeak / 2 : ASSUME.busWaitDefault, ASSUME.busWaitMax);
      let prev = null;
      let prevStop = null;
      r.stops.forEach((sid, k) => {
        const s = stopById.get(sid);
        const rn = G.node(`r:${ri}:${k}`, { kind: 'onbus', route: r.no });
        const street = G.ids.get(`b:${sid}`);
        G.edge(street, rn, wait + ASSUME.boardPenalty, { t: 'board', mode: r.type.includes('마을') ? 'village' : 'bus', line: r.no, penalty: ASSUME.boardPenalty });
        G.edge(rn, street, 0, { t: 'alight' });
        if (prev != null) {
          const km = distKm(prevStop.lat, prevStop.lng, s.lat, s.lng) * ASSUME.busRoadFactor;
          G.edge(prev, rn, (km / ASSUME.busKmh) * 60, { t: 'ride' });
        }
        prev = rn;
        prevStop = s;
      });
    });
  }

  // 갈아탈 때 걷기: 정류장·역끼리 300m 이내
  const near = makeGrid(points);
  for (const p of points) {
    for (const [q, d] of near(p.lat, p.lng, ASSUME.transferWalkKm)) {
      if (q.n === p.n) continue;
      G.edge(p.n, q.n, walkMin(d), { t: 'walk' });
    }
  }
  return { G, near };
}

// 학교에서 거꾸로 탐색 → 각 노드에서 학교까지 최소 시간
function solve(G, target) {
  const dist = new Float64Array(G.rev.length).fill(Infinity);
  const next = new Int32Array(G.rev.length).fill(-1);
  const via = new Array(G.rev.length);
  dist[target] = 0;
  const h = new Heap();
  h.push(0, target);
  while (h.size) {
    const [d, v] = h.pop();
    if (d > dist[v]) continue;
    for (const [u, c, meta] of G.rev[v]) {
      const nd = d + c;
      if (nd < dist[u]) { dist[u] = nd; next[u] = v; via[u] = meta; h.push(nd, u); }
    }
  }
  return { dist, next, via };
}

// 동네 → 학교 경로를 사람이 읽을 단계로 정리
function describe(G, sol, start) {
  const legs = [];
  let u = start;
  let cur = null;
  const at = (n) => G.label[n]?.name ?? null;
  while (sol.next[u] !== -1) {
    const v = sol.next[u];
    const meta = sol.via[u];
    const cost = sol.dist[u] - sol.dist[v] - (meta.penalty ?? 0);
    if (meta.t === 'walk') {
      if (cur?.mode !== 'walk') { cur = { mode: 'walk', min: 0 }; legs.push(cur); }
      cur.min += cost;
    } else if (meta.t === 'board') {
      if (cur && cur.mode !== 'walk' && !cur.to) cur.to = at(u); // 환승: 앞 구간은 여기서 내림
      cur = { mode: meta.mode, line: meta.line, from: at(u) ?? cur?.to ?? null, min: cost, transfer: !!meta.transfer };
      legs.push(cur);
    } else if (meta.t === 'ride') {
      cur.min += cost;
    } else if (meta.t === 'alight') {
      cur.min += cost;
      cur.to = at(v);
    }
    u = v;
  }
  return legs.map((l) => ({ ...l, min: Math.round(l.min * 10) / 10 }));
}

// 보여주는 통학 시간 = 경로 단계 시간의 합 (탈 때 불이익 제외)
function realMinutes(legs) {
  return Math.round(legs.reduce((a, l) => a + l.min, 0));
}

const LEG_NAME = { walk: '걷기', bus: '버스', village: '마을버스', subway: '' };
export function legsText(legs) {
  return legs
    .filter((l) => !(l.mode === 'walk' && l.min < 0.5))
    .map((l) => (l.mode === 'walk' ? `걷기 ${Math.round(l.min)}분` : l.mode === 'subway' ? `${l.line} ${l.from ?? ''}→${l.to ?? ''}` : `${LEG_NAME[l.mode]} ${l.line}(${l.from ?? ''}→${l.to ?? ''})`))
    .join(' → ');
}

// ───────── 실행 ─────────
export function main() {
  for (const f of ['data/dongs-busan.json', 'data/schools-busan.json']) {
    if (!fs.existsSync(f)) throw new Error(`${f}이 없어요. make-dongs.mjs를 먼저 실행해 주세요.`);
  }
  const dongs = JSON.parse(fs.readFileSync('data/dongs-busan.json', 'utf8')).dongs;
  const schools = JSON.parse(fs.readFileSync('data/schools-busan.json', 'utf8')).schools;
  const subway = loadSubway();
  const bus = fs.existsSync('data/bus-busan.json') ? JSON.parse(fs.readFileSync('data/bus-busan.json', 'utf8')) : null;
  if (!bus) console.log('※ data/bus-busan.json이 없어서 버스 없이 지하철과 걷기로만 계산해요. fetch-bus.mjs를 먼저 실행하면 버스도 들어가요.\n');

  const { G, near } = buildNetwork(subway, bus);

  // 동네: 중심점에서 1km 안 정류장·역으로 걷기
  const dongNode = dongs.map((d) => {
    const n = G.node(`d:${d.lawd}|${d.dong}`, { kind: 'dong', name: d.dong });
    for (const [p, km] of near(d.lat, d.lng, ASSUME.maxAccessKm)) G.edge(n, p.n, walkMin(km), { t: 'walk' });
    return n;
  });

  const out = {
    generatedAt: new Date().toISOString(),
    method: '동네 중심점 → 가까운 정류장·역까지 걷기 → 버스·지하철(환승 포함) → 학교까지 걷기 중 가장 빠른 경로. 평소 출근 시간대 기준 추정',
    assumptions: ASSUME,
    sources: ['부산광역시_부산버스정보시스템(BIMS)', '부산교통공사_도시철도역사정보', '부산교통공사_역간 거리 및 소요시간 정보'],
    busIncluded: !!bus,
    subwayMissing: subway.missing,
    schools: [],
  };

  for (const s of schools) {
    // 학교로 걸어 들어가는 곳 연결, 1.5km 안 동네는 아예 걸어오는 경우도 계산
    const sn = G.node(`s:${s.name}`, { kind: 'school', name: s.name });
    const added = [];
    // 학교 쪽은 거리만 보면 산 너머 정류장에서 걸어 넘는 계산이 나와서, 이름에 학교가 들어간 곳만 인정
    // "동의대학교" → "동의대", "국립부경대학교" → "부경대"(정류장 이름엔 "국립"이 없음), "국립한국해양대학교" → "한국해양대" → 없으면 "해양대"
    const base = s.name.replace(/\s*\(.*\)\s*$/, '').replace(/학교$/, '');
    const cands = near(s.lat, s.lng, ASSUME.schoolNamedKm);
    const nameOf = (p) => G.label[p.n]?.name ?? '';
    const tries = [...new Set([base, base.replace(/^국립/, ''), base.replace(/^국립/, '').replace(/^한국/, '')])];
    const short = tries.find((t) => t.length >= 2 && cands.some(([p]) => nameOf(p).includes(t))) ?? base;
    const named = cands.filter(([p]) => nameOf(p).includes(short));
    const fallback = named.length === 0;
    for (const [p, km] of cands) {
      const ok = fallback ? km <= ASSUME.schoolFallbackKm : (G.label[p.n]?.name ?? '').includes(short);
      if (ok) { G.edge(p.n, sn, walkMin(km), { t: 'walk' }); added.push(p.n); }
    }
    dongs.forEach((d, i) => {
      const km = distKm(d.lat, d.lng, s.lat, s.lng);
      if (km <= ASSUME.maxDirectWalkKm) { G.edge(dongNode[i], sn, walkMin(km), { t: 'walk' }); added.push(dongNode[i]); }
    });

    const sol = solve(G, sn);
    out.schools.push({
      name: s.name,
      lat: s.lat,
      lng: s.lng,
      accessStops: fallback ? `학교 이름이 들어간 정류장·역이 없어 ${ASSUME.schoolFallbackKm}km 안 전부` : named.map(([p]) => G.label[p.n].name).filter((v, i, a) => a.indexOf(v) === i),
      dongs: dongs.map((d, i) => {
        const reach = Number.isFinite(sol.dist[dongNode[i]]);
        const legs = reach ? describe(G, sol, dongNode[i]) : [];
        return {
          lawd: d.lawd,
          gu: d.gu,
          dong: d.dong,
          straightKm: +distKm(d.lat, d.lng, s.lat, s.lng).toFixed(2),
          min: reach ? realMinutes(legs) : null,
          legs,
        };
      }),
    });
    // 다음 학교 계산에 이 학교로 가는 간선이 섞이지 않게 지움 (학교 노드로 들어오는 간선 = sn의 rev 목록)
    G.rev[sn] = [];
  }

  fs.mkdirSync('data', { recursive: true });
  fs.writeFileSync(CONFIG.outFile, JSON.stringify(out));

  // ───────── 화면 요약 ─────────
  console.log(`지하철 역 ${subway.stations.size}개, 버스 ${bus ? `노선 ${bus.routes.length}개·정류장 ${bus.stops.length}개` : '없음'}, 동네 ${dongs.length}개, 학교 ${schools.length}곳`);
  if (subway.missing.length) console.log(`역 위치가 없어 빠진 역: ${subway.missing.join(', ')}`);
  const pv = out.schools.find((x) => x.name === CONFIG.previewSchool);
  if (pv) {
    const list = pv.dongs.filter((d) => d.min != null).sort((a, b) => a.min - b.min).slice(0, CONFIG.previewCount);
    console.log(`\n${pv.name} 좌표(교육부 자료): ${pv.lat}, ${pv.lng}`);
    console.log(`${pv.name}으로 걸어 들어가는 정류장·역(이름에 학교가 들어간 곳): ${Array.isArray(pv.accessStops) ? pv.accessStops.join(', ') : pv.accessStops}`);
    console.log(`\n[미리보기] ${pv.name}까지 통학 시간이 짧은 동네 ${CONFIG.previewCount}곳 (평소 출근 시간대 추정)`);
    console.log('분 | 직선km | 구 동 | 경로');
    for (const d of list) console.log(`${String(d.min).padStart(3)} | ${d.straightKm.toFixed(1).padStart(4)} | ${d.gu} ${d.dong} | ${legsText(d.legs)}`);
    const unreachable = pv.dongs.filter((d) => d.min == null);
    if (unreachable.length) console.log(`\n경로를 못 찾은 동네 ${unreachable.length}곳: ${unreachable.slice(0, 10).map((d) => `${d.gu} ${d.dong}`).join(', ')}${unreachable.length > 10 ? ' …' : ''}`);
  }
  console.log(`\n저장: ${CONFIG.outFile}`);
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  try { main(); } catch (e) { console.error(e.message); process.exit(1); }
}
