#!/usr/bin/env node
/**
 * 지도·단지 검색용 경량 인덱스 빌드 (data/apt-search-index.json)
 *
 * 브라우저가 원본 9개 파일(압축 약 3.7MB, 원본 35MB)을 받아 합치던 일을 미리 해 둔다.
 * 합치는 로직은 dashboard-apt-search.js의 buildDashboardSearchIndex를 그대로 실행해서
 * 브라우저와 결과가 같도록 한다.
 *
 * 빠지는 것
 *  - canonicalGradeData(등급 근거): 상세 화면을 열 때 apt-grade-index.json에서 따로 받는다
 *  - searchTextNormalized, displayLocation: 브라우저에서 바로 다시 만든다
 *  - capitalMedianPricePerPyeong: 모든 단지에 같은 값이라 meta에 한 번만 저장
 *  - 빈 값(null, '')
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = process.cwd();
const DATA = path.join(ROOT, 'data');
const OUTPUT = path.join(DATA, 'apt-search-index.json');

const readJson = (file, fallback) => {
  try { return JSON.parse(fs.readFileSync(path.join(DATA, file), 'utf8')); } catch (error) {
    if (fallback !== undefined) return fallback;
    throw error;
  }
};

function loadBrowserBuilder() {
  const context = {
    console, Map, Set, Math, Number, String, Array, Object, JSON, Date, Promise, parseFloat, parseInt, isFinite,
    document: { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {} },
    window: {},
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    // dashboard.js에 있는 함수 (같은 정의)
    normalizePlaceToken: value => String(value || '').toLowerCase().replace(/\s+/g, '').replace(/[()[\]{}.,\-_/]/g, ''),
    getCache: () => null,
    setCache: () => {},
  };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'dashboard-apt-search.js'), 'utf8'), context, { filename: 'dashboard-apt-search.js' });
  if (typeof context.buildDashboardSearchIndex !== 'function') throw new Error('buildDashboardSearchIndex를 찾지 못했어요.');
  return context.buildDashboardSearchIndex;
}

const DROP = new Set(['canonicalGradeData', 'searchTextNormalized', 'displayLocation', 'capitalMedianPricePerPyeong']);
const round = (value, digits) => {
  if (typeof value !== 'number' || Number.isInteger(value)) return value;
  const f = 10 ** digits;
  return Math.round(value * f) / f;
};

function compactValue(key, value) {
  if (key === 'lat' || key === 'lng') return round(value, 6);
  if (key === 'areas' && Array.isArray(value)) {
    return value.map(area => Object.fromEntries(Object.entries(area)
      .filter(([, v]) => v !== null && v !== '' && v !== undefined)
      .map(([k, v]) => [k, round(v, 4)])));
  }
  return round(value, 4);
}

function main() {
  const build = loadBrowserBuilder();
  const entries = build({
    codeMap: readJson('apt-code-map.json'),
    households: readJson('apt-households.json'),
    trades: readJson('apt-trades-summary.json'),
    schools: readJson('apt-school-meta.json', { entries: [] }),
    stationMetas: readJson('apt-station-meta.json', { entries: [] }),
    officialPrices: readJson('apt-official-price-meta.json', { entries: [] }),
    convenienceMetas: readJson('apt-convenience-meta.json', {}),
    recommendations: readJson('apt-recommend-index.json', { items: [] }),
    gradeIndex: readJson('apt-grade-index.json', { items: [] }),
  });
  if (!entries.length) throw new Error('인덱스가 비어 있어요.');

  // 브라우저에서 빈 값을 원래 모양(문자열은 '', 그 외 null)으로 되돌릴 수 있게 키 목록을 남긴다
  const stringKeys = new Set();
  const otherKeys = new Set();
  entries.forEach(entry => Object.entries(entry).forEach(([key, value]) => {
    if (DROP.has(key)) return;
    if (typeof value === 'string') stringKeys.add(key);
    else otherKeys.add(key);
  }));
  otherKeys.forEach(key => stringKeys.has(key) && otherKeys.delete(key));

  const compact = entries.map(entry => {
    const out = {};
    Object.entries(entry).forEach(([key, value]) => {
      if (DROP.has(key) || value === null || value === undefined || value === '') return;
      if (key === 'id' && value === entry.kaptCode) return;
      if (key === 'gradeWithheld' && value === false) return;
      out[key] = compactValue(key, value);
    });
    return out;
  });

  const payload = {
    meta: {
      generatedAt: new Date().toISOString(),
      count: compact.length,
      capitalMedianPricePerPyeong: entries[0]?.capitalMedianPricePerPyeong ?? null,
      stringKeys: [...stringKeys].sort(),
      otherKeys: [...otherKeys].sort(),
    },
    entries: compact,
  };
  const text = `${JSON.stringify(payload)}\n`;
  fs.writeFileSync(OUTPUT, text);
  const gz = require('zlib').gzipSync(text).length;
  console.log(`▶ 단지 인덱스: ${compact.length}개, ${(text.length / 1024 / 1024).toFixed(1)}MB (압축 ${(gz / 1024 / 1024).toFixed(2)}MB)`);
}

main();
