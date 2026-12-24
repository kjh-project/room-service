// 빌드할 때 data/ 폴더의 공공데이터 가공 결과를 읽어서 페이지에 필요한 모양으로 합침 (브라우저로는 필요한 것만 보냄)
import fs from 'node:fs';
import path from 'node:path';
import { SCHOOL_SLUGS } from './site';

const read = (f) => JSON.parse(fs.readFileSync(path.join(process.cwd(), 'data', f), 'utf8'));

let cache;
function load() {
  if (!cache) {
    const dongsFile = read('dongs-busan.json');
    cache = {
      rent: read('rent-busan.json'),
      commute: read('commute-busan.json'),
      schools: read('schools-busan.json').schools,
      dongs: dongsFile.dongs,
      amenityLabels: dongsFile.amenityLabels ?? null, // 생활 편의 개수가 있는 데이터인지
      nearRadiusM: dongsFile.nearRadiusM ?? null, // 반경 안 개수(near)가 있는 데이터인지
    };
  }
  return cache;
}

export const MAX_MINUTES = 60; // 학교 페이지에 보여줄 통학 시간 상한
export const MIN_COUNT = 30; // 이보다 거래가 적으면 "거래 적음"

const schoolSlug = (s) => SCHOOL_SLUGS[s.name] ?? `s${s.code || s.name.length}`;

// 동네 주소(URL): 구 코드 + 동 이름으로 만든 짧은 값 (한글 주소를 피해서 어디서나 안전하게)
export function dongSlug(lawd, dong) {
  let h = 2166136261;
  for (const ch of dong) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return `${lawd}-${h.toString(36)}`;
}

export function getSchools() {
  return load().schools.map((s) => ({ slug: schoolSlug(s), name: s.name, kind: s.kind }));
}

export function getMeta() {
  const { rent, commute, amenityLabels } = load();
  return {
    rentPeriod: rent.period,
    rentRules: rent.rules,
    assumptions: commute.assumptions,
    busIncluded: commute.busIncluded,
    amenityLabels,
    generatedAt: rent.generatedAt,
  };
}

const kind = (k) => (k && k.count ? { count: k.count, p25: k.p25, p50: k.p50, p75: k.p75, deposit: k.depositP50, area: k.areaP50, built: k.buildYearP50, low: k.lowData } : null);
const legsOf = (legs) => legs.map((l) => ({ m: l.mode, l: l.line ?? null, f: l.from ?? null, t: l.to ?? null, min: Math.round(l.min) }));

function rentSummary(r) {
  const o = r?.oneRoom;
  if (!o || !o.count) return null;
  return {
    count: o.count, p25: o.p25, p50: o.p50, p75: o.p75, deposit: o.depositP50, built: o.buildYearP50, low: o.lowData,
    officetel: kind(o.byKind?.find((k) => k.kind === 'officetel')),
    villa: kind(o.byKind?.find((k) => k.kind === 'villa')),
  };
}

// 요약: 정한 규칙대로 고름 (거래 30건 이상인 동네만, 세 장이 서로 겹치지 않게)
function picks(dongs) {
  const solid = dongs.filter((d) => d.rent && !d.rent.low);
  const out = [];
  const cheapest = (list) => [...list].sort((a, b) => a.rent.p50 - b.rent.p50 || a.min - b.min)[0];
  // 월세 중간값이 같은 동네가 있으면 "가장 낮아요" 대신 같다고 밝힘
  const josa = (w) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c <= 11171 && c % 28 ? '과' : '와'; };
  // 월세 중간값이 같은 다른 동네 이름 (없으면 null)
  const tieNames = (pick, list) => {
    const same = list.filter((d) => d.id !== pick.id && d.rent.p50 === pick.rent.p50).map((d) => d.dong);
    if (!same.length) return null;
    return same.slice(0, 2).join('·') + (same.length > 2 ? ` 등 ${same.length}곳` : '');
  };
  const tieNote = (pick, list) => {
    const names = tieNames(pick, list);
    return names ? `가장 낮아요(${names}${josa(names)} 같은 ${pick.rent.p50}만 원)` : '가장 낮아요';
  };
  // 카드에 보여 줄 짧은 한 줄 (규칙 전체는 rule, 카드 아래 "어떻게 골랐나요?"에)

  // 카드 안 위치 막대: 비교 대상 동네들 가운데 이 동네가 어디쯤인지 (0 = 왼쪽 끝, 1 = 오른쪽 끝, 같은 값은 반씩)
  const posIn = (v, vals) => (vals.filter((x) => x < v).length + vals.filter((x) => x === v).length / 2) / vals.length;
  const in45 = solid.filter((d) => d.min <= 45);
  const in40 = solid.filter((d) => d.min <= 40 && d.rent.built);
  const rentTrack = (d) => ({ pos: posIn(d.rent.p50, in45.map((x) => x.rent.p50)), label: `45분 안 동네 ${in45.length}곳 중 월세 (거래 30건 이상)`, left: '낮음', right: '높음' });

  const nearest = [...solid].sort((a, b) => a.min - b.min)[0];
  if (nearest) {
    const also = [30, 45].filter((m) => cheapest(solid.filter((d) => d.min <= m))?.id === nearest.id);
    const m = also[also.length - 1];
    // 거래가 적어 뺀 동네 중에 더 가깝거나 월세가 더 낮은 곳이 있으면, 순위 말이 틀리지 않게 조건을 같이 밝힘
    const closer = dongs.filter((d) => d.min < nearest.min).sort((a, b) => a.min - b.min)[0] ?? null;
    const thinCheaper = also.length > 0 && dongs.some((d) => d.min <= m && d.rent?.low && d.rent.p50 < nearest.rent.p50);
    const within = `${m}분 안${thinCheaper ? '(거래 30건 이상)' : ''}`;
    const topic = (w) => (josa(w) === '과' ? '은' : '는');
    const notes = [
      closer && `더 가까운 ${closer.dong}(${closer.min}분)${topic(closer.dong)} 원룸 거래가 ${closer.rent ? `${closer.rent.count}건뿐이라` : '없어서'} 뺐어요`,
      also.length && (() => { const t = tieNames(nearest, solid.filter((d) => d.min <= m)); return `월세도 ${within}에서 가장 낮아요${t ? ` · ${t}${josa(t)} 같아요` : ''}`; })(),
    ].filter(Boolean);
    out.push({
      key: 'nearest',
      title: closer ? '거래 30건 이상인 동네 중 가장 가까운 곳' : '가장 가까운 동네',
      closer: Boolean(closer),
      rule: also.length ? `통학 시간이 가장 짧고, ${m}분 안 동네 중 월세 중간값도 ${tieNote(nearest, solid.filter((d) => d.min <= m))}` : '통학 시간이 가장 짧아요',
      note: notes.length ? notes.join(' · ') : null,
      track: in45.some((x) => x.id === nearest.id) ? rentTrack(nearest) : null,
      id: nearest.id,
    });
  }
  const used = () => new Set(out.map((p) => p.id));
  const pool45 = solid.filter((d) => d.min <= 45 && !used().has(d.id));
  const cheap = cheapest(pool45);
  if (cheap) out.push({ key: 'cheap45', title: '45분 안에서 월세가 낮은 동네', rule: `가장 가까운 동네를 빼고, 통학 45분 안 동네 중 원룸 월세 중간값이 ${tieNote(cheap, pool45)}`, note: (() => { const t = tieNames(cheap, pool45); return t ? `${t}${josa(t)} 같은 ${cheap.rent.p50}만 원이에요` : null; })(), track: rentTrack(cheap), id: cheap.id });
  const newest = solid
    .filter((d) => d.min <= 40 && d.rent.built && !used().has(d.id))
    .sort((a, b) => b.rent.built - a.rent.built || a.rent.p50 - b.rent.p50)[0];
  if (newest) out.push({ key: 'newest', title: '40분 안에서 건물 연식이 가장 최근인 동네', rule: `앞의 두 동네를 빼고, 통학 40분 안 동네 중 원룸 건물 연식 중간값이 가장 최근(${newest.rent.built}년)이에요`, note: `건물 연식 중간값 ${newest.rent.built}년`, track: { pos: posIn(newest.rent.built, in40.map((x) => x.rent.built)), label: `40분 안 동네 ${in40.length}곳 중 건물 연식 (거래 30건 이상)`, left: '오래됨', right: '최근' }, id: newest.id });
  return out;
}

export function getSchoolPage(slug) {
  const { rent, commute, schools } = load();
  const school = schools.find((s) => schoolSlug(s) === slug);
  if (!school) return null;
  const c = commute.schools.find((s) => s.name === school.name);
  const rentBy = Object.fromEntries(rent.dongs.map((d) => [`${d.lawd}|${d.dong}`, d]));
  const centers = Object.fromEntries(load().dongs.map((d) => [`${d.lawd}|${d.dong}`, d]));

  const dongs = (c?.dongs ?? [])
    .filter((d) => d.min != null && d.min <= MAX_MINUTES)
    .map((d) => {
      const key = `${d.lawd}|${d.dong}`;
      const r = rentBy[key];
      const ctr = centers[key];
      return {
        id: dongSlug(d.lawd, d.dong),
        gu: d.gu,
        dong: d.dong,
        lat: ctr?.lat ?? r?.lat ?? null,
        lng: ctr?.lng ?? r?.lng ?? null,
        min: d.min,
        km: d.straightKm,
        legs: legsOf(d.legs),
        rent: rentSummary(r),
      };
    })
    .sort((a, b) => a.min - b.min);

  return {
    school: { slug, name: school.name, kind: school.kind, lat: school.lat, lng: school.lng },
    accessStops: c?.accessStops ?? [],
    dongs,
    picks: picks(dongs),
  };
}

export function getDongs() {
  return load().dongs.map((d) => ({ slug: dongSlug(d.lawd, d.dong), gu: d.gu, dong: d.dong }));
}

// 생활 편의 "많은 편·보통·적은 편": 부산 동네들 가운데 위치(동점은 반씩 나눠 셈). 위쪽 25%면 많은 편, 아래쪽 25%면 적은 편
export function amenityPos(n, all) {
  const less = all.filter((v) => v < n).length;
  const same = all.filter((v) => v === n).length;
  return (less + same / 2) / all.length; // 0(가장 적은 쪽) ~ 1(가장 많은 쪽)
}
export function amenityLevel(n, all) {
  const pos = amenityPos(n, all);
  return pos >= 0.75 ? 'many' : pos <= 0.25 ? 'few' : 'mid';
}
const medianOf = (arr) => {
  const v = [...arr].sort((a, b) => a - b);
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};

function amenitiesOf(d, dongs, amenityLabels, nearRadiusM) {
  if (!amenityLabels) return null;
  if (nearRadiusM && d.near) {
    return {
      radius: nearRadiusM,
      total: dongs.length,
      items: Object.entries(amenityLabels).map(([k, label]) => {
        const n = d.near[k] ?? 0;
        const all = dongs.map((x) => x.near?.[k] ?? 0);
        return { key: k, label, n, level: amenityLevel(n, all), pos: amenityPos(n, all), median: medianOf(all) };
      }),
    };
  }
  // 반경 개수가 없는 옛 데이터: 동네 전체 개수만
  return d.amenities ? { radius: null, items: Object.entries(amenityLabels).map(([k, label]) => ({ key: k, label, n: d.amenities[k] ?? 0, level: null })) } : null;
}

export function getDongPage(slug) {
  const { rent, commute, schools, dongs, amenityLabels, nearRadiusM } = load();
  const d = dongs.find((x) => dongSlug(x.lawd, x.dong) === slug);
  if (!d) return null;
  const r = rent.dongs.find((x) => x.lawd === d.lawd && x.dong === d.dong);
  const o = r?.oneRoom;

  const toSchools = schools
    .map((s) => {
      const c = commute.schools.find((x) => x.name === s.name)?.dongs.find((x) => x.lawd === d.lawd && x.dong === d.dong);
      return c && c.min != null ? { slug: schoolSlug(s), name: s.name, kind: s.kind, lat: s.lat, lng: s.lng, min: c.min, km: c.straightKm, legs: legsOf(c.legs) } : null;
    })
    .filter(Boolean)
    .sort((a, b) => a.min - b.min);

  // 걸어서 가는 지하철역: 학교들까지 계산한 경로에서 이 동네가 처음 걸어가 타는 역 가운데 가장 가까운 곳 (직방 역 주변 링크용)
  let station = null;
  for (const s of commute.schools) {
    const legs = s.dongs.find((x) => x.lawd === d.lawd && x.dong === d.dong)?.legs ?? [];
    if (legs[0]?.mode === 'walk' && legs[1]?.mode === 'subway' && (!station || legs[0].min < station.walk)) {
      station = { name: legs[1].from, walk: legs[0].min };
    }
  }

  return {
    dong: { slug, gu: d.gu, dong: d.dong, lat: d.lat, lng: d.lng, parts: d.parts ?? [], stores: d.stores, station },
    rent: rentSummary(r),
    hist: o?.hist ?? null,
    histEdges: rent.rules?.histEdges ?? null,
    house: r?.byType?.house ? { count: r.byType.house.count, p50: r.byType.house.p50, deposit: r.byType.house.depositP50 } : null,
    amenities: amenitiesOf(d, dongs, amenityLabels, nearRadiusM),
    toSchools,
    period: rent.period,
  };
}
