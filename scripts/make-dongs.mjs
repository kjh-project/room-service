// 부산 전체 동네 중심점과 부산 대학교 목록을 만드는 스크립트
// 준비물 (공공데이터포털에서 직접 내려받아 이 폴더의 raw/ 안에 넣기, 로그인 불필요):
//   1) 소상공인시장진흥공단_상가(상권)정보 → 압축을 풀고 "부산" CSV
//   2) 교육부_대학교 주소기반 좌표정보 (받은 XLSX 그대로 넣어도 됨)
// 실행: node make-dongs.mjs
// 결과: data/dongs-busan.json (동네 중심점), data/schools-busan.json (부산 대학교 좌표)
//
// 동네 = 법정동. 단 "중앙동1가·2가"처럼 "○가"로 나뉜 동은 학생 입장에서 한 동네라 "중앙동"으로 합침,
// 기장군의 "○○리"는 읍·면으로 묶음("기장읍")
// 동네 중심점 = 그 동네 가게 좌표의 중앙값 (사람이 실제로 다니는 쪽이 중심이 됨)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const CONFIG = {
  region: '부산',
  rawDir: 'raw',
  outDir: 'data',
  minStores: 30, // 가게가 이보다 적은 동네는 중심점이 부정확해서 뺌
  nearRadiusM: 500, // 생활 편의를 셀 반경: 동네 중심에서 직선 500m (동네 넓이와 상관없이 같은 기준으로 비교하려고)
};

// 생활 편의: 상가정보 업종 소분류(없으면 중분류) 이름으로 셈. 실제 업종 이름은 실행 결과의 "예시"로 확인
export const AMENITIES = [
  { key: 'convenience', label: '편의점', re: /편의점/ },
  { key: 'laundry', label: '빨래방·세탁소', re: /빨래|세탁/ },
  { key: 'clinic', label: '병원·의원', re: /의원|병원/, not: /동물|한방|한의|요양/ },
  { key: 'pharmacy', label: '약국', re: /약국/ },
  { key: 'grocery', label: '마트·슈퍼', re: /슈퍼|마트/ }, // "반찬/식료품 소매업"은 마트가 아니라서 뺌
  { key: 'study', label: '스터디카페·독서실', re: /독서실|스터디/ }, // 카페보다 먼저 봐야 "스터디 카페"가 카페로 안 셈
  { key: 'cafe', label: '카페', re: /카페|커피/ },
  { key: 'gym', label: '헬스장', re: /헬스|체력\s*단련|피트니스/ },
];

// 동네 이름 정리 (build-rent.mjs와 같은 규칙)
// - "중앙동1가" → "중앙동" (○가는 한 동네)
// - 기장군처럼 "읍·면 + 리" 지역은 리가 너무 작아서 읍·면으로 묶음: "기장읍 교리" → "기장읍"
//   상가정보에 리 이름만 있으면("교리") 행정동명("기장읍")을 씀
export function normalizeDong(name, adminName = '') {
  const n = String(name).trim().replace(/\s+/g, ' ');
  const eup = n.match(/^(\S+[읍면]) \S+리$/);
  if (eup) return eup[1];
  if (/리$/.test(n) && /[읍면]$/.test(String(adminName).trim())) return String(adminName).trim();
  return n.replace(/\d+가$/, '');
}

// ───────── XLSX 읽기 (추가 설치 없이, 첫 번째 시트만) ─────────
function unzipEntries(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 66000); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('XLSX 파일 구조를 읽지 못했어요.');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const files = {};
  for (let n = 0; n < count; n++) {
    const method = buf.readUInt16LE(p + 10);
    const size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const data = buf.subarray(start, start + size);
    files[name] = () => (method === 8 ? zlib.inflateRawSync(data) : data).toString('utf8');
    p += 46 + nameLen + extraLen + commentLen;
  }
  return files;
}

const xmlText = (s) =>
  s.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

function xlsxToCsvText(buf) {
  const files = unzipEntries(buf);
  const shared = [];
  if (files['xl/sharedStrings.xml']) {
    for (const m of files['xl/sharedStrings.xml']().matchAll(/<si>([\s\S]*?)<\/si>/g)) {
      shared.push([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => xmlText(t[1])).join(''));
    }
  }
  const sheetName = Object.keys(files).filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort()[0];
  if (!sheetName) throw new Error('XLSX에서 시트를 못 찾았어요.');
  const colIdx = (ref) => [...ref.replace(/\d+/g, '')].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;
  const lines = [];
  for (const row of files[sheetName]().matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const cells = [];
    for (const c of row[1].matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = c[1].match(/r="([A-Z]+\d+)"/)?.[1];
      const type = c[1].match(/t="(\w+)"/)?.[1];
      const inner = c[2] ?? '';
      let v = inner.match(/<v>([\s\S]*?)<\/v>/)?.[1];
      if (type === 's') v = shared[Number(v)];
      else if (type === 'inlineStr') v = [...inner.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => xmlText(t[1])).join('');
      else if (v != null) v = xmlText(v);
      cells[ref ? colIdx(ref) : cells.length] = v ?? '';
    }
    lines.push(Array.from(cells, (x) => `"${String(x ?? '').replace(/\r?\n/g, ' ').replace(/"/g, '""')}"`).join(','));
  }
  return lines.join('\n');
}

// ───────── CSV 읽기 (UTF-8 / EUC-KR 둘 다) ─────────
function readText(file) {
  const buf = fs.readFileSync(file);
  if (file.toLowerCase().endsWith('.xlsx')) return xlsxToCsvText(buf);
  const utf8 = new TextDecoder('utf-8').decode(buf);
  const bad = (utf8.slice(0, 5000).match(/�/g) || []).length;
  return bad > 5 ? new TextDecoder('euc-kr').decode(buf) : utf8.replace(/^﻿/, '');
}

function parseLine(line) {
  const out = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ',') { out.push(cur); cur = ''; }
    else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

// 엑셀에서 온 파일은 맨 위에 제목 줄이 있을 수 있어서, 앞 10줄 중 열 이름 줄을 찾아 씀
function readCsv(text, file, mustHave) {
  const lines = text.split(/\r?\n/).filter((l) => l.replace(/[,"]/g, '').trim());
  const h = lines.slice(0, 10).findIndex((l) => mustHave.every((w) => l.includes(w)));
  if (h < 0) throw new Error(`${path.basename(file)}에서 열 이름 줄(${mustHave.join(', ')})을 못 찾았어요. 첫 줄: ${lines[0]}`);
  return { header: parseLine(lines[h]), rows: lines.slice(h + 1).map(parseLine) };
}

function col(header, names, file, optional = false) {
  for (const n of names) {
    const i = header.indexOf(n);
    if (i >= 0) return i;
  }
  if (optional) return -1;
  throw new Error(`${path.basename(file)}에서 "${names.join(' 또는 ')}" 열을 못 찾았어요. 열 이름: ${header.join(', ')}`);
}

// 두 좌표 사이 직선거리(m). 부산 범위에서는 이 근사로 충분히 정확함
export function distM(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const x = ((lng2 - lng1) * Math.PI / 180) * Math.cos(((lat1 + lat2) / 2) * Math.PI / 180);
  const y = (lat2 - lat1) * Math.PI / 180;
  return Math.sqrt(x * x + y * y) * R;
}

// 중심에서 radius 안에 있는 생활 편의 가게 수 (동네 경계와 상관없이 셈)
export function countNear(center, points, keys, radius) {
  const out = Object.fromEntries(keys.map((k) => [k, 0]));
  const dLat = radius / 111000;
  for (const p of points) {
    if (Math.abs(p.lat - center.lat) > dLat) continue; // 빠른 거르기
    if (distM(center.lat, center.lng, p.lat, p.lng) <= radius) out[p.key] += 1;
  }
  return out;
}

const median = (arr) => {
  const a = [...arr].sort((x, y) => x - y);
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
};

// ───────── 실행 ─────────
export function main() {
  if (!fs.existsSync(CONFIG.rawDir)) throw new Error(`${CONFIG.rawDir} 폴더가 없어요. 내려받은 파일을 넣어 주세요.`);
  const files = fs.readdirSync(CONFIG.rawDir).filter((f) => /\.(csv|xlsx)$/i.test(f)).map((f) => path.join(CONFIG.rawDir, f));

  let store, univ;
  for (const f of files) {
    const text = readText(f);
    const head = text.split(/\r?\n/, 10).join('\n');
    if (head.includes('상호명') && head.includes('법정동')) store = { f, text };
    else if (head.includes('학교명') && head.includes('위도')) univ = { f, text };
  }
  if (!store) throw new Error('raw 폴더에서 상가(상권)정보 파일을 못 찾았어요.');
  if (!univ) throw new Error('raw 폴더에서 대학교 좌표 파일을 못 찾았어요.');

  // ── 동네 중심점 ──
  const s = readCsv(store.text, store.f, ['상호명', '법정동']);
  const iSido = col(s.header, ['시도명'], store.f);
  const iGuCode = col(s.header, ['시군구코드'], store.f);
  const iGu = col(s.header, ['시군구명'], store.f);
  const iDong = col(s.header, ['법정동명'], store.f);
  const iAdmin = col(s.header, ['행정동명'], store.f, true);
  const iLat = col(s.header, ['위도'], store.f);
  const iLng = col(s.header, ['경도'], store.f);
  const iCat = col(s.header, ['상권업종소분류명', '업종소분류명'], store.f, true);
  const iCat2 = col(s.header, ['상권업종중분류명', '업종중분류명'], store.f, true);
  const amenityExamples = Object.fromEntries(AMENITIES.map((a) => [a.key, new Map()]));
  const amenityPoints = []; // 반경 안 개수를 세려고 생활 편의 가게 좌표를 모아 둠

  const groups = {};
  for (const r of s.rows) {
    if (!r[iSido]?.includes(CONFIG.region)) continue;
    const lat = Number(r[iLat]);
    const lng = Number(r[iLng]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || !r[iDong]) continue;
    const key = `${r[iGuCode].slice(0, 5)}|${r[iGu]}|${normalizeDong(r[iDong], iAdmin >= 0 ? r[iAdmin] : '')}`;
    const g = (groups[key] ??= { lats: [], lngs: [], parts: new Set(), amen: {} });
    const cat = iCat >= 0 ? r[iCat] : iCat2 >= 0 ? r[iCat2] : '';
    if (cat) {
      for (const a of AMENITIES) {
        if (a.re.test(cat) && !(a.not && a.not.test(cat))) {
          g.amen[a.key] = (g.amen[a.key] ?? 0) + 1;
          amenityPoints.push({ key: a.key, lat, lng });
          const ex = amenityExamples[a.key];
          ex.set(cat, (ex.get(cat) ?? 0) + 1);
          break;
        }
      }
    }
    g.lats.push(lat);
    g.lngs.push(lng);
    g.parts.add(r[iDong]);
  }

  const dongs = [];
  const skipped = [];
  for (const [key, g] of Object.entries(groups)) {
    const [lawd, gu, dong] = key.split('|');
    if (g.lats.length < CONFIG.minStores) { skipped.push(`${gu} ${dong}(${g.lats.length})`); continue; }
    dongs.push({
      lawd, gu, dong,
      parts: [...g.parts].sort(), // 합친 원래 법정동 이름
      lat: +median(g.lats).toFixed(6),
      lng: +median(g.lngs).toFixed(6),
      stores: g.lats.length,
      amenities: Object.fromEntries(AMENITIES.map((a) => [a.key, g.amen[a.key] ?? 0])),
    });
  }
  dongs.sort((a, b) => a.lawd.localeCompare(b.lawd) || a.dong.localeCompare(b.dong, 'ko'));
  const amenityKeys = AMENITIES.map((a) => a.key);
  for (const d of dongs) d.near = countNear(d, amenityPoints, amenityKeys, CONFIG.nearRadiusM);

  // ── 부산 대학교 ──
  const u = readCsv(univ.text, univ.f, ['학교명', '위도']);
  const uName = col(u.header, ['학교명'], univ.f);
  const uLat = col(u.header, ['위도'], univ.f);
  const uLng = col(u.header, ['경도'], univ.f);
  const uBranch = col(u.header, ['본분교'], univ.f, true);
  const uState = col(u.header, ['학교상태'], univ.f, true);
  const uKind = col(u.header, ['학교구분', '학제'], univ.f, true);
  const uRegion = col(u.header, ['지역', '시도'], univ.f, true);
  const uAddr = col(u.header, ['도로명주소', '주소'], univ.f, true);
  const uCode = col(u.header, ['학교코드'], univ.f, true);

  const schools = [];
  for (const r of u.rows) {
    const inRegion =
      (uRegion >= 0 && r[uRegion]?.includes(CONFIG.region)) || (uAddr >= 0 && r[uAddr]?.startsWith(CONFIG.region));
    if (!inRegion) continue;
    if (uState >= 0 && /폐|통폐합/.test(r[uState])) continue;
    if (/대학원/.test(r[uName]) || (uKind >= 0 && /대학원/.test(r[uKind]))) continue; // 대학원대학교는 학부생이 없음
    if (/사이버|디지털대학/.test(r[uName]) || (uKind >= 0 && /원격|사이버/.test(r[uKind]))) continue; // 원격대학은 통학하는 학생이 없음
    const lat = Number(r[uLat]);
    const lng = Number(r[uLng]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const branch = uBranch >= 0 ? r[uBranch] : '';
    schools.push({
      code: uCode >= 0 ? r[uCode] : '',
      name: r[uName] + (branch && branch !== '본교' ? ` (${branch})` : ''),
      kind: uKind >= 0 ? r[uKind] : '',
      address: uAddr >= 0 ? r[uAddr] : '',
      lat, lng,
    });
  }
  schools.sort((a, b) => a.name.localeCompare(b.name, 'ko'));

  fs.mkdirSync(CONFIG.outDir, { recursive: true });
  const dongFile = path.join(CONFIG.outDir, 'dongs-busan.json');
  const schoolFile = path.join(CONFIG.outDir, 'schools-busan.json');
  fs.writeFileSync(dongFile, JSON.stringify({
    rule: '동네 = 법정동("○가"는 합침), 중심점 = 그 동네 가게 좌표의 중앙값',
    amenityLabels: Object.fromEntries(AMENITIES.map((a) => [a.key, a.label])),
    nearRadiusM: CONFIG.nearRadiusM,
    amenityRule: AMENITIES.map((a) => `${a.label}: 상가정보 업종 소분류 이름에 /${a.re.source}/${a.not ? ` (제외 /${a.not.source}/)` : ''}`),
    source: path.basename(store.f),
    dongs, skipped,
  }, null, 2));
  fs.writeFileSync(schoolFile, JSON.stringify({ source: path.basename(univ.f), schools }, null, 2));

  const merged = dongs.filter((d) => d.parts.length > 1);
  console.log(`부산 동네 ${dongs.length}개 (구·군 ${new Set(dongs.map((d) => d.lawd)).size}개)`);
  console.log(`여러 법정동을 합친 동네(○가·읍면의 리) ${merged.length}개: ${merged.slice(0, 8).map((d) => `${d.gu} ${d.dong}(${d.parts.length})`).join(', ')}${merged.length > 8 ? ' …' : ''}`);
  if (iCat < 0 && iCat2 < 0) console.log('업종 이름 열을 못 찾아서 생활 편의 개수는 0으로 저장했어요.');
  else {
    console.log('생활 편의로 센 업종 (부산 전체 개수, 업종 이름 예시):');
    for (const a of AMENITIES) {
      const ex = [...amenityExamples[a.key].entries()].sort((x, y) => y[1] - x[1]);
      const total = ex.reduce((t, [, n]) => t + n, 0);
      console.log(`  ${a.label} ${total}개: ${ex.slice(0, 4).map(([k, n]) => `${k}(${n})`).join(', ') || '없음'}`);
    }
  }
  if (amenityPoints.length) {
    console.log(`동네 중심에서 ${CONFIG.nearRadiusM}m 안 생활 편의 (부산 동네 ${dongs.length}곳의 25%·중앙·75%):`);
    for (const a of AMENITIES) {
      const v = dongs.map((d) => d.near[a.key]).sort((x, y) => x - y);
      const q = (p) => v[Math.min(v.length - 1, Math.floor(p * (v.length - 1)))];
      console.log(`  ${a.label} ${q(0.25)}·${q(0.5)}·${q(0.75)}`);
    }
    const ex = dongs.find((d) => d.dong === '가야동');
    if (ex) console.log(`  예) 가야동: ${AMENITIES.map((a) => `${a.label} ${ex.near[a.key]}`).join(', ')}`);
  }
  console.log(`가게가 ${CONFIG.minStores}개 미만이라 뺀 동네 ${skipped.length}개: ${skipped.join(', ') || '없음'}`);
  console.log(`\n부산 대학교 ${schools.length}곳:`);
  for (const sc of schools) console.log(`  ${sc.name}${sc.kind ? ` [${sc.kind}]` : ''} ${sc.address}`);
  console.log(`\n저장: ${dongFile}, ${schoolFile}`);
  return { dongs, schools, skipped };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  try { main(); } catch (e) { console.error(e.message); process.exit(1); }
}
