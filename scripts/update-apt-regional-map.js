#!/usr/bin/env node
/**
 * 수도권(서울·경기) 밖 지역 지도 데이터 빌드
 *
 * - 입지 등급 없이 실거래가(평형별)와 좌표만 담는다.
 * - 시·도별 파일(data/apt-map-regional/<key>.json)과 목록(index.json)을 만든다.
 *   지도는 화면에 보이는 시·도 파일만 내려받는다.
 *
 * 입력
 *   data/apt-code-map.json                단지 목록(전국)
 *   data/apt-households-regional.json     지방 단지 좌표·세대수 (update-apt-households.js, SCOPE=noncapital)
 *   data/apt-area-prices/<kaptCode>.json  평형별 실거래가
 */
const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(process.cwd(), 'data');
const AREA_DIR = path.join(DATA_DIR, 'apt-area-prices');
const HOUSEHOLDS_PATH = path.resolve(DATA_DIR, process.env.APT_REGIONAL_HOUSEHOLDS || 'apt-households-regional.json');
const OUTPUT_DIR = path.join(DATA_DIR, 'apt-map-regional');

const SIDO = {
  인천광역시: { key: 'incheon', label: '인천', capitalArea: true },
  부산광역시: { key: 'busan', label: '부산' },
  대구광역시: { key: 'daegu', label: '대구' },
  광주광역시: { key: 'gwangju', label: '광주' },
  대전광역시: { key: 'daejeon', label: '대전' },
  울산광역시: { key: 'ulsan', label: '울산' },
  세종특별자치시: { key: 'sejong', label: '세종' },
  강원특별자치도: { key: 'gangwon', label: '강원' },
  충청북도: { key: 'chungbuk', label: '충북' },
  충청남도: { key: 'chungnam', label: '충남' },
  전북특별자치도: { key: 'jeonbuk', label: '전북' },
  전라남도: { key: 'jeonnam', label: '전남' },
  경상북도: { key: 'gyeongbuk', label: '경북' },
  경상남도: { key: 'gyeongnam', label: '경남' },
  제주특별자치도: { key: 'jeju', label: '제주' },
};

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (error) { return fallback; }
}

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function compactAreas(byArea) {
  return Object.entries(byArea || {})
    .map(([area, v]) => {
      const avgPrice = num(v?.avgPrice);
      if (!avgPrice || avgPrice <= 0) return null;
      return {
        area,
        avgPrice,
        latestPrice: num(v.latestPrice),
        latestDate: v.latestDate || null,
      };
    })
    .filter(Boolean)
    .sort((a, b) => parseFloat(a.area) - parseFloat(b.area));
}

function main() {
  const codeMap = readJson(path.join(DATA_DIR, 'apt-code-map.json'), { items: [] }).items || [];
  const households = readJson(HOUSEHOLDS_PATH, { entries: [] }).entries || [];
  const houseByCode = new Map(households.filter(e => e?.kaptCode).map(e => [String(e.kaptCode), e]));

  const bySido = new Map();
  let noLocation = 0;
  let noPrice = 0;

  codeMap.forEach(c => {
    const sido = SIDO[c.as1];
    if (!sido) return;
    const house = houseByCode.get(String(c.kaptCode));
    const lat = num(house?.lat);
    const lng = num(house?.lng);
    if (lat === null || lng === null) { noLocation += 1; return; }
    const areaFile = path.join(AREA_DIR, `${c.kaptCode}.json`);
    if (!fs.existsSync(areaFile)) { noPrice += 1; return; }
    const areas = compactAreas(readJson(areaFile, {}).byArea);
    if (!areas.length) { noPrice += 1; return; }
    const latestDealDate = areas.map(a => a.latestDate).filter(Boolean).sort().pop() || null;
    const latest = areas.find(a => a.latestDate === latestDealDate) || areas[0];
    const umdRaw = String(c.umdName || house?.umdName || '');
    const item = {
      kaptCode: c.kaptCode,
      aptName: house?.aptName || c.kaptName,
      sigunguName: c.as2 || house?.sigunguName || '',
      umdName: umdRaw,
      // 수도권 밖 읍·면(도시지역 외)은 디딤돌 면적 기준이 100㎡ (근사: 읍·면 이름으로 판단)
      ruralTown: !sido.capitalArea && /[읍면]$/.test(String(c.as3 || umdRaw).trim()),
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      householdCount: num(house?.householdCount),
      areas,
      latestDealDate,
      latestTradePrice: latest?.latestPrice || latest?.avgPrice || null,
    };
    if (!bySido.has(sido.key)) bySido.set(sido.key, { ...sido, items: [] });
    bySido.get(sido.key).items.push(item);
  });

  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  const generatedAt = new Date().toISOString();
  const regions = [];
  bySido.forEach(region => {
    const lats = region.items.map(i => i.lat);
    const lngs = region.items.map(i => i.lng);
    const bbox = [Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)];
    const file = `${region.key}.json`;
    fs.writeFileSync(path.join(OUTPUT_DIR, file), `${JSON.stringify({
      meta: { key: region.key, label: region.label, capitalArea: Boolean(region.capitalArea), generatedAt, count: region.items.length },
      items: region.items,
    })}\n`);
    regions.push({ key: region.key, label: region.label, capitalArea: Boolean(region.capitalArea), count: region.items.length, bbox, file });
  });
  regions.sort((a, b) => b.count - a.count);
  fs.writeFileSync(path.join(OUTPUT_DIR, 'index.json'), `${JSON.stringify({ meta: { generatedAt, gradeProvided: false }, regions }, null, 1)}\n`);
  const total = regions.reduce((sum, r) => sum + r.count, 0);
  console.log(`▶ 지방 지도 데이터: ${total}개 단지 / ${regions.length}개 시·도 (좌표 없음 ${noLocation}, 실거래 없음 ${noPrice})`);
}

main();
