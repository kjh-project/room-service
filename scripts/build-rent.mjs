// 부산 전체 동네별 "원룸 월세 시세" 데이터를 만드는 스크립트
// 먼저 make-dongs.mjs를 실행해서 data/dongs-busan.json, data/schools-busan.json을 만들어 둘 것
// 실행 (PowerShell):
//   $env:DATA_GO_KR_KEY="공공데이터포털 일반 인증키(Decoding)"
//   node build-rent.mjs
// 결과: data/rent-busan.json (사이트에서 쓸 데이터), 화면에는 미리보기 학교 기준 가까운 동네 요약
// 받아 온 원본은 cache/ 폴더에 저장해서, 다시 돌릴 때 지난달 이전 자료는 새로 받지 않음

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// ───────── 설정 ─────────
const CONFIG = {
  dongsFile: 'data/dongs-busan.json',
  schoolsFile: 'data/schools-busan.json',
  outFile: 'data/rent-busan.json',
  previewSchool: '동의대학교', // 화면 미리보기용 학교
  previewCount: 15, // 미리보기에서 보여줄 가까운 동네 수
  months: 12, // 최근 몇 개월
  oneRoomMaxArea: 33, // 원룸으로 볼 최대 전용면적(㎡), 약 10평
  maxDepositRatio: 240, // 보증금이 월세의 240배 넘으면 준전세(반전세)라 월세 시세에서 뺌
  minCount: 30, // 이보다 거래가 적으면 "거래 적음"으로 표시
};

// 동네 이름 정리 (make-dongs.mjs와 같은 규칙): "중앙동1가" → "중앙동", "기장읍 교리" → "기장읍"
function normalizeDong(name) {
  const n = String(name).trim().replace(/\s+/g, ' ');
  const eup = n.match(/^(\S+[읍면]) \S+리$/);
  if (eup) return eup[1];
  return n.replace(/\d+가$/, '');
}

const TYPES = [
  { key: 'officetel', name: '오피스텔', url: 'https://apis.data.go.kr/1613000/RTMSDataSvcOffiRent/getRTMSDataSvcOffiRent', areaKey: 'excluUseAr' },
  { key: 'villa', name: '연립/다세대', url: 'https://apis.data.go.kr/1613000/RTMSDataSvcRHRent/getRTMSDataSvcRHRent', areaKey: 'excluUseAr' },
  // 다가구 면적(totalFloorAr)은 원룸 한 칸 면적인지 확인 전이라 원룸 시세에는 넣지 않고 참고로만 씀
  { key: 'house', name: '단독/다가구', url: 'https://apis.data.go.kr/1613000/RTMSDataSvcSHRent/getRTMSDataSvcSHRent', areaKey: 'totalFloorAr' },
];

// 원룸은 오피스텔 원룸과 빌라(연립/다세대) 원룸을 나눠서 봄.
// 보증금 구간으로 나누면 구간마다 방 종류가 섞여서 숫자가 거꾸로 나와서(보증금이 낮은데 월세도 낮음) 쓰지 않음
const ONEROOM_KINDS = [
  { key: 'officetel', label: '오피스텔 원룸' },
  { key: 'villa', label: '빌라 원룸' },
];

// ───────── 공통 ─────────
const KEY = process.env.DATA_GO_KR_KEY;
const fetchImpl = globalThis.__mockFetch ?? globalThis.fetch;
const CACHE_DIR = 'cache';

const num = (v) => (v == null || v === '' ? NaN : Number(String(v).replace(/,/g, '')));

function quantile(arr, q) {
  const a = arr.filter(Number.isFinite).sort((x, y) => x - y);
  if (!a.length) return null;
  const pos = (a.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return Math.round(a[lo] + (a[hi] - a[lo]) * (pos - lo));
}

function recentMonths(n, now = new Date()) {
  const out = [];
  const d = new Date(now.getFullYear(), now.getMonth(), 1);
  for (let i = 0; i < n; i++) {
    d.setMonth(d.getMonth() - 1); // 이번 달은 신고가 덜 돼서 지난달부터
    out.push(`${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`);
  }
  return out; // 최신순
}

function parseItems(xml) {
  const items = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const obj = {};
    for (const f of m[1].matchAll(/<(\w+)>([^<]*)<\/\1>/g)) obj[f[1]] = f[2].trim();
    items.push(obj);
  }
  return items;
}

async function fetchMonth(type, lawd, ymd, latestYmd) {
  const file = path.join(CACHE_DIR, `${type.key}-${lawd}-${ymd}.json`);
  // 가장 최근 달은 늦게 신고되는 거래가 계속 들어오니까 매번 새로 받음
  if (ymd !== latestYmd && fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));

  const all = [];
  for (let page = 1; page <= 30; page++) {
    const qs = new URLSearchParams({ serviceKey: KEY, LAWD_CD: lawd, DEAL_YMD: ymd, pageNo: String(page), numOfRows: '1000' });
    const res = await fetchImpl(`${type.url}?${qs}`);
    const xml = await res.text();
    const code = xml.match(/<resultCode>([^<]*)</)?.[1];
    if (!code || !['00', '000'].includes(code)) {
      const msg = xml.match(/<resultMsg>([^<]*)</)?.[1] ?? xml.slice(0, 150).replace(/\s+/g, ' ');
      throw new Error(`${type.name} ${lawd} ${ymd}: ${code ?? ''} ${msg}`);
    }
    all.push(...parseItems(xml));
    const total = num(xml.match(/<totalCount>([^<]*)</)?.[1]);
    if (!Number.isFinite(total) || page * 1000 >= total) break;
  }
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  fs.writeFileSync(file, JSON.stringify(all));
  return all;
}

// ───────── 정리 ─────────
function normalize(raw, type, lawd) {
  const deposit = num(raw.deposit);
  const rent = num(raw.monthlyRent);
  return {
    type: type.key,
    lawd,
    dong: normalizeDong(raw.umdNm || '(동 없음)'),
    ym: `${raw.dealYear}${String(raw.dealMonth).padStart(2, '0')}`,
    deposit,
    rent,
    area: num(raw[type.areaKey]),
    buildYear: num(raw.buildYear),
    contract: raw.contractType || '', // 신규 / 갱신 / (예전 자료는 빈칸)
    preDeposit: num(raw.preDeposit),
    preRent: num(raw.preMonthlyRent),
  };
}

// 월세 분포: 5만 원 구간별 거래 수 (20 미만, 20~25, …, 70 이상)
export const HIST_EDGES = [20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70];
function histogram(rows) {
  const counts = new Array(HIST_EDGES.length + 1).fill(0);
  for (const r of rows) {
    let i = HIST_EDGES.findIndex((e) => r.rent < e);
    if (i < 0) i = HIST_EDGES.length;
    counts[i]++;
  }
  return counts;
}

function rentStats(rows) {
  const rents = rows.map((r) => r.rent);
  return { count: rows.length, p25: quantile(rents, 0.25), p50: quantile(rents, 0.5), p75: quantile(rents, 0.75) };
}

function summarizeDong(rows, months) {
  const wolse = rows.filter((r) => r.rent > 0 && Number.isFinite(r.deposit));
  // 지금 시세 = 신규 계약만 (갱신은 예전 가격일 수 있음), 준전세(보증금 > 월세 240배)는 뺌
  const newContracts = wolse.filter((r) => r.contract !== '갱신');
  const fresh = newContracts.filter((r) => r.deposit <= r.rent * CONFIG.maxDepositRatio);

  const oneRoom = fresh.filter((r) => r.type !== 'house' && r.area > 0 && r.area <= CONFIG.oneRoomMaxArea);

  const half = Math.floor(months.length / 2);
  const recentSet = new Set(months.slice(0, half));
  const recent = oneRoom.filter((r) => recentSet.has(r.ym));
  const before = oneRoom.filter((r) => !recentSet.has(r.ym));
  const recentP50 = quantile(recent.map((r) => r.rent), 0.5);
  const beforeP50 = quantile(before.map((r) => r.rent), 0.5);
  const trustTrend = recent.length >= CONFIG.minCount && before.length >= CONFIG.minCount;

  // 같은 보증금으로 재계약했을 때 월세가 얼마나 올랐는지
  const renew = wolse.filter(
    (r) => r.contract === '갱신' && r.preRent > 0 && r.preDeposit === r.deposit,
  );

  const byType = {};
  for (const t of TYPES) {
    const tr = fresh.filter((r) => r.type === t.key);
    if (!tr.length) continue;
    byType[t.key] = {
      name: t.name,
      ...rentStats(tr),
      depositP50: quantile(tr.map((r) => r.deposit), 0.5),
      areaP50: quantile(tr.map((r) => r.area), 0.5),
    };
  }

  return {
    oneRoom: {
      ...rentStats(oneRoom),
      lowData: oneRoom.length < CONFIG.minCount,
      depositP50: quantile(oneRoom.map((r) => r.deposit), 0.5),
      areaP50: quantile(oneRoom.map((r) => r.area), 0.5),
      buildYearP50: quantile(oneRoom.map((r) => r.buildYear), 0.5),
      hist: histogram(oneRoom),
      byKind: ONEROOM_KINDS.map((k) => {
        const kr = oneRoom.filter((r) => r.type === k.key);
        const s = rentStats(kr);
        return {
          kind: k.key,
          label: k.label,
          ...s,
          lowData: s.count < CONFIG.minCount,
          depositP50: quantile(kr.map((r) => r.deposit), 0.5),
          areaP50: quantile(kr.map((r) => r.area), 0.5),
          buildYearP50: quantile(kr.map((r) => r.buildYear), 0.5),
        };
      }),
      trend: trustTrend
        ? { recentMonths: half, recentP50, beforeP50, change: recentP50 - beforeP50 }
        : null,
    },
    renewal: renew.length >= CONFIG.minCount
      ? { count: renew.length, increaseP50: quantile(renew.map((r) => r.rent - r.preRent), 0.5) }
      : { count: renew.length, increaseP50: null },
    byType,
    counts: {
      all: rows.length,
      jeonse: rows.length - wolse.length,
      wolse: wolse.length,
      fresh: fresh.length,
      semiJeonse: newContracts.length - fresh.length, // 신규 계약 중 준전세라 뺀 건수
    },
  };
}

// ───────── 실행 ─────────
function distKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const toR = (d) => (d * Math.PI) / 180;
  const a = Math.sin(toR(lat2 - lat1) / 2) ** 2 + Math.cos(toR(lat1)) * Math.cos(toR(lat2)) * Math.sin(toR(lng2 - lng1) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export async function main(now = new Date()) {
  if (!KEY && !globalThis.__mockFetch) {
    console.error('DATA_GO_KR_KEY 환경변수에 인증키(Decoding)를 넣어 주세요.');
    process.exit(1);
  }
  for (const f of [CONFIG.dongsFile, CONFIG.schoolsFile]) {
    if (!fs.existsSync(f)) {
      console.error(`${f}이 없어요. make-dongs.mjs를 먼저 실행해 주세요.`);
      process.exit(1);
    }
  }
  const dongInfo = JSON.parse(fs.readFileSync(CONFIG.dongsFile, 'utf8')).dongs;
  const schools = JSON.parse(fs.readFileSync(CONFIG.schoolsFile, 'utf8')).schools;
  const infoOf = Object.fromEntries(dongInfo.map((d) => [`${d.lawd}|${d.dong}`, d]));
  const guOf = Object.fromEntries(dongInfo.map((d) => [d.lawd, d.gu]));
  const lawds = Object.keys(guOf).sort();

  const months = recentMonths(CONFIG.months, now);
  const rows = [];
  const failed = [];
  let done = 0;
  const totalJobs = lawds.length * TYPES.length * months.length;

  for (const lawd of lawds) {
    for (const type of TYPES) {
      for (const ymd of months) {
        try {
          const items = await fetchMonth(type, lawd, ymd, months[0]);
          for (const it of items) rows.push(normalize(it, type, lawd));
        } catch (e) {
          failed.push(e.message);
        }
        done++;
        if (done % 50 === 0) console.log(`  받는 중 ${done}/${totalJobs}`);
      }
    }
  }

  const groups = {};
  for (const r of rows) (groups[`${r.lawd}|${r.dong}`] ??= []).push(r);

  const dongs = Object.entries(groups)
    .map(([k, rs]) => {
      const [lawd, dong] = k.split('|');
      const info = infoOf[k];
      return {
        lawd,
        gu: guOf[lawd],
        dong,
        lat: info?.lat ?? null, // 가게가 적어 중심점을 못 구한 동네는 null
        lng: info?.lng ?? null,
        ...summarizeDong(rs, months),
      };
    })
    .sort((a, b) => a.lawd.localeCompare(b.lawd) || a.dong.localeCompare(b.dong, 'ko'));

  const out = {
    region: '부산',
    period: { from: months.at(-1), to: months[0] },
    generatedAt: now.toISOString(),
    rules: {
      dong: '법정동 기준, "○가"로 나뉜 동은 합치고 기장군의 리는 읍·면으로 묶음. 중심점 = 그 동네 가게 좌표의 중앙값',
      oneRoom: `오피스텔·연립/다세대 중 전용면적 ${CONFIG.oneRoomMaxArea}㎡ 이하, 신규 월세 계약, 보증금이 월세의 ${CONFIG.maxDepositRatio}배 이하(준전세 제외)`,
      excluded: '단독/다가구는 면적 기준을 확인하기 전이라 원룸 시세에서 빼고 유형별 참고로만 표시',
      minCount: CONFIG.minCount,
      histEdges: HIST_EDGES,
      distance: '학교와 동네 중심점 사이 직선거리',
      source: '국토교통부 전월세 실거래가(공공데이터포털)',
    },
    dongs,
    failed,
  };
  fs.mkdirSync(path.dirname(CONFIG.outFile), { recursive: true });
  fs.writeFileSync(CONFIG.outFile, JSON.stringify(out, null, 2));

  // ───────── 화면 요약 ─────────
  const f = (v) => (v == null ? '-' : String(v));
  const totalFresh = dongs.reduce((a, d) => a + d.oneRoom.count, 0);
  const totalSemi = dongs.reduce((a, d) => a + d.counts.semiJeonse, 0);
  console.log(`\n부산 ${lawds.length}개 구·군, ${dongs.length}개 동네 (${out.period.from} ~ ${out.period.to})`);
  console.log(`원룸 월세 시세에 쓴 거래 ${totalFresh}건 / 준전세라 뺀 신규 계약 ${totalSemi}건`);
  const noCoord = dongs.filter((d) => d.lat == null && d.oneRoom.count > 0);
  if (noCoord.length) console.log(`중심점이 없어 학교별 거리 계산에서 빠지는 동네: ${noCoord.map((d) => `${d.gu} ${d.dong}(${d.oneRoom.count}건)`).join(', ')}`);

  const school = schools.find((s) => s.name === CONFIG.previewSchool);
  if (!school) {
    console.log(`\n미리보기 학교 "${CONFIG.previewSchool}"를 schools-busan.json에서 못 찾았어요.`);
  } else {
    const near = dongs
      .filter((d) => d.lat != null && d.oneRoom.count > 0)
      .map((d) => ({ ...d, distKm: distKm(school.lat, school.lng, d.lat, d.lng) }))
      .sort((a, b) => a.distKm - b.distKm)
      .slice(0, CONFIG.previewCount);
    console.log(`\n[미리보기] ${school.name}에서 가까운 동네 ${CONFIG.previewCount}곳 (원룸 월세, 만원)`);
    console.log('거리 | 구/동 | 전체 25%·중앙·75% (건수) | 오피스텔 원룸 중앙 (건수) | 빌라 원룸 중앙 (건수) | 건축연도');
    for (const d of near) {
      const o = d.oneRoom;
      const k = (i) => (o.byKind[i].count ? `${f(o.byKind[i].p50)} (${o.byKind[i].count}${o.byKind[i].lowData ? '*' : ''})` : '-');
      console.log(
        `${d.distKm.toFixed(1).padStart(4)} | ${d.gu} ${d.dong} | ${f(o.p25)}·${f(o.p50)}·${f(o.p75)} (${o.count}${o.lowData ? '*' : ''}) | ${k(0)} | ${k(1)} | ${f(o.buildYearP50)}`,
      );
    }
    console.log(`\n* 거래 ${CONFIG.minCount}건 미만. 거리는 학교에서 동네 중심점까지 직선 km.`);
  }

  const contractCounts = {};
  for (const r of rows) contractCounts[r.contract || '(빈칸)'] = (contractCounts[r.contract || '(빈칸)'] ?? 0) + 1;
  console.log('계약구분 값 확인:', Object.entries(contractCounts).map(([k, v]) => `${k} ${v}건`).join(', '));
  if (failed.length) {
    console.log(`\n불러오기 실패 ${failed.length}건 (첫 3건):`);
    failed.slice(0, 3).forEach((m) => console.log('  ' + m));
  }
  console.log(`\n저장: ${CONFIG.outFile}`);
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main();
}
