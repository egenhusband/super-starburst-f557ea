// ── 대시보드 ──────────────────────────────────────────

// CLS_ID 매핑 (시/도)
const REGION_MAP = [
  { id: 500001, name: '전국' },
  { id: 500004, name: '서울' },
  { id: 500012, name: '경기' },
  { id: 500007, name: '인천' },
  { id: 500005, name: '부산' },
  { id: 500006, name: '대구' },
  { id: 500008, name: '광주' },
  { id: 500009, name: '대전' },
  { id: 500010, name: '울산' },
  { id: 500011, name: '세종' },
  { id: 500013, name: '강원' },
  { id: 500014, name: '충북' },
  { id: 500015, name: '충남' },
  { id: 500016, name: '전북' },
  { id: 500017, name: '전남' },
  { id: 500018, name: '경북' },
  { id: 500019, name: '경남' },
  { id: 500020, name: '제주' },
];

const TRADE_REGION_ID_MAP = {
  500001: 500001,
  500004: 500002,
  500005: 500003,
  500006: 500004,
  500007: 500005,
  500008: 500006,
  500009: 500007,
  500010: 500008,
  500011: 500009,
  500012: 500010,
  500013: 500011,
  500014: 500012,
  500015: 500013,
  500016: 500014,
  500017: 500015,
  500018: 500016,
  500019: 500017,
  500020: 500019,
};

const JEONSE_SUPPLY_REGION_ID_MAP = {
  500001: 500001,
  500004: 500008,
  500012: 500009,
  500007: 500010,
  500005: 500011,
  500006: 500012,
  500008: 500013,
  500009: 500014,
  500010: 500015,
  500011: 500016,
  500013: 500017,
  500014: 500018,
  500015: 500019,
  500016: 500020,
  500017: 500021,
  500018: 500022,
  500019: 500023,
  500020: 500024,
};

// REB 월간주택가격동향(A_2024_00016) 지역 코드 매핑
const INDEX_REGION_ID_MAP = {
  500001: 500001,
  500004: 500008,
  500012: 500009,
  500007: 500010,
  500005: 500011,
  500006: 500012,
  500008: 500013,
  500009: 500014,
  500010: 500015,
  500011: 500016,
  500013: 500017,
  500014: 500018,
  500015: 500019,
  500016: 500020,
  500017: 500021,
  500018: 500022,
  500019: 500023,
  500020: 500024,
};

const MARKET_DATA_URL = '/data/market-dashboard.json';
const APT_TRADES_DATA_URL = '/data/apt-trades-summary.json';
const APT_TRADES_DATA_VERSION = '20260829map1';
const TOP_COMPLEX_HOUSEHOLDS_URL = '/data/apt-households.json?v=20260829loc1';
const TOP_COMPLEX_SCHOOL_META_URL = '/data/apt-school-meta.json?v=20260507a';
const MARKET_CACHE_ENDPOINT = '/.netlify/functions/market-cache';
const KAKAO_MAP_APP_KEY = 'be24f622f5c280adcbc8d7c2164b47dd';
const GEO_CACHE_TTL = 30 * 24 * 60 * 60 * 1000;

let chart = null;
let selectedClsId     = 500001; // 기본값: 전국
let selectedName      = '전국';
let chartMode         = 'buy';  // 'buy' | 'jeonse'
let chartPeriod       = 12;     // 개월 (1년 고정)
let allPriceData      = null;   // 캐시된 전체 데이터
let allJeonseData     = null;
let allJeonseSupplyData = null;
let allIndexData      = null;
let allTradeData      = null;
let aptTradeSummary   = null;
let marketBundlePromise = null;
let aptTradesPromise = null;
let selectedDealCityByRegion = {};
let kakaoMapsSdkPromise = null;
let dashboardApartmentMapPromise = null;
const DASHBOARD_MAP_GRADE_ORDER = ['S+', 'S', 'S-', 'A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-'];
const DASHBOARD_FUTURE_RAIL_URL = '/data/capital-future-rail.json?v=20260905route-anchors2';
const DASHBOARD_RAIL_MAX_LEVEL = 6;
const DASHBOARD_PRICE_FLOW_URL = '/data/capital-price-flow.json?v=20260912b';
const DASHBOARD_PRICE_FLOW_MIN_LEVEL = 7;
const DASHBOARD_PRICE_FLOW_MAX_LEVEL = 12;
const DASHBOARD_PRICE_FLOW_COLORS = ['#ef4444', '#f97316', '#1686c9', '#0d9488'];
let dashboardApartmentMapState = {
  map: null,
  clusterer: null,
  markers: [],
  overlays: [],
  infoWindow: null,
  items: [],
  scopeItems: null,
  scopeLevel: null,
  filters: { grades: new Set(DASHBOARD_MAP_GRADE_ORDER), minScore: null, maxAveragePrice: null, ...(typeof getMapInsightsDefaultFilters === 'function' ? getMapInsightsDefaultFilters() : {}) },
  filterDraft: null,
  railPolylines: [],
  railStationDots: [],
  railData: null,
  railRenderSeq: 0,
  railEnabled: true,
  railRenderedMode: null,
  priceFlowPolylines: [],
  priceFlowOverlays: [],
  priceFlowEnabled: false,
  priceFlowRenderSeq: 0,
  priceFlowRenderedMode: null,
};
let dashboardRailDataPromise = null;
let dashboardPriceFlowDataPromise = null;
let dashboardMapRegionFilter = 'capital';
let topComplexInsightSeq = 0;
const DASHBOARD_MAP_PRICE_OPTIONS_EOK = [
  ...Array.from({ length: 19 }, (_, index) => 1 + (index * 0.5)),
  ...Array.from({ length: 10 }, (_, index) => 12 + (index * 2)),
  35, 40, 45, 50,
  ...Array.from({ length: 10 }, (_, index) => 60 + (index * 10)),
];
const DASHBOARD_MAP_PRICE_MAX_EOK = DASHBOARD_MAP_PRICE_OPTIONS_EOK[DASHBOARD_MAP_PRICE_OPTIONS_EOK.length - 1];
// 정책대출 주택가격 기준을 가격 필터의 바로가기로 쓴다 (디딤돌 5억 · 보금자리 6억 · 신생아 특례 9억)
const DASHBOARD_MAP_PRICE_PRESETS = [
  { eok: 0, label: '전체' },
  { eok: 5, label: '디딤돌 5억↓' },
  { eok: 6, label: '보금자리 6억↓' },
  { eok: 9, label: '신생아 9억↓' },
];
const DASHBOARD_MAP_GRADE_GROUPS = ['S', 'A', 'B', 'C'].map(key => ({
  key, label: `${key}등급`, grades: [`${key}+`, key, `${key}-`],
}));
let regionSwapSeq = 0;
let pendingRegionStageEnter = false;
const topComplexInsightCache = new Map();
let topComplexMetaPromise = null;
let dealCitySwapSeq = 0;

// ── 캐시 ─────────────────────────────────────────────
const CACHE_TTL = 7 * 24 * 60 * 60 * 1000;
const APT_TRADE_CACHE_TTL = 24 * 60 * 60 * 1000;
const APT_TRADE_CACHE_KEY = 'apt_trades_summary_v5';

function getCache(key, ttl = CACHE_TTL) {
  try {
    const raw = localStorage.getItem('db_' + key);
    if (!raw) return null;
    const { ts, data } = JSON.parse(raw);
    if (Date.now() - ts > ttl) { localStorage.removeItem('db_' + key); return null; }
    return data;
  } catch { return null; }
}

// localStorage는 도메인당 약 5MB라 대용량 데이터는 저장하지 않는다.
// (대용량 JSON은 브라우저 HTTP 캐시 + ETag 재검증으로 재사용됨)
const LOCAL_CACHE_MAX_CHARS = 1_000_000;

function setCache(key, data) {
  try {
    const raw = JSON.stringify({ ts: Date.now(), data });
    if (raw.length > LOCAL_CACHE_MAX_CHARS) {
      localStorage.removeItem('db_' + key);
      return;
    }
    localStorage.setItem('db_' + key, raw);
  } catch {}
}

function getMarketBundleCache() {
  return getCache('market_bundle_static_v1');
}

function setMarketBundleCache(data) {
  setCache('market_bundle_static_v1', data);
}

function getAptTradesCache() {
  return getCache(APT_TRADE_CACHE_KEY, APT_TRADE_CACHE_TTL);
}

function setAptTradesCache(data) {
  setCache(APT_TRADE_CACHE_KEY, data);
}

function getGeoCache(key) {
  return getCache(`geo_${key}`, GEO_CACHE_TTL);
}

function setGeoCache(key, data) {
  setCache(`geo_${key}`, data);
}

function normalizePlaceToken(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[()[\]{}.,\-_/]/g, '');
}

function formatDistance(distance) {
  const meters = Number(distance);
  if (!Number.isFinite(meters)) return '거리 확인 중';
  if (meters >= 1000) return `${(meters / 1000).toFixed(1)}km`;
  return `${Math.round(meters)}m`;
}

function getTopComplexCacheKey(complex) {
  if (!complex) return '';
  return [complex.sigunguCode, complex.umdName, complex.aptName, complex.latestDealDate].filter(Boolean).join('|');
}

function getComplexTradeFocus(complex, aptTrade) {
  if (!complex || !aptTrade?.tradeCount) return null;
  return Number(((complex.tradeCount / aptTrade.tradeCount) * 100).toFixed(1));
}

function getComplexPriceGap(complex, aptTrade) {
  if (!complex || !Number.isFinite(complex.medianPrice) || !Number.isFinite(aptTrade?.medianPrice) || aptTrade.medianPrice === 0) {
    return null;
  }
  return Number((((complex.medianPrice - aptTrade.medianPrice) / aptTrade.medianPrice) * 100).toFixed(1));
}

function getTopComplexMetaKey(sigunguName, umdName, aptName) {
  return [
    normalizePlaceToken(sigunguName),
    normalizePlaceToken(umdName),
    normalizePlaceToken(aptName),
  ].join('|');
}

function getTopComplexFallbackKey(sigunguName, aptName) {
  return [
    normalizePlaceToken(sigunguName),
    normalizePlaceToken(aptName),
  ].join('|');
}

async function loadTopComplexMetaIndex() {
  if (topComplexMetaPromise) return topComplexMetaPromise;

  topComplexMetaPromise = Promise.all([
    fetch(TOP_COMPLEX_HOUSEHOLDS_URL, { cache: 'no-cache' }),
    fetch(TOP_COMPLEX_SCHOOL_META_URL, { cache: 'no-cache' }),
  ]).then(async ([householdsRes, schoolsRes]) => {
    if (!householdsRes.ok || !schoolsRes.ok) throw new Error('TOP1 단지 메타 데이터를 불러오지 못했어요.');
    const [households, schools] = await Promise.all([householdsRes.json(), schoolsRes.json()]);
    const schoolByKaptCode = new Map();
    (schools?.entries || []).forEach(entry => {
      if (entry?.kaptCode) schoolByKaptCode.set(entry.kaptCode, entry);
    });

    const byKey = new Map();
    const byFallbackKey = new Map();
    (households?.entries || []).forEach(household => {
      const school = household.kaptCode ? schoolByKaptCode.get(household.kaptCode) : null;
      const meta = {
        ...household,
        schoolName: school?.schoolName || '',
        schoolDistance: Number(school?.schoolDistance || 0) || null,
      };
      const key = getTopComplexMetaKey(household.sigunguName, household.umdName, household.aptName);
      if (key && !byKey.has(key)) byKey.set(key, meta);
      const fallbackKey = getTopComplexFallbackKey(household.sigunguName, household.aptName);
      if (fallbackKey && !byFallbackKey.has(fallbackKey)) byFallbackKey.set(fallbackKey, meta);
    });

    return { byKey, byFallbackKey };
  }).catch(error => {
    topComplexMetaPromise = null;
    throw error;
  });

  return topComplexMetaPromise;
}

function findTopComplexMeta(metaIndex, complex) {
  if (!metaIndex || !complex) return null;
  const exactKey = getTopComplexMetaKey(complex.sigunguName, complex.umdName, complex.aptName);
  const exact = metaIndex.byKey.get(exactKey);
  if (exact) return exact;

  const fallbackKey = getTopComplexFallbackKey(complex.sigunguName, complex.aptName);
  return metaIndex.byFallbackKey.get(fallbackKey) || null;
}

function loadKakaoMapsSdk() {
  if (window.kakao?.maps?.services) return Promise.resolve(window.kakao);
  if (kakaoMapsSdkPromise) return kakaoMapsSdkPromise;

  kakaoMapsSdkPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-kakao-maps-sdk="1"]');
    const finishLoad = () => {
      if (!window.kakao?.maps?.load) {
        reject(new Error('Kakao Maps SDK unavailable'));
        return;
      }
      window.kakao.maps.load(() => {
        if (window.kakao?.maps?.services) resolve(window.kakao);
        else reject(new Error('Kakao Maps services unavailable'));
      });
    };

    if (existing) {
      if (window.kakao?.maps?.services) {
        resolve(window.kakao);
      } else {
        existing.addEventListener('load', finishLoad, { once: true });
        existing.addEventListener('error', () => reject(new Error('Kakao Maps SDK load failed')), { once: true });
      }
      return;
    }

    const script = document.createElement('script');
    script.src = `https://dapi.kakao.com/v2/maps/sdk.js?autoload=false&appkey=${KAKAO_MAP_APP_KEY}&libraries=services,clusterer`;
    script.async = true;
    script.dataset.kakaoMapsSdk = '1';
    script.onload = finishLoad;
    script.onerror = () => reject(new Error('Kakao Maps SDK load failed'));
    document.head.appendChild(script);
  }).catch(error => {
    kakaoMapsSdkPromise = null;
    throw error;
  });

  return kakaoMapsSdkPromise;
}

function loadDashboardApartmentMapData() {
  if (dashboardApartmentMapPromise) return dashboardApartmentMapPromise;
  dashboardApartmentMapPromise = (typeof loadDashboardAptSearchIndex === 'function'
    ? loadDashboardAptSearchIndex()
    : Promise.reject(new Error('기존 단지 검색 인덱스를 사용할 수 없어요.'))
  ).then(searchEntries => (searchEntries || []).map(entry => ({
    ...entry,
    kaptCode: entry.kaptCode || entry.id,
    areas: Array.isArray(entry.areas) && entry.areas.length
      ? entry.areas
      : entry.latestTradePrice ? [{
        area: entry.avgTradeArea ? `${Math.round(entry.avgTradeArea)}㎡` : '',
        latestPrice: entry.latestTradePrice,
        latestDate: entry.latestDealDate || '',
      }] : [],
    location: Number.isFinite(Number(entry.lat)) && Number.isFinite(Number(entry.lng))
      ? { lat: Number(entry.lat), lng: Number(entry.lng) }
      : null,
  })).filter(item => item.location)).catch(error => {
    dashboardApartmentMapPromise = null;
    throw error;
  });
  return dashboardApartmentMapPromise;
}

function getDashboardMapRegionKey() {
  return dashboardMapRegionFilter;
}

function clearDashboardMapOverlays() {
  dashboardApartmentMapState.overlays.forEach(overlay => overlay.setMap(null));
  dashboardApartmentMapState.overlays = [];
}

function clearDashboardRailLayer() {
  dashboardApartmentMapState.railPolylines.forEach(line => line.setMap(null));
  dashboardApartmentMapState.railStationDots.forEach(dot => dot.setMap(null));
  dashboardApartmentMapState.railPolylines = [];
  dashboardApartmentMapState.railStationDots = [];
  dashboardApartmentMapState.railRenderedMode = null;
  document.getElementById('dbMapRailLegend')?.classList.remove('is-visible');
}

function toggleDashboardRailLayer() {
  dashboardApartmentMapState.railEnabled = !dashboardApartmentMapState.railEnabled;
  const toggle = document.getElementById('dbMapRailToggle');
  toggle?.classList.toggle('is-off', !dashboardApartmentMapState.railEnabled);
  toggle?.setAttribute('aria-pressed', String(dashboardApartmentMapState.railEnabled));
  const state = toggle?.querySelector('span');
  if (state) state.textContent = dashboardApartmentMapState.railEnabled ? 'ON' : 'OFF';
  if (dashboardApartmentMapState.railEnabled) renderDashboardRailLayer();
  else clearDashboardRailLayer();
}

function loadDashboardRailData() {
  if (dashboardRailDataPromise) return dashboardRailDataPromise;
  dashboardRailDataPromise = fetch(DASHBOARD_FUTURE_RAIL_URL).then(response => {
    if (!response.ok) throw new Error('예정 철도 데이터를 불러오지 못했어요.');
    return response.json();
  }).catch(error => {
    dashboardRailDataPromise = null;
    throw error;
  });
  return dashboardRailDataPromise;
}

function drawDashboardFutureRail(kakao, map, payload) {
  (payload?.routes || []).forEach(route => {
    const path = (route.path || []).map(([lat, lng]) => new kakao.maps.LatLng(Number(lat), Number(lng)));
    if (path.length < 2) return;
    const line = new kakao.maps.Polyline({
      path,
      strokeWeight: route.stage === 'construction' ? 4 : 3,
      strokeColor: route.color || '#64748b',
      strokeOpacity: route.stage === 'construction' ? 0.68 : 0.46,
      strokeStyle: route.stage === 'construction' ? 'shortdash' : 'dash',
    });
    line.setMap(map);
    dashboardApartmentMapState.railPolylines.push(line);
    (route.stations || []).forEach(station => {
      if (station.locationStatus !== 'confirmed') return;
      const position = new kakao.maps.LatLng(Number(station.lat), Number(station.lng));
      const dot = new kakao.maps.Circle({
        center: position,
        radius: station.isNew === false ? 24 : 38,
        strokeWeight: station.isNew === false ? 1 : 2,
        strokeColor: '#ffffff',
        strokeOpacity: station.isNew === false ? 0.38 : 0.78,
        fillColor: route.color || '#64748b',
        fillOpacity: station.isNew === false ? 0.34 : 0.72,
      });
      dot.setMap(map);
      dashboardApartmentMapState.railStationDots.push(dot);
      if (station.isNew !== false && map.getLevel() <= 5) {
        const label = new kakao.maps.CustomOverlay({
          position,
          content: `<span class="db-future-rail-station">${escapeHtml(station.name)}</span>`,
          xAnchor: 0.5,
          yAnchor: 1.7,
          zIndex: 0,
        });
        label.setMap(map);
        dashboardApartmentMapState.railStationDots.push(label);
      }
    });
    if (map.getLevel() <= 5) {
      const labelPositions = [];
      for (let index = 0; index < path.length - 1; index += 1) {
        const from = path[index];
        const to = path[index + 1];
        const distance = Math.max(Math.abs(to.getLat() - from.getLat()), Math.abs(to.getLng() - from.getLng()));
        const steps = Math.max(1, Math.ceil(distance / 0.009));
        for (let step = 1; step <= steps; step += 1) {
          const ratio = step / steps;
          labelPositions.push(new kakao.maps.LatLng(
            from.getLat() + ((to.getLat() - from.getLat()) * ratio),
            from.getLng() + ((to.getLng() - from.getLng()) * ratio),
          ));
        }
      }
      labelPositions.forEach(position => {
        const label = new kakao.maps.CustomOverlay({
          position,
          content: `<span class="db-future-rail-route" style="--rail-color:${escapeHtml(route.color || '#3976ef')}"><strong>${escapeHtml(route.name)}</strong><em>${escapeHtml(route.target || route.status || '추진 중')}</em></span>`,
          xAnchor: 0.5,
          yAnchor: 2.05,
          zIndex: 0,
        });
        label.setMap(map);
        dashboardApartmentMapState.railStationDots.push(label);
      });
    }
  });
}

async function renderDashboardRailLayer() {
  const map = dashboardApartmentMapState.map;
  const kakao = window.kakao;
  const renderSeq = ++dashboardApartmentMapState.railRenderSeq;
  if (!dashboardApartmentMapState.railEnabled || !map || !kakao?.maps || map.getLevel() > DASHBOARD_RAIL_MAX_LEVEL) {
    clearDashboardRailLayer();
    return;
  }
  const renderMode = map.getLevel() <= 5 ? 'detail' : 'line';
  if (dashboardApartmentMapState.railPolylines.length && dashboardApartmentMapState.railRenderedMode === renderMode) return;
  try {
    const railData = await loadDashboardRailData();
    if (renderSeq !== dashboardApartmentMapState.railRenderSeq || map.getLevel() > DASHBOARD_RAIL_MAX_LEVEL) return;
    clearDashboardRailLayer();
    drawDashboardFutureRail(kakao, map, railData);
    dashboardApartmentMapState.railRenderedMode = renderMode;
    if (dashboardApartmentMapState.railPolylines.length) {
      document.getElementById('dbMapRailLegend')?.classList.add('is-visible');
    }
  } catch (_) {
    if (renderSeq === dashboardApartmentMapState.railRenderSeq) clearDashboardRailLayer();
  }
}

function clearDashboardPriceFlowLayer() {
  dashboardApartmentMapState.priceFlowPolylines.forEach(line => line.setMap(null));
  dashboardApartmentMapState.priceFlowOverlays.forEach(overlay => overlay.setMap(null));
  dashboardApartmentMapState.priceFlowPolylines = [];
  dashboardApartmentMapState.priceFlowOverlays = [];
  dashboardApartmentMapState.priceFlowRenderedMode = null;
  document.querySelector('.db-apartment-map-wrap')?.classList.remove('is-price-flow-on');
  const legend = document.getElementById('dbMapPriceFlowLegend');
  legend?.classList.remove('is-visible');
  legend?.setAttribute('aria-hidden', 'true');
}

function toggleDashboardPriceFlowLayer() {
  dashboardApartmentMapState.priceFlowEnabled = !dashboardApartmentMapState.priceFlowEnabled;
  const toggle = document.getElementById('dbMapPriceFlowToggle');
  toggle?.classList.toggle('is-off', !dashboardApartmentMapState.priceFlowEnabled);
  toggle?.setAttribute('aria-pressed', String(dashboardApartmentMapState.priceFlowEnabled));
  const state = toggle?.querySelector('span');
  if (state) state.textContent = dashboardApartmentMapState.priceFlowEnabled ? 'ON' : 'OFF';
  if (dashboardApartmentMapState.priceFlowEnabled) renderDashboardPriceFlowLayer();
  else clearDashboardPriceFlowLayer();
}

function loadDashboardPriceFlowData() {
  if (dashboardPriceFlowDataPromise) return dashboardPriceFlowDataPromise;
  dashboardPriceFlowDataPromise = fetch(DASHBOARD_PRICE_FLOW_URL).then(response => {
    if (!response.ok) throw new Error('가격 확산 흐름 데이터를 불러오지 못했어요.');
    return response.json();
  }).catch(error => {
    dashboardPriceFlowDataPromise = null;
    throw error;
  });
  return dashboardPriceFlowDataPromise;
}

function getDashboardPriceFlowAngle(from, to) {
  const averageLat = ((Number(from.lat) + Number(to.lat)) / 2) * (Math.PI / 180);
  const dx = (Number(to.lng) - Number(from.lng)) * Math.cos(averageLat);
  const dy = Number(to.lat) - Number(from.lat);
  return Math.atan2(-dy, dx) * (180 / Math.PI);
}

function getDashboardPriceFlowStages(payload) {
  const stages = new Map();
  const nodes = payload?.nodes || [];
  const edges = (payload?.edges || []).filter(edge => !edge.overviewOnly);
  nodes.forEach(node => {
    if (node.kind === 'core') stages.set(node.id, 0);
  });
  for (let pass = 0; pass < nodes.length; pass += 1) {
    let changed = false;
    edges.forEach(edge => {
      const fromStage = stages.get(edge.from);
      if (!Number.isFinite(fromStage)) return;
      const nextStage = Math.min(3, fromStage + 1);
      const currentStage = stages.get(edge.to);
      if (!Number.isFinite(currentStage) || nextStage < currentStage) {
        stages.set(edge.to, nextStage);
        changed = true;
      }
    });
    if (!changed) break;
  }
  nodes.forEach(node => {
    if (!stages.has(node.id)) stages.set(node.id, 3);
  });
  return stages;
}

function drawDashboardPriceFlow(kakao, map, payload, mode) {
  const maxPriority = mode === 'overview' ? 1 : 3;
  const bounds = map.getBounds();
  const stages = getDashboardPriceFlowStages(payload);
  const nodes = new Map((payload?.nodes || [])
    .filter(node => Number(node.priority || 3) <= maxPriority)
    .map(node => [node.id, node]));

  (payload?.edges || []).forEach((edge, edgeIndex) => {
    if (mode !== 'overview' && edge.overviewOnly) return;
    const from = nodes.get(edge.from);
    const to = nodes.get(edge.to);
    if (!from || !to) return;
    const fromPosition = new kakao.maps.LatLng(Number(from.lat), Number(from.lng));
    const toPosition = new kakao.maps.LatLng(Number(to.lat), Number(to.lng));
    if (!bounds.contain(fromPosition) && !bounds.contain(toPosition)) return;
    const flowStage = stages.get(to.id) || 0;
    const flowColor = DASHBOARD_PRICE_FLOW_COLORS[flowStage];

    const line = new kakao.maps.Polyline({
      path: [fromPosition, toPosition],
      strokeWeight: flowStage <= 1 ? 2.2 : 1.5,
      strokeColor: flowColor,
      strokeOpacity: flowStage <= 1 ? 0.66 : 0.5,
      strokeStyle: 'solid',
    });
    line.setMap(map);
    dashboardApartmentMapState.priceFlowPolylines.push(line);

    const angle = getDashboardPriceFlowAngle(from, to);
    [0.34, 0.58, 0.82].forEach((ratio, arrowIndex) => {
      const position = new kakao.maps.LatLng(
        Number(from.lat) + ((Number(to.lat) - Number(from.lat)) * ratio),
        Number(from.lng) + ((Number(to.lng) - Number(from.lng)) * ratio),
      );
      const arrow = new kakao.maps.CustomOverlay({
        position,
        content: `<span class="db-price-flow-arrow" style="--flow-color:${flowColor};--flow-angle:${angle.toFixed(1)}deg;--flow-delay:-${((edgeIndex % 4) * 0.16 + arrowIndex * 0.28).toFixed(2)}s"><i>›</i></span>`,
        xAnchor: 0.5,
        yAnchor: 0.5,
        zIndex: 1,
      });
      arrow.setMap(map);
      dashboardApartmentMapState.priceFlowOverlays.push(arrow);
    });
  });

  nodes.forEach(node => {
    const position = new kakao.maps.LatLng(Number(node.lat), Number(node.lng));
    if (!bounds.contain(position)) return;
    const flowStage = stages.get(node.id) || 0;
    const labelParts = String(node.label || '').split('·').filter(Boolean);
    const overlay = new kakao.maps.CustomOverlay({
      position,
      content: `<span class="db-price-flow-node${flowStage === 0 ? ' is-core' : ''}${labelParts.length > 1 ? ' is-split' : ''}" style="--flow-color:${DASHBOARD_PRICE_FLOW_COLORS[flowStage]}"><strong>${labelParts.map(part => `<span>${escapeHtml(part)}</span>`).join('')}</strong></span>`,
      xAnchor: 0.5,
      yAnchor: 0.5,
      zIndex: 1,
    });
    overlay.setMap(map);
    dashboardApartmentMapState.priceFlowOverlays.push(overlay);
  });
}

async function renderDashboardPriceFlowLayer() {
  const map = dashboardApartmentMapState.map;
  const kakao = window.kakao;
  const level = Number(map?.getLevel());
  const renderSeq = ++dashboardApartmentMapState.priceFlowRenderSeq;
  if (!dashboardApartmentMapState.priceFlowEnabled || !map || !kakao?.maps
    || level < DASHBOARD_PRICE_FLOW_MIN_LEVEL || level > DASHBOARD_PRICE_FLOW_MAX_LEVEL) {
    clearDashboardPriceFlowLayer();
    return;
  }
  const mode = level >= 11 ? 'overview' : 'detail';
  try {
    const payload = await loadDashboardPriceFlowData();
    if (renderSeq !== dashboardApartmentMapState.priceFlowRenderSeq) return;
    clearDashboardPriceFlowLayer();
    if (!dashboardApartmentMapState.priceFlowEnabled || level !== Number(map.getLevel())) return;
    drawDashboardPriceFlow(kakao, map, payload, mode);
    dashboardApartmentMapState.priceFlowRenderedMode = mode;
    if (dashboardApartmentMapState.priceFlowOverlays.length) {
      document.querySelector('.db-apartment-map-wrap')?.classList.add('is-price-flow-on');
      const legend = document.getElementById('dbMapPriceFlowLegend');
      legend?.classList.add('is-visible');
      legend?.setAttribute('aria-hidden', 'false');
    }
  } catch (_) {
    clearDashboardPriceFlowLayer();
  }
}

function getDashboardMapScopedItems() {
  return dashboardApartmentMapState.scopeItems || dashboardApartmentMapState.items;
}

function getDashboardMapFilteredItems(items = []) {
  const filters = dashboardApartmentMapState.filters;
  const selectedGrades = filters.grades;
  const minScore = Number(filters.minScore);
  const maxAveragePrice = Number(filters.maxAveragePrice);
  return items.filter(item => {
    // 등급이 없는 단지(취합 중·지방)는 등급을 따로 고르지 않았을 때만 보여준다
    const gradeMatches = item.gradeWithheld || item.isRegional
      ? selectedGrades.size === DASHBOARD_MAP_GRADE_ORDER.length
      : selectedGrades.has(item.grade);
    const score = Number(item.displayScore);
    const scoreMatches = !Number.isFinite(minScore) || minScore <= 0 || (Number.isFinite(score) && score >= minScore);
    const cheapestPrice = getDashboardMapCheapestPrice(item);
    const priceMatches = !Number.isFinite(maxAveragePrice) || maxAveragePrice <= 0
      || (Number.isFinite(cheapestPrice) && cheapestPrice > 0 && cheapestPrice <= maxAveragePrice);
    const insightsMatch = typeof mapInsightsItemPasses === 'function' ? mapInsightsItemPasses(item, filters) : true;
    return gradeMatches && scoreMatches && priceMatches && insightsMatch;
  });
}

function getDashboardMapVisibleItems(items = dashboardApartmentMapState.items) {
  const regionKey = getDashboardMapRegionKey();
  return getDashboardMapFilteredItems(items).filter(item => (
    regionKey === 'capital'
      ? item.regionKey === 'seoul' || item.regionKey === 'gyeonggi' || item.isRegional
      : item.regionKey === regionKey
  ));
}

function cloneDashboardMapFilters(filters) {
  const cloned = {
    grades: new Set(filters.grades),
    minScore: Number(filters.minScore) || null,
    maxAveragePrice: Number(filters.maxAveragePrice) || null,
  };
  return typeof copyMapInsightsFilters === 'function' ? copyMapInsightsFilters(cloned, filters) : cloned;
}

function getDashboardMapFilterSummary(filters = dashboardApartmentMapState.filters) {
  const { grades, minScore, maxAveragePrice } = filters;
  const allGrades = grades.size === DASHBOARD_MAP_GRADE_ORDER.length;
  const groupNames = DASHBOARD_MAP_GRADE_GROUPS.filter(group => group.grades.every(grade => grades.has(grade))).map(group => group.key);
  const gradeText = allGrades ? '전체 등급' : groupNames.length ? `${groupNames.join('·')}등급` : `${grades.size}개 등급`;
  const parts = [gradeText];
  if (Number(minScore) > 0) parts.push(`${minScore}점+`);
  if (Number(maxAveragePrice) > 0) parts.push(`${formatDashboardMapPrice(maxAveragePrice)} 이하`);
  if (typeof mapInsightsSummaryParts === 'function') parts.push(...mapInsightsSummaryParts(filters));
  return parts.join(' · ');
}

function normalizeDashboardMapPriceEok(rawPrice) {
  const price = Math.max(1, Math.min(DASHBOARD_MAP_PRICE_MAX_EOK, Number(rawPrice) || 1));
  return DASHBOARD_MAP_PRICE_OPTIONS_EOK.reduce((closest, option) => (
    Math.abs(option - price) < Math.abs(closest - price) ? option : closest
  ));
}

function getDashboardMapPriceSliderIndex(priceEok) {
  return Math.max(0, DASHBOARD_MAP_PRICE_OPTIONS_EOK.indexOf(normalizeDashboardMapPriceEok(priceEok)));
}

function updateDashboardMapFilterUi() {
  const trigger = document.getElementById('dbMapFilterButton');
  const summary = document.getElementById('dbMapFilterSummary');
  const panel = document.getElementById('dbMapFilterPanel');
  const appliedFilters = dashboardApartmentMapState.filters;
  const editingFilters = dashboardApartmentMapState.filterDraft || appliedFilters;
  const { grades, minScore, maxAveragePrice } = editingFilters;
  const hasAppliedPriceFilter = Number(appliedFilters.maxAveragePrice) > 0;
  if (trigger) {
    const hasInsightsFilter = typeof mapInsightsIsFiltered === 'function' && mapInsightsIsFiltered(appliedFilters);
    trigger.classList.toggle('is-filtered', appliedFilters.grades.size !== DASHBOARD_MAP_GRADE_ORDER.length || Number(appliedFilters.minScore) > 0 || hasAppliedPriceFilter || hasInsightsFilter);
    trigger.textContent = '필터';
  }
  if (summary) summary.textContent = getDashboardMapFilterSummary(editingFilters);
  if (!panel) return;
  if (typeof mapInsightsUpdateFilterUi === 'function') mapInsightsUpdateFilterUi(editingFilters);

  panel.querySelectorAll('[data-map-grade]').forEach(button => {
    const grade = button.dataset.mapGrade;
    button.classList.toggle('is-selected', grades.has(grade));
    button.setAttribute('aria-pressed', grades.has(grade) ? 'true' : 'false');
  });
  panel.querySelectorAll('[data-map-grade-group]').forEach(button => {
    const group = DASHBOARD_MAP_GRADE_GROUPS.find(item => item.key === button.dataset.mapGradeGroup);
    const selected = Boolean(group) && group.grades.every(grade => grades.has(grade));
    button.classList.toggle('is-selected', selected);
    button.setAttribute('aria-pressed', selected ? 'true' : 'false');
  });
  panel.querySelectorAll('[data-map-price-preset]').forEach(button => {
    const presetEok = Number(button.dataset.mapPricePreset);
    const currentEok = Number(maxAveragePrice) > 0 ? Number(maxAveragePrice) / 10000 : 0;
    const selected = presetEok === currentEok;
    button.classList.toggle('is-selected', selected);
    button.setAttribute('aria-pressed', selected ? 'true' : 'false');
  });
  panel.querySelectorAll('[data-map-min-score]').forEach(button => {
    const score = Number(button.dataset.mapMinScore) || 0;
    const selected = (Number(minScore) || 0) === score;
    button.classList.toggle('is-selected', selected);
    button.setAttribute('aria-pressed', selected ? 'true' : 'false');
  });
  const priceRange = document.getElementById('dbMapMaxAveragePrice');
  const priceValue = document.getElementById('dbMapMaxAveragePriceValue');
  const priceLimit = document.getElementById('dbMapMaxAveragePriceLimit');
  if (priceRange) {
    priceRange.max = String(DASHBOARD_MAP_PRICE_OPTIONS_EOK.length - 1);
    priceRange.value = String(Number(maxAveragePrice) > 0
      ? getDashboardMapPriceSliderIndex(Number(maxAveragePrice) / 10000)
      : DASHBOARD_MAP_PRICE_OPTIONS_EOK.length - 1);
  }
  if (priceValue) priceValue.textContent = Number(maxAveragePrice) > 0 ? `${formatDashboardMapPrice(maxAveragePrice)} 이하` : '전체';
  if (priceLimit) priceLimit.textContent = '전체';
}

function applyDashboardMapFilters() {
  closeDashboardMapApartment();
  const visible = getDashboardMapVisibleItems(getDashboardMapScopedItems());
  renderDashboardMapOverlays(visible);
  updateDashboardMapFilterUi();
}

function openDashboardMapFilterPanel() {
  const panel = document.getElementById('dbMapFilterPanel');
  if (!panel) return;
  if (typeof closeDashboardMapCommuteSheet === 'function') closeDashboardMapCommuteSheet();
  closeDashboardMapApartment();
  dashboardApartmentMapState.filterDraft = cloneDashboardMapFilters(dashboardApartmentMapState.filters);
  panel.classList.add('is-visible');
  document.getElementById('dbMapFilterButton')?.setAttribute('aria-expanded', 'true');
  updateDashboardMapFilterUi();
}

function toggleDashboardMapFilterPanel() {
  const panel = document.getElementById('dbMapFilterPanel');
  if (!panel) return;
  if (panel.classList.contains('is-visible')) {
    closeDashboardMapFilterPanel();
    return;
  }
  openDashboardMapFilterPanel();
}

function closeDashboardMapFilterPanel() {
  document.getElementById('dbMapFilterPanel')?.classList.remove('is-visible');
  document.getElementById('dbMapFilterButton')?.setAttribute('aria-expanded', 'false');
  dashboardApartmentMapState.filterDraft = null;
}

function toggleDashboardMapGradeGuide() {
  const guide = document.getElementById('dbMapGradeGuide');
  if (!guide) return;
  const isVisible = guide.classList.toggle('is-visible');
  document.getElementById('dbMapGradeGuideButton')?.setAttribute('aria-expanded', isVisible ? 'true' : 'false');
}

function closeDashboardMapGradeGuide() {
  document.getElementById('dbMapGradeGuide')?.classList.remove('is-visible');
  document.getElementById('dbMapGradeGuideButton')?.setAttribute('aria-expanded', 'false');
}

function toggleDashboardMapGradeFilter(grade) {
  const draft = dashboardApartmentMapState.filterDraft || cloneDashboardMapFilters(dashboardApartmentMapState.filters);
  dashboardApartmentMapState.filterDraft = draft;
  const grades = draft.grades;
  if (grades.has(grade) && grades.size > 1) grades.delete(grade);
  else grades.add(grade);
  updateDashboardMapFilterUi();
}

function selectAllDashboardMapGrades() {
  const draft = dashboardApartmentMapState.filterDraft || cloneDashboardMapFilters(dashboardApartmentMapState.filters);
  draft.grades = new Set(DASHBOARD_MAP_GRADE_ORDER);
  dashboardApartmentMapState.filterDraft = draft;
  updateDashboardMapFilterUi();
}

function setDashboardMapMinimumScore(score) {
  const draft = dashboardApartmentMapState.filterDraft || cloneDashboardMapFilters(dashboardApartmentMapState.filters);
  draft.minScore = Number(score) || null;
  dashboardApartmentMapState.filterDraft = draft;
  updateDashboardMapFilterUi();
}

function resetDashboardMapFilters() {
  const resetFilters = {
    grades: new Set(DASHBOARD_MAP_GRADE_ORDER),
    minScore: null,
    maxAveragePrice: null,
    policyMax: null,
    commuteDest: dashboardApartmentMapState.filters.commuteDest || null, // 출근지는 저장값 유지, 시간 제한만 해제
    commuteMax: null,
  };
  dashboardApartmentMapState.filters = cloneDashboardMapFilters(resetFilters);
  dashboardApartmentMapState.filterDraft = cloneDashboardMapFilters(resetFilters);
  dashboardApartmentMapState.scopeItems = null;
  dashboardApartmentMapState.scopeLevel = null;
  applyDashboardMapFilters();
}

function setDashboardMapMaximumAveragePrice(priceEok) {
  const draft = dashboardApartmentMapState.filterDraft || cloneDashboardMapFilters(dashboardApartmentMapState.filters);
  const optionIndex = Math.max(0, Math.min(
    DASHBOARD_MAP_PRICE_OPTIONS_EOK.length - 1,
    Math.round(Number(priceEok) || 0),
  ));
  const price = DASHBOARD_MAP_PRICE_OPTIONS_EOK[optionIndex];
  const isAllPrices = optionIndex === DASHBOARD_MAP_PRICE_OPTIONS_EOK.length - 1;
  draft.maxAveragePrice = !isAllPrices && Number.isFinite(price) && price > 0 ? Math.round(price * 10000) : null;
  dashboardApartmentMapState.filterDraft = draft;
  updateDashboardMapFilterUi();
}

function setDashboardMapMaxPriceEok(eok) {
  const draft = dashboardApartmentMapState.filterDraft || cloneDashboardMapFilters(dashboardApartmentMapState.filters);
  draft.maxAveragePrice = Number(eok) > 0 ? Math.round(Number(eok) * 10000) : null;
  dashboardApartmentMapState.filterDraft = draft;
  updateDashboardMapFilterUi();
}

function toggleDashboardMapGradeGroup(key) {
  const draft = dashboardApartmentMapState.filterDraft || cloneDashboardMapFilters(dashboardApartmentMapState.filters);
  const group = DASHBOARD_MAP_GRADE_GROUPS.find(item => item.key === key);
  if (!group) return;
  const allOn = group.grades.every(grade => draft.grades.has(grade));
  const othersOn = [...draft.grades].some(grade => !group.grades.includes(grade));
  if (allOn && othersOn) group.grades.forEach(grade => draft.grades.delete(grade));
  else group.grades.forEach(grade => draft.grades.add(grade));
  dashboardApartmentMapState.filterDraft = draft;
  updateDashboardMapFilterUi();
}

function applyDashboardMapFilterDraft() {
  if (dashboardApartmentMapState.filterDraft) {
    dashboardApartmentMapState.filters = cloneDashboardMapFilters(dashboardApartmentMapState.filterDraft);
  }
  dashboardApartmentMapState.scopeItems = null;
  dashboardApartmentMapState.scopeLevel = null;
  closeDashboardMapFilterPanel();
  applyDashboardMapFilters();
}

function buildDashboardMapCtaHtml(ctx) {
  const target = Number(ctx?.targetPrice) || 0;
  if (target <= 0) return '';
  return `<button class="map-result-cta" data-map-result-cta="true" data-map-target-price="${target}" type="button" onclick="openDashboardMapFromResultCta(this)">
      <span class="map-result-cta-ico" aria-hidden="true">🏠</span>
      <span class="map-result-cta-copy"><strong>이 예산으로 살 수 있는 단지 찾기</strong><small>최근 실거래가 ${target.toFixed(1)}억 이하 단지만 지도에서 보여드려요</small></span>
      <span class="map-result-cta-go" aria-hidden="true">→</span>
    </button>`;
}

function openDashboardMapFromResultCta(element) {
  const targetPrice = Number(element?.dataset?.mapTargetPrice) || 0;
  dashboardApartmentMapState.filters.grades = new Set(DASHBOARD_MAP_GRADE_ORDER);
  dashboardApartmentMapState.filters.minScore = null;
  dashboardApartmentMapState.filters.maxAveragePrice = targetPrice > 0 ? Math.round(targetPrice * 10000) : null;
  closeDashboardMapApartment();
  if (typeof showDashboard === 'function') showDashboard();
  window.setTimeout(() => {
    openDashboardMapFilterPanel();
    if (dashboardApartmentMapState.map) applyDashboardMapFilters();
  }, 380);
}

function formatDashboardMapPrice(price) {
  const value = Number(price);
  if (!Number.isFinite(value) || value <= 0) return '최근 거래 없음';
  return `${(value / 10000).toFixed(1).replace('.0', '')}억`;
}

// 가격 필터: "이 가격 이하로 거래된 평형이 있는 단지" 기준 (단지 내 가장 싼 평형의 최근 실거래가)
function getDashboardMapCheapestPrice(item) {
  // 정책대출 가격선에서 평형대를 골랐으면 그 평형대 가격으로 본다
  const sizePrice = typeof getMapPolicySizeCheapestPrice === 'function' ? getMapPolicySizeCheapestPrice(item) : undefined;
  if (sizePrice !== undefined) return sizePrice;
  const areas = Array.isArray(item?.areas) ? item.areas : [];
  const prices = areas.map(area => Number(area?.latestPrice)).filter(price => Number.isFinite(price) && price > 0);
  if (prices.length) return Math.min(...prices);
  const fallback = Number(item?.latestTradePrice);
  return Number.isFinite(fallback) && fallback > 0 ? fallback : null;
}

function getDashboardMapRepresentativeArea(item) {
  const allAreas = Array.isArray(item?.areas) ? item.areas : [];
  // 정책대출 가격선 평형대 선택 시 그 평형대 안에서 대표 평형을 고른다 (없으면 전체)
  const sizedAreas = typeof filterMapAreasBySize === 'function' ? filterMapAreasBySize(allAreas) : allAreas;
  const areas = sizedAreas.length ? sizedAreas : allAreas;
  // 가격 필터가 켜져 있으면 그 가격 이하 평형 중 가장 최근 거래를 대표로 보여준다
  const maxPrice = Number(dashboardApartmentMapState?.filters?.maxAveragePrice);
  if (Number.isFinite(maxPrice) && maxPrice > 0) {
    const affordable = areas
      .filter(area => Number(area?.latestPrice) > 0 && Number(area.latestPrice) <= maxPrice)
      .sort((a, b) => String(b.latestDate || '').localeCompare(String(a.latestDate || '')))[0];
    if (affordable) return affordable;
  }
  return areas
    .slice()
    .sort((a, b) => String(b.latestDate || '').localeCompare(String(a.latestDate || '')))[0] || null;
}

function getDashboardMapRepresentativePrice(item) {
  const area = getDashboardMapRepresentativeArea(item);
  const price = Number(area?.latestPrice || item?.latestTradePrice || 0);
  return Number.isFinite(price) && price > 0 ? price : null;
}

function getDashboardMapMode(level) {
  if (level >= 11) return 'region';
  if (level >= 10) return 'city';
  if (level >= 8) return 'district';
  if (level >= 7) return 'neighborhood';
  return 'apartment';
}

function selectDashboardMapApartmentOverlays(items, bounds, level) {
  const visibleItems = items
    .filter(item => bounds.contain(new window.kakao.maps.LatLng(Number(item.location.lat), Number(item.location.lng))))
    .sort((a, b) => String(b.latestDealDate || '').localeCompare(String(a.latestDealDate || '')));
  if (level <= 3) return visibleItems.slice(0, 140);

  const southWest = bounds.getSouthWest();
  const northEast = bounds.getNorthEast();
  const latSpan = Math.max(0.000001, northEast.getLat() - southWest.getLat());
  const lngSpan = Math.max(0.000001, northEast.getLng() - southWest.getLng());
  const columns = level === 4 ? 10 : 7;
  const rows = level === 4 ? 14 : 10;
  const occupied = new Set();

  return visibleItems
    .filter(item => {
      const column = Math.min(columns - 1, Math.floor(((Number(item.location.lng) - southWest.getLng()) / lngSpan) * columns));
      const row = Math.min(rows - 1, Math.floor(((Number(item.location.lat) - southWest.getLat()) / latSpan) * rows));
      const key = `${column}:${row}`;
      if (occupied.has(key)) return false;
      occupied.add(key);
      return true;
    });
}

function getDashboardMapAreaNames(item) {
  if (item.isRegional && typeof getMapRegionalAreaNames === 'function') return getMapRegionalAreaNames(item);
  const raw = String(item.sigunguName || '');
  if (item.regionKey === 'seoul') return { city: '서울', district: raw };
  const normalized = raw.replace(/\s+/g, '');
  const cityBases = ['남양주', '수원', '성남', '안양', '안산', '용인', '고양', '부천', '의정부', '화성', '평택', '시흥', '김포', '광명', '군포', '하남', '오산', '이천', '파주', '구리', '과천', '의왕', '양주', '여주', '포천', '광주'];
  const base = cityBases.find(name => normalized.startsWith(`${name}시`) || normalized.startsWith(name));
  if (base) {
    const consumed = normalized.startsWith(`${base}시`) ? base.length + 1 : base.length;
    return { city: `${base}시`, district: normalized.slice(consumed) || raw };
  }
  return { city: raw || '경기', district: raw || '위치 확인 중' };
}

function createDashboardMapOverlay(kakao, item, mode) {
  const position = new kakao.maps.LatLng(Number(item.lat ?? item.location?.lat), Number(item.lng ?? item.location?.lng));
  const overlay = document.createElement('button');
  overlay.type = 'button';
  overlay.className = mode === 'apartment' && !item.isCluster ? 'db-map-apartment-overlay' : 'db-map-area-overlay';
  if (item.isCluster) {
    overlay.classList.add('is-cluster');
    overlay.innerHTML = buildMapClusterOverlayHtml(item);
    overlay.setAttribute('aria-label', `단지 ${item.count}개 묶음, 눌러서 확대`);
    overlay.addEventListener('click', event => {
      event.stopPropagation();
      const current = dashboardApartmentMapState.map.getLevel();
      const target = getMapClusterExpansionLevel(item.clusterId);
      dashboardApartmentMapState.map.setCenter(position);
      dashboardApartmentMapState.map.setLevel(Math.max(1, Math.min(current - 1, target ?? current - 1)));
    });
    return new kakao.maps.CustomOverlay({ position, content: overlay, yAnchor: 0.5, zIndex: 1 });
  }
  if (mode === 'apartment') {
    const area = getDashboardMapRepresentativeArea(item) || {};
    overlay.innerHTML = `
      <span class="db-map-area-overlay-top">${escapeHtml(area.area || (item.avgTradeArea ? `${Math.round(item.avgTradeArea)}㎡` : '면적 정보 없음'))}</span>
      <strong>${escapeHtml(item.aptName || '단지명 확인 중')}</strong>
      ${item.gradeWithheld ? '<span class="db-map-apartment-pending">데이터 취합 중</span>' : `<span class="db-map-apartment-metrics">
        <span class="db-map-apartment-price">${formatDashboardMapPrice(getDashboardMapRepresentativePrice(item))}</span>
        ${item.grade ? `<span class="db-map-apartment-grade">${escapeHtml(item.grade)}${Number(item.displayScore) ? ` ${Number(item.displayScore)}` : ''}</span>` : ''}
      </span>`}`;
    if (typeof decorateMapApartmentOverlay === 'function') decorateMapApartmentOverlay(overlay, item);
    overlay.addEventListener('click', event => {
      event.stopPropagation();
      closeDashboardMapFilterPanel();
      dashboardApartmentMapState.map.setCenter(position);
      dashboardApartmentMapState.map.setLevel(4);
      openDashboardMapApartment(item);
    });
  } else {
    overlay.innerHTML = `<strong>${escapeHtml(item.label)}</strong><span>단지 ${Number(item.count || 0).toLocaleString()}개</span>${typeof buildMapAreaOverlayExtraHtml === 'function' ? buildMapAreaOverlayExtraHtml(item) : ''}`;
    overlay.addEventListener('click', event => {
      event.stopPropagation();
      const nextLevel = mode === 'region' ? 10 : mode === 'city' ? 8 : mode === 'district' ? 7 : 3;
      dashboardApartmentMapState.scopeItems = item.members || null;
      dashboardApartmentMapState.scopeLevel = nextLevel;
      dashboardApartmentMapState.map.setCenter(new kakao.maps.LatLng(item.lat, item.lng));
      dashboardApartmentMapState.map.setLevel(nextLevel);
    });
  }
  return new kakao.maps.CustomOverlay({ position, content: overlay, yAnchor: 0.5, zIndex: mode === 'apartment' ? 2 : 1 });
}

function renderDashboardMapOverlays(items) {
  const map = dashboardApartmentMapState.map;
  const kakao = window.kakao;
  if (!map || !kakao?.maps) return;
  clearDashboardMapOverlays();
  const mode = getDashboardMapMode(map.getLevel());
  let overlayItems = [];
  if (mode === 'apartment') {
    const bounds = map.getBounds();
    const clustered = typeof selectMapClusteredOverlays === 'function'
      ? selectMapClusteredOverlays(items, bounds, map.getLevel())
      : null;
    overlayItems = clustered || selectDashboardMapApartmentOverlays(items, bounds, map.getLevel())
      .map(item => ({ ...item, lat: item.location.lat, lng: item.location.lng }));
  } else {
    const groupKey = mode === 'region' ? 'regionKey' : mode === 'city' ? 'mapCity' : mode === 'district' ? 'mapDistrictKey' : 'umdName';
    const groups = new Map();
    const mapBounds = map.getBounds();
    const scopedItems = items.filter(item => mapBounds.contain(
      new kakao.maps.LatLng(Number(item.location.lat), Number(item.location.lng)),
    ));
    scopedItems.forEach(item => {
      const names = getDashboardMapAreaNames(item);
      const enriched = { ...item, mapCity: names.city, mapDistrictKey: `${names.city}|${names.district}` };
      const key = enriched[groupKey] || '위치 확인 중';
      const group = groups.get(key) || { label: mode === 'region' ? (key === 'seoul' ? '서울' : key === 'gyeonggi' ? '경기' : (enriched.regionLabel || key)) : mode === 'city' ? names.city : mode === 'district' ? names.district : enriched.umdName || '위치 확인 중', count: 0, lat: 0, lng: 0, members: [] };
      group.count += 1;
      group.lat += Number(enriched.location.lat);
      group.lng += Number(enriched.location.lng);
      group.members.push(enriched);
      groups.set(key, group);
    });
    overlayItems = [...groups.values()]
      .sort((a, b) => b.count - a.count)
      .slice(0, mode === 'neighborhood' ? 160 : 80)
      .map(group => ({ ...group, lat: group.lat / group.count, lng: group.lng / group.count }));
    if (mode === 'region' && typeof getMapRegionalPlaceholderGroups === 'function') {
      overlayItems = overlayItems.concat(getMapRegionalPlaceholderGroups(mapBounds));
    }
  }
  dashboardApartmentMapState.overlays = overlayItems.map(item => {
    const overlay = createDashboardMapOverlay(kakao, item, mode);
    overlay.setMap(map);
    return overlay;
  });
  renderDashboardRailLayer();
  renderDashboardPriceFlowLayer();
  if (typeof ensureMapRegionalForMap === 'function') ensureMapRegionalForMap(map);
}

function renderDashboardApartmentMap(items) {
  const container = document.getElementById('dbApartmentMap');
  if (!container || !window.kakao?.maps) return;
  const visible = getDashboardMapVisibleItems(items);
  const kakao = window.kakao;
  const center = new kakao.maps.LatLng(37.5665, 126.9780);

  if (!dashboardApartmentMapState.map) {
    dashboardApartmentMapState.map = new kakao.maps.Map(container, { center, level: 9 });
    kakao.maps.event.addListener(dashboardApartmentMapState.map, 'zoom_changed', () => {
      if (dashboardApartmentMapState.scopeItems
        && dashboardApartmentMapState.scopeLevel !== null
        && dashboardApartmentMapState.map.getLevel() > dashboardApartmentMapState.scopeLevel) {
        dashboardApartmentMapState.scopeItems = null;
        dashboardApartmentMapState.scopeLevel = null;
      }
      renderDashboardMapOverlays(getDashboardMapVisibleItems(getDashboardMapScopedItems()));
    });
    kakao.maps.event.addListener(dashboardApartmentMapState.map, 'dragend', () => {
      dashboardApartmentMapState.scopeItems = null;
      dashboardApartmentMapState.scopeLevel = null;
      renderDashboardMapOverlays(getDashboardMapVisibleItems(getDashboardMapScopedItems()));
    });
  }

  dashboardApartmentMapState.clusterer?.clear();
  clearDashboardMapOverlays();
  dashboardApartmentMapState.markers.forEach(marker => marker.setMap(null));
  dashboardApartmentMapState.markers = [];
  const markers = visible.map(item => {
    const position = new kakao.maps.LatLng(Number(item.location.lat), Number(item.location.lng));
    const marker = new kakao.maps.Marker({ position, title: item.aptName });
    kakao.maps.event.addListener(marker, 'click', () => {
      openDashboardMapApartment(item);
    });
    return marker;
  });
  dashboardApartmentMapState.markers = markers;
  markers.forEach(marker => marker.setMap(null));
  if (visible.length) {
    dashboardApartmentMapState.map.setCenter(center);
    dashboardApartmentMapState.map.setLevel(11);
  }
  // Keep the full source collection so clearing a price filter can restore
  // apartments that were hidden when the map was first rendered.
  dashboardApartmentMapState.items = items;
  dashboardApartmentMapState.scopeItems = null;
  dashboardApartmentMapState.scopeLevel = null;
  renderDashboardMapOverlays(visible);
}

function openDashboardMapApartment(item) {
  const sheet = document.getElementById('dbMapSelectionSheet');
  if (!sheet) return;
  dashboardApartmentMapState.selectedItem = item;
  const area = getDashboardMapRepresentativeArea(item);
  const representativePrice = getDashboardMapRepresentativePrice(item);
  const price = representativePrice ? `${(representativePrice / 10000).toFixed(1)}억` : '최근 실거래 없음';
  const latestDate = area?.latestDate || '거래일 확인 중';
  sheet.innerHTML = `
    <div class="db-map-sheet-grabber" aria-hidden="true"></div>
    <button class="db-map-sheet-close" type="button" onclick="closeDashboardMapApartment()" aria-label="단지 정보 닫기">×</button>
    <div class="db-map-sheet-heading">
      <div><span class="db-map-sheet-eyebrow">단지 정보</span><strong>${escapeHtml(item.aptName || '단지명 확인 중')}</strong>${typeof buildFavoriteButtonHtml === 'function' ? buildFavoriteButtonHtml(item, 'is-inline') : ''}</div>
      ${item.isRegional ? '' : `<b class="${item.gradeWithheld ? 'is-pending' : ''}">${item.gradeWithheld ? '데이터 취합 중' : `${escapeHtml(item.grade || '등급 미산정')}${Number(item.displayScore) ? ` <em>${Number(item.displayScore)}점</em>` : ''}`}</b>`}
    </div>
    <div class="db-map-sheet-meta">
      <span>${escapeHtml([item.isRegional ? item.regionLabel : '', item.sigunguName, item.umdName].filter(Boolean).join(' '))}</span>
      ${Number(item.householdCount) > 0 ? `<span>${Number(item.householdCount).toLocaleString()}세대</span>` : ''}
      <span>최근 ${price} · ${escapeHtml(latestDate)}</span>
    </div>
    ${typeof buildMapApartmentSheetExtraHtml === 'function' ? buildMapApartmentSheetExtraHtml(item) : ''}
    ${item.isRegional
      ? '<p class="db-map-sheet-regional-note">입지 등급과 입지 분석은 서울·경기만 제공해요. 이 지역은 실거래가와 정책대출만 볼 수 있어요.</p>'
      : `<button class="db-map-sheet-action" type="button" onclick="openDashboardMapApartmentDetail('${escapeHtml(item.kaptCode || '')}')">입지 분석 보기 <span>→</span></button>`}
  `;
  sheet.classList.add('is-visible');
}

function closeDashboardMapApartment() {
  dashboardApartmentMapState.selectedItem = null;
  document.getElementById('dbMapSelectionSheet')?.classList.remove('is-visible');
}

function openDashboardMapApartmentDetail(kaptCode) {
  closeDashboardMapApartment();
  if (typeof showAptSearchScreen === 'function') showAptSearchScreen({ skipFocus: true });
  if (typeof pickDashboardApartment !== 'function') return;
  if (typeof loadDashboardAptSearchIndex === 'function') {
    loadDashboardAptSearchIndex().then(() => pickDashboardApartment(kaptCode)).catch(() => {});
  } else {
    pickDashboardApartment(kaptCode);
  }
}

function setDashboardApartmentMapLoading(isLoading) {
  const loader = document.getElementById('dbApartmentMapLoading');
  if (!loader) return;
  loader.classList.toggle('is-visible', Boolean(isLoading));
  loader.setAttribute('aria-hidden', isLoading ? 'false' : 'true');
}

function initDashboardApartmentMap() {
  const container = document.getElementById('dbApartmentMap');
  if (!container) return;
  setDashboardApartmentMapLoading(true);
  const sdkPromise = loadKakaoMapsSdk();
  const dataPromise = loadDashboardApartmentMapData();

  // Create the base map as soon as the SDK is ready; apartment overlays can wait for the index.
  sdkPromise.then(() => {
    renderDashboardApartmentMap([]);
  }).catch(() => {
    setDashboardApartmentMapLoading(false);
  });

  Promise.all([sdkPromise, dataPromise])
    .then(([, items]) => {
      dashboardApartmentMapState.items = items;
      renderDashboardApartmentMap(items);
      setDashboardApartmentMapLoading(false);
      // 저장된 출근지가 있으면 노선 데이터를 불러와 단지에 출근 시간을 표시한다
      if (dashboardApartmentMapState.filters.commuteDest && typeof loadMapCommuteGraph === 'function') {
        loadMapCommuteGraph().then(() => applyDashboardMapFilters()).catch(() => {});
      }
    })
    .catch(() => {
      setDashboardApartmentMapLoading(false);
    });
}

function searchComplexLocation(complex) {
  if (!complex?.aptName && !complex?.doroJuso) return Promise.resolve(null);
  const query = [complex.sigunguName, complex.umdName, complex.aptName].filter(Boolean).join(' ');
  const fallbackAddress = String(complex?.doroJuso || '').trim();
  const cacheKey = `place_${query || fallbackAddress}`;
  const cached = getGeoCache(cacheKey);
  if (cached) return Promise.resolve(cached);

  return loadKakaoMapsSdk().then(kakao => new Promise(resolve => {
    const places = new kakao.maps.services.Places();
    const geocoder = new kakao.maps.services.Geocoder();
    const resolveByAddress = () => {
      if (!fallbackAddress) {
        resolve(null);
        return;
      }
      geocoder.addressSearch(fallbackAddress, (result, status) => {
        if (status !== kakao.maps.services.Status.OK || !Array.isArray(result) || !result.length) {
          resolve(null);
          return;
        }
        const match = result[0];
        const normalized = {
          x: Number(match.x),
          y: Number(match.y),
          placeName: complex.aptName || fallbackAddress,
          addressName: match.road_address?.address_name || match.address?.address_name || fallbackAddress,
        };
        setGeoCache(cacheKey, normalized);
        resolve(normalized);
      });
    };
    places.keywordSearch(query, (result, status) => {
      if (status !== kakao.maps.services.Status.OK || !Array.isArray(result) || !result.length) {
        resolveByAddress();
        return;
      }

      const aptNameNorm = normalizePlaceToken(complex.aptName);
      const umdNorm = normalizePlaceToken(complex.umdName);
      const sigunguNorm = normalizePlaceToken(complex.sigunguName);
      const match = result.find(place => {
        const placeNameNorm = normalizePlaceToken(place.place_name);
        const addressNorm = normalizePlaceToken(place.address_name || place.road_address_name || '');
        return placeNameNorm.includes(aptNameNorm) && (!umdNorm || addressNorm.includes(umdNorm) || addressNorm.includes(sigunguNorm));
      }) || result[0];

      const normalized = {
        x: Number(match.x),
        y: Number(match.y),
        placeName: match.place_name || complex.aptName,
        addressName: match.road_address_name || match.address_name || '',
      };
      setGeoCache(cacheKey, normalized);
      resolve(normalized);
    }, { size: 5 });
  }));
}

function searchNearestStation(location) {
  if (!location || !Number.isFinite(location.x) || !Number.isFinite(location.y)) return Promise.resolve(null);
  const cacheKey = `station_${location.y.toFixed(6)}_${location.x.toFixed(6)}`;
  const cached = getGeoCache(cacheKey);
  if (cached) return Promise.resolve(cached);

  return loadKakaoMapsSdk().then(kakao => new Promise(resolve => {
    const places = new kakao.maps.services.Places();
    places.categorySearch('SW8', (result, status) => {
      if (status !== kakao.maps.services.Status.OK || !Array.isArray(result) || !result.length) {
        resolve(null);
        return;
      }

      const station = {
        placeName: result[0].place_name || '',
        distance: Number(result[0].distance),
        addressName: result[0].road_address_name || result[0].address_name || '',
      };
      setGeoCache(cacheKey, station);
      resolve(station);
    }, {
      x: location.x,
      y: location.y,
      radius: 2000,
      size: 3,
      sort: kakao.maps.services.SortBy.DISTANCE,
    });
  }));
}

function searchNearestElementarySchool(location) {
  if (!location || !Number.isFinite(location.x) || !Number.isFinite(location.y)) return Promise.resolve(null);
  const cacheKey = `school_${location.y.toFixed(6)}_${location.x.toFixed(6)}`;
  const cached = getGeoCache(cacheKey);
  if (cached) return Promise.resolve(cached);

  return loadKakaoMapsSdk().then(kakao => new Promise(resolve => {
    const places = new kakao.maps.services.Places();
    places.categorySearch('SC4', (result, status) => {
      if (status !== kakao.maps.services.Status.OK || !Array.isArray(result) || !result.length) {
        resolve(null);
        return;
      }

      const elementary = result.find(place => String(place.place_name || '').includes('초등학교')) || result[0];
      const school = {
        placeName: elementary.place_name || '',
        distance: Number(elementary.distance),
        addressName: elementary.road_address_name || elementary.address_name || '',
      };
      setGeoCache(cacheKey, school);
      resolve(school);
    }, {
      x: location.x,
      y: location.y,
      radius: 2000,
      size: 15,
      sort: kakao.maps.services.SortBy.DISTANCE,
    });
  }));
}

function buildTopComplexInsightCopy({ complex, aptTrade, station, school = null, meta }) {
  const tradeFocus = getComplexTradeFocus(complex, aptTrade);
  const priceGap = getComplexPriceGap(complex, aptTrade);
  const area = Number(complex?.avgArea);
  const schoolDistance = Number(school?.distance || meta?.schoolDistance);
  const schoolName = String(school?.placeName || meta?.schoolName || '').trim();
  const householdCount = Number(meta?.householdCount || complex?.householdCount);
  const stationDistance = Number(station?.distance);
  const subwayDistance = String(meta?.subwayDistance || '').trim();

  const reasons = [];

  if (Number.isFinite(tradeFocus) && tradeFocus >= 8) reasons.push(`같은 지역 거래 중 ${tradeFocus}%가 이 단지에 몰릴 만큼 거래 집중도가 높음`);
  else if (Number.isFinite(tradeFocus) && tradeFocus >= 4) reasons.push(`지역 안에서 반복 거래가 이어진 단지로 관심이 유지된 편`);

  if (Number.isFinite(schoolDistance) && schoolDistance > 0) {
    if (schoolDistance <= 300) reasons.push(`${schoolName || '초등학교'}가 직선 ${formatDistance(schoolDistance)}로 가까워 실거주 수요가 붙기 쉬운 조건`);
    else if (schoolDistance <= 700) reasons.push(`${schoolName || '초등학교'}가 직선 ${formatDistance(schoolDistance)} 범위라 가족 실수요가 검토하기 좋은 조건`);
  }

  if (station?.placeName && Number.isFinite(stationDistance)) {
    if (stationDistance <= 700) reasons.push(`${station.placeName} 직선 ${formatDistance(stationDistance)} 접근성으로 출퇴근 수요를 설명할 수 있음`);
    else if (stationDistance <= 1300) reasons.push(`${station.placeName} 접근성이 확인되어 교통 조건이 거래 신호에 일부 반영됐을 가능성`);
  } else if (subwayDistance && subwayDistance !== '20분초과') {
    reasons.push(`관리 정보 기준 지하철 접근 시간이 ${subwayDistance}로 표시되는 단지`);
  }

  if (Number.isFinite(priceGap)) {
    if (priceGap <= -8) reasons.push('지역 체감 가격보다 진입 가격대가 낮아 비교적 접근성이 있었을 가능성');
    else if (priceGap >= 8) reasons.push('지역 중앙값보다 높은 가격대에서도 거래가 이어져 선호도가 유지된 편');
    else reasons.push('지역 중앙값과 비슷한 가격대라 실수요 비교 대상으로 많이 선택됐을 가능성');
  }

  if (Number.isFinite(householdCount) && householdCount > 0) {
    if (householdCount >= 1000) reasons.push(`${householdCount.toLocaleString()}세대 규모라 단지 인지도와 매물 회전성이 함께 작동했을 가능성`);
    else if (householdCount < 300) reasons.push(`${householdCount.toLocaleString()}세대 단지는 거래 몇 건에도 집중도가 크게 보일 수 있어 해석에 주의`);
  }

  if (Number.isFinite(area)) {
    if (area >= 80 && area < 100) reasons.push(`${Math.round(area)}㎡ 안팎의 대중적 면적대 중심 거래`);
    else if (area >= 59 && area < 80) reasons.push(`${Math.round(area)}㎡대 실수요 면적에 거래가 모인 편`);
    else if (area < 59) reasons.push(`${Math.round(area)}㎡대 소형 면적 중심으로 회전이 빨랐던 편`);
  }

  return reasons.slice(0, 3);
}

function buildTopComplexInsightPayload({ aptTrade, complex, station = null, school = null, meta = null }) {
  const tradeFocus = getComplexTradeFocus(complex, aptTrade);
  const reasons = buildTopComplexInsightCopy({ complex, aptTrade, station, school, meta });
  const primaryArea = Number.isFinite(Number(complex?.latestTradeArea))
    ? formatAreaToPyeong(complex.latestTradeArea)
    : Number.isFinite(Number(complex?.avgArea))
      ? formatAreaToPyeong(complex.avgArea)
      : '확인 중';
  const householdCount = Number(meta?.householdCount || complex?.householdCount);
  const tradeCount = Number(complex?.tradeCount);
  const latestTradePrice = Number(complex?.latestTradePrice);
  const latestDealDate = String(complex?.latestDealDate || '').trim();
  const schoolDistance = Number(school?.distance || meta?.schoolDistance);
  const schoolName = String(school?.placeName || meta?.schoolName || '').trim();
  const stationDistance = Number(station?.distance);
  const subwayDistance = String(meta?.subwayDistance || '').trim();
  const metricCards = [
    {
      key: 'tradeCount',
      label: '거래량',
      value: Number.isFinite(tradeCount) && tradeCount > 0 ? `${tradeCount.toLocaleString()}건` : '',
    },
    {
      key: 'tradeFocus',
      label: '거래 집중',
      value: Number.isFinite(tradeFocus) ? `${tradeFocus}%` : '',
    },
    {
      key: 'latestTradePrice',
      label: '최근 실거래가',
      value: Number.isFinite(latestTradePrice) && latestTradePrice > 0 ? formatTradePrice(latestTradePrice) : '',
    },
    {
      key: 'school',
      label: '초등학교',
      value: schoolName && Number.isFinite(schoolDistance) && schoolDistance > 0
        ? `${schoolName} · ${formatDistance(schoolDistance)}`
        : '',
    },
    {
      key: 'station',
      label: '가까운 역',
      value: station?.placeName && Number.isFinite(stationDistance)
        ? `${station.placeName} · ${formatDistance(stationDistance)}`
        : subwayDistance
          ? `관리정보 ${subwayDistance}`
          : '',
    },
    {
      key: 'household',
      label: '세대수',
      value: Number.isFinite(householdCount) && householdCount > 0 ? `${householdCount.toLocaleString()}세대` : '',
    },
    {
      key: 'latestDealDate',
      label: '최근 거래일',
      value: latestDealDate,
    },
  ].filter(item => String(item.value || '').trim());

  return {
    householdText: Number.isFinite(householdCount) && householdCount > 0 ? `${householdCount.toLocaleString()}세대` : '정보 확인 중',
    focusText: Number.isFinite(tradeFocus) ? `${tradeFocus}%` : '확인 중',
    primaryAreaText: primaryArea,
    reasons: reasons.length ? reasons : ['현재는 거래량과 가격 패턴을 중심으로 참고 해석을 제공합니다.'],
    metricCards: metricCards.slice(0, 6),
    hasHousehold: Number.isFinite(householdCount) && householdCount > 0,
  };
}

function renderTopComplexInsight(target, payload) {
  if (!target || !payload) return;
  target.innerHTML = `
    <div class="db-deal-insight-head">
      <strong>왜 거래가 몰렸는지 보는 신호</strong>
      <span>TOP1 기준</span>
    </div>
    <div class="db-deal-insight-strip">
      ${payload.metricCards.map(card => `
      <div class="db-deal-insight-chip">
        <span class="db-deal-insight-k">${escapeHtml(card.label)}</span>
        <strong>${escapeHtml(card.value)}</strong>
      </div>`).join('')}
    </div>
    <ul class="db-deal-insight-list">
      ${payload.reasons.map(reason => `<li>${escapeHtml(reason)}</li>`).join('')}
    </ul>
    <p class="db-deal-insight-note">이 해석은 최근 실거래와 공공 주택 데이터를 바탕으로 한 참고 정보이며, 학군·개발계획·실제 도보 동선은 반영하지 않습니다.</p>
  `;
}

async function hydrateTopComplexInsight({ aptTrade, complex, allowNetwork = false }) {
  const target = document.getElementById('dbTopComplexInsight');
  if (!target || !aptTrade || !complex) return;

  const cacheKey = getTopComplexCacheKey(complex);
  const cached = topComplexInsightCache.get(cacheKey);
  if (cached) {
    renderTopComplexInsight(target, cached);
    return;
  }

  const seq = ++topComplexInsightSeq;
  const fallbackPayload = buildTopComplexInsightPayload({ aptTrade, complex, station: null, school: null, meta: null });
  topComplexInsightCache.set(cacheKey, fallbackPayload);
  renderTopComplexInsight(target, fallbackPayload);

  let meta = null;
  let school = null;
  try {
    const metaIndex = await loadTopComplexMetaIndex();
    if (seq !== topComplexInsightSeq) return;
    meta = findTopComplexMeta(metaIndex, complex);
    if (meta) {
      const metaPayload = buildTopComplexInsightPayload({ aptTrade, complex, station: null, school: null, meta });
      topComplexInsightCache.set(cacheKey, metaPayload);
      renderTopComplexInsight(target, metaPayload);
    }
  } catch {}

  if (!allowNetwork) return;

  try {
    const location = await searchComplexLocation(complex);
    if (seq !== topComplexInsightSeq) return;
    const [nextStation, nextSchool] = await Promise.all([
      searchNearestStation(location),
      searchNearestElementarySchool(location),
    ]);
    if (seq !== topComplexInsightSeq) return;
    const station = nextStation || null;
    school = nextSchool || null;
    if (!station && !school) return;
    const enrichedPayload = buildTopComplexInsightPayload({ aptTrade, complex, station, school, meta });
    topComplexInsightCache.set(cacheKey, enrichedPayload);
    renderTopComplexInsight(target, enrichedPayload);
  } catch {}
}

function hydrateMarketBundle(bundle) {
  if (!bundle?.detail) return;
  hydrateDashboardData(bundle.detail);
}

function formatCompactMonth(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (/^\d{6}$/.test(raw)) return `${raw.slice(0, 4)}.${raw.slice(4, 6)}`;
  const match = raw.match(/(\d{4})\D*(\d{1,2})/);
  if (!match) return raw.replace(/[년월\s]/g, '').trim();
  return `${match[1]}.${String(match[2]).padStart(2, '0')}`;
}

function buildNationalMarqueeItems(summary, latestTradeMonth = '') {
  if (!summary) return ['전국 시장 데이터 준비 중'];
  const items = [];
  const formatTrendHtml = (value, digits = 0) => {
    if (!Number.isFinite(value)) return '';
    const dirClass = value > 0 ? 'up' : value < 0 ? 'down' : 'flat';
    const symbol = value > 0 ? '▲' : value < 0 ? '▼' : '±';
    return `<strong class="calc-marquee-trend ${dirClass}">${symbol}${Math.abs(value).toFixed(digits)}%</strong>`;
  };
  const latestMonthLabel = formatCompactMonth(summary.latestMonth);
  const latestMoodMonthLabel = formatCompactMonth(summary.marketMoodMonth);
  const latestDisplayMonthLabel = latestMoodMonthLabel || latestMonthLabel;
  const latestTradeMonthLabel = formatCompactMonth(latestTradeMonth);
  if (summary.latestMonth || summary.marketMoodMonth) items.push(`전국 · <strong>${latestDisplayMonthLabel || summary.marketMoodMonth || summary.latestMonth}</strong>`);
  if (Number.isFinite(summary.tradeVolume)) items.push(`거래량 · <strong>${latestTradeMonthLabel || latestDisplayMonthLabel || '최신'}</strong> · <strong>${summary.tradeVolume.toLocaleString()}건</strong>`);
  if (Number.isFinite(summary.tradeChange)) items.push(`거래량 ${formatTrendHtml(summary.tradeChange, 0)} 지난달보다`);
  if (Number.isFinite(summary.priceChange)) items.push(`최근 가격 변화 · <strong>${latestDisplayMonthLabel || '최신'}</strong> · ${formatTrendHtml(summary.priceChange, 2)} 지난달보다`);
  if (Number.isFinite(summary.avgBuyPrice)) items.push(`지역 평균 가격 <strong>${formatPrice(summary.avgBuyPrice)}</strong>`);
  return items.length ? items : ['전국 시장 데이터 준비 중'];
}

function getLatestTradeMonthForMarquee(aptTrades) {
  if (!aptTrades) return '';
  return String(
    aptTrades.latestDealMonth
    || aptTrades.meta?.summaryMonth
    || aptTrades.summaryMonth
    || ''
  ).trim();
}

function renderCalculatorMarquee(bundle, aptTrades = aptTradeSummary) {
  const track = document.getElementById('calcMarketTrack');
  if (!track) return;
  const items = buildNationalMarqueeItems(
    bundle?.summary?.national,
    getLatestTradeMonthForMarquee(aptTrades)
  );
  const pills = items.map(item => `<span class="calc-marquee-pill">${item}</span>`).join('');
  if (!bundle?.summary?.national) {
    track.classList.add('is-placeholder');
    track.innerHTML = `<div class="calc-marquee-group">${pills}</div>`;
    return;
  }

  track.classList.remove('is-placeholder');
  track.innerHTML = `
    <div class="calc-marquee-group">${pills}</div>
    <div class="calc-marquee-group" aria-hidden="true">${pills}</div>
  `;
}

async function fetchMarketBundle() {
  const cached = getMarketBundleCache();
  if (cached) {
    renderCalculatorMarquee(cached, getAptTradesCache());
    return cached;
  }

  let bundle = null;
  try {
    const staticRes = await fetch(MARKET_DATA_URL);
    if (!staticRes.ok) throw new Error('정적 시장 데이터를 불러오지 못했어요.');
    bundle = await staticRes.json();
  } catch (staticError) {
    console.warn('[market] static data fallback:', staticError);
    const res = await fetch(MARKET_CACHE_ENDPOINT);
    if (!res.ok) throw new Error('시장 캐시를 불러오지 못했어요.');
    bundle = await res.json();
  }

  setMarketBundleCache(bundle);
  renderCalculatorMarquee(bundle, getAptTradesCache());
  return bundle;
}

async function fetchAptTradesSummary() {
  const cached = getAptTradesCache();
  if (cached) {
    aptTradeSummary = cached;
    const cachedBundle = getMarketBundleCache();
    if (cachedBundle) renderCalculatorMarquee(cachedBundle, cached);
    return cached;
  }

  const res = await fetch(`${APT_TRADES_DATA_URL}?v=${APT_TRADES_DATA_VERSION}`, { cache: 'no-cache' });
  if (!res.ok) throw new Error('실거래 데이터를 불러오지 못했어요.');
  const data = await res.json();
  setAptTradesCache(data);
  aptTradeSummary = data;
  const cachedBundle = getMarketBundleCache();
  if (cachedBundle) renderCalculatorMarquee(cachedBundle, data);
  return data;
}

function preloadMarketBundle() {
  if (!marketBundlePromise) {
    marketBundlePromise = fetchMarketBundle().catch(err => {
      marketBundlePromise = null;
      throw err;
    });
  }
  return marketBundlePromise;
}

function preloadAptTrades() {
  if (!aptTradesPromise) {
    aptTradesPromise = fetchAptTradesSummary().catch(err => {
      aptTradesPromise = null;
      throw err;
    });
  }
  return aptTradesPromise;
}

function hasDashboardData() {
  return Array.isArray(allPriceData) && allPriceData.length > 0;
}

function updateQueryUi() {
  const queryWrap = document.getElementById('dbQueryWrap');
  const placeholder = document.getElementById('dbPlaceholder');
  if (!placeholder) return;

  const loaded = hasDashboardData();
  if (queryWrap) queryWrap.style.display = 'none';
  placeholder.style.display = loaded ? 'none' : 'flex';
}

function animateDashboardContent() {
  const animatedEls = [
    document.getElementById('dbFacts'),
    document.querySelector('.db-chart-wrap')
  ].filter(Boolean);

  animatedEls.forEach((el, index) => {
    el.classList.remove('db-rise-in');
    el.style.setProperty('--rise-delay', `${index * 80}ms`);
    void el.offsetWidth;
    el.classList.add('db-rise-in');
  });
}

function renderLoadingSkeleton() {
  const loading = document.getElementById('dbLoading');
  if (!loading) return;
  loading.innerHTML = `
    <div class="db-skeleton-wrap">
      <div class="db-skeleton-label db-skeleton-shimmer"></div>
      <div class="db-skeleton-grid">
        <div class="db-skeleton-card db-skeleton-shimmer db-skeleton-card--wide"></div>
        <div class="db-skeleton-card db-skeleton-shimmer db-skeleton-card--wide"></div>
        <div class="db-skeleton-card db-skeleton-shimmer"></div>
        <div class="db-skeleton-card db-skeleton-shimmer"></div>
      </div>
      <div class="db-skeleton-chart db-skeleton-shimmer"></div>
    </div>
  `;
}

function hydrateDashboardData(data) {
  allPriceData  = data.priceData;
  allJeonseData = data.jeonseData;
  allJeonseSupplyData = data.jeonseSupplyData || [];
  allIndexData  = data.indexData;
  allTradeData  = data.tradeData;
}

// 시장 상세(지표·차트·TOP 단지)는 지도 아래에 있으므로, 스크롤해서 보이기 직전에 데이터를 받는다.
// 지도만 보는 사람은 실거래 요약(약 1MB)·단지 메타(약 1.1MB)를 받지 않는다.
let dashboardDataLoadObserver = null;
function whenDashboardContentNear(callback) {
  const targets = ['dbPlaceholder', 'dbContent'].map(id => document.getElementById(id)).filter(Boolean);
  if (typeof IntersectionObserver !== 'function' || !targets.length) {
    callback();
    return;
  }
  const root = document.querySelector('#dashboardScreen .db-wrap');
  dashboardDataLoadObserver?.disconnect();
  dashboardDataLoadObserver = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    dashboardDataLoadObserver.disconnect();
    dashboardDataLoadObserver = null;
    callback();
  }, { root: root || null, rootMargin: '300px 0px' });
  targets.forEach(target => dashboardDataLoadObserver.observe(target));
}

function scheduleDashboardDataLoad() {
  if (typeof loadDashboardData !== 'function') return;
  if (hasDashboardData()) {
    loadDashboardData();
    return;
  }
  whenDashboardContentNear(() => loadDashboardData());
}

function showDashboardData() {
  const loading = document.getElementById('dbLoading');
  const content = document.getElementById('dbContent');
  const placeholder = document.getElementById('dbPlaceholder');
  if (loading) loading.style.display = 'none';
  if (placeholder) placeholder.style.display = 'none';
  if (content) content.style.display = 'block';
  updateQueryUi();
  renderFacts();
  renderChart();
  animateDashboardContent();
}

function bindDashboardStickyShell() {
  const wrap = document.querySelector('#dashboardScreen .db-wrap');
  const shell = document.querySelector('#dashboardScreen .db-sticky-shell');
  if (!wrap || !shell) return;

  let ticking = false;
  const updateFloatingState = () => {
    ticking = false;
    shell.classList.toggle('is-floating', wrap.scrollTop > 20);
  };

  wrap.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(updateFloatingState);
  }, { passive: true });

  updateFloatingState();
}

// ── 대시보드 초기화 ──────────────────────────────────
function initDashboard() {
  const screen = document.getElementById('dashboardScreen');
  const visibleRegions = REGION_MAP.filter(r => r.id !== 500001);
  const defaultRegion = visibleRegions[0] || REGION_MAP[0];
  if (selectedClsId === 500001 && defaultRegion) {
    selectedClsId = defaultRegion.id;
    selectedName = defaultRegion.name;
  }

  screen.innerHTML = `
    <div class="db-wrap">
      <div class="db-sticky-shell">
        <div class="db-topbar">
          <button class="db-back-btn" type="button" onclick="showCalculator()">← 계산기로 돌아가기</button>
          <div class="db-topbar-copy">
            <strong>시장 상세 보기</strong>
            <span>계산 흐름은 그대로 유지돼요</span>
          </div>
        </div>
        <div id="dbAptSearchBarMount"></div>
      </div>
      <div class="db-apartment-map-wrap">
        <div id="dbApartmentMap" class="db-apartment-map" aria-label="수도권 아파트 단지 지도"></div>
        <button id="dbMapPriceFlowToggle" class="db-map-price-flow-toggle is-off" type="button" aria-pressed="false" onclick="toggleDashboardPriceFlowLayer()">가격 확산 흐름 <span>OFF</span></button>
        <div id="dbMapPriceFlowLegend" class="db-map-price-flow-legend" aria-hidden="true">
          <div class="db-map-price-flow-legend-stages">
            <span><i class="is-core"></i>핵심지</span><span><i class="is-first"></i>1차</span><span><i class="is-second"></i>2차</span><span><i class="is-third"></i>3차+</span>
          </div>
          <small>수도권 시장 흐름을 단순화한 참고 지도예요</small>
        </div>
        <button id="dbMapRailToggle" class="db-map-rail-toggle" type="button" aria-pressed="true" onclick="toggleDashboardRailLayer()">철도 호재 <span>ON</span></button>
        <div id="dbMapRailLegend" class="db-map-rail-legend" aria-hidden="true">
          <span title="공사 중이거나 기본계획이 승인된 노선만 표시해요"><i class="is-construction"></i>공사 중</span>
          <span title="역 위치가 확정되지 않은 사업은 노선 축만 표시해요"><i class="is-planning"></i>계획·설계</span>
          <span><b class="is-new-station"></b>신설 예정역</span>
        </div>
        ${typeof buildMapPolicyControlsHtml === 'function' ? buildMapPolicyControlsHtml() : ''}
        ${typeof buildMapCommuteSheetHtml === 'function' ? buildMapCommuteSheetHtml() : ''}
        <div id="dbApartmentMapLoading" class="db-map-loading" role="status" aria-live="polite" aria-hidden="true">
          <span class="db-map-loading-dots" aria-hidden="true"><i></i><i></i><i></i></span>
          <span>단지 정보를 불러오는 중</span>
        </div>
        <div id="dbMapFilterPanel" class="db-map-filter-panel" aria-label="지도 필터">
          <div class="db-map-filter-header">
            <div><strong>단지 필터</strong><span id="dbMapFilterSummary">전체 등급</span></div>
            <button type="button" class="db-map-filter-close" onclick="closeDashboardMapFilterPanel()" aria-label="필터 닫기">×</button>
          </div>
          <div class="db-map-filter-group db-map-price-filter">
            <div class="db-map-price-filter-heading"><span>가격</span><strong id="dbMapMaxAveragePriceValue">전체</strong></div>
            <div class="db-map-filter-chips">
              ${DASHBOARD_MAP_PRICE_PRESETS.map(preset => `<button type="button" data-map-price-preset="${preset.eok}" class="db-map-filter-chip" onclick="setDashboardMapMaxPriceEok(${preset.eok})">${preset.label}</button>`).join('')}
            </div>
            <input id="dbMapMaxAveragePrice" class="db-map-price-range" type="range" min="0" max="42" step="1" value="42" oninput="setDashboardMapMaximumAveragePrice(this.value)" aria-label="최대 가격 직접 조절">
            <div class="db-map-price-filter-scale"><span style="left:0">1억</span><span style="left:43%">10억</span><span style="left:67%">30억</span><span id="dbMapMaxAveragePriceLimit" style="left:100%">전체</span></div>
            <p>이 가격 이하로 거래된 평형이 있는 단지만 보여줘요.</p>
          </div>
          <div class="db-map-filter-group">
            <span>입지 등급</span>
            <div class="db-map-filter-chips">
              ${DASHBOARD_MAP_GRADE_GROUPS.map(group => `<button type="button" data-map-grade-group="${group.key}" class="db-map-filter-chip is-selected" onclick="toggleDashboardMapGradeGroup('${group.key}')">${group.label}</button>`).join('')}
            </div>
          </div>
          <div class="db-map-filter-actions"><button type="button" class="db-map-filter-apply" onclick="applyDashboardMapFilterDraft()">적용하기</button><button type="button" class="db-map-filter-reset" onclick="resetDashboardMapFilters()">초기화</button></div>
        </div>
        <div id="dbMapSelectionSheet" class="db-map-selection-sheet" aria-live="polite"></div>
        <button id="dbMapGradeGuideButton" class="db-map-grade-guide-trigger" type="button" onclick="toggleDashboardMapGradeGuide()" aria-expanded="false">? 산정 안내</button>
        <aside id="dbMapGradeGuide" class="db-map-grade-guide" aria-label="입지 등급 산정 안내">
          <button type="button" class="db-map-grade-guide-close" onclick="closeDashboardMapGradeGuide()" aria-label="산정 안내 닫기">×</button>
          <strong>입지 등급 산정 안내</strong>
          <p>생활권, 교통·업무지구 접근성, 생활 인프라, 단지 규모와 가격 수준을 종합한 참고 지표예요.</p>
          <p>미래 교통 호재와 정비사업은 확정성 차이로 현재 등급에 제한적으로만 반영합니다.</p>
          <small>공공·실거래 데이터가 갱신되면 결과가 달라질 수 있으며, 산정 기준은 계속 고도화 중입니다. 투자·대출 판단의 단독 근거로 사용하지 마세요.</small>
        </aside>
      </div>
      <div class="db-placeholder" id="dbPlaceholder">
        시장 데이터를 준비하고 있어요
      </div>

      <div class="db-loading" id="dbLoading" style="display:none">
        <div class="db-loading-dot"></div>
      </div>

      <div id="dbAptSearchMount"></div>

      <div class="db-content" id="dbContent" style="display:none">
        <div class="db-facts" id="dbFacts"></div>
      </div>

      <div class="db-cta-wrap">
        <button class="db-cta" onclick="startCalculatorFlow()">내 조건으로 대출 알아보기 →</button>
      </div>
    </div>
  `;
  bindDashboardStickyShell();
  if (typeof renderDashboardAptSearchSection === 'function') renderDashboardAptSearchSection();
  initDashboardApartmentMap();

  if (!window.Chart) {
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js';
    document.head.appendChild(s);
  }

  const cached = getMarketBundleCache();
  if (cached) {
    hydrateMarketBundle(cached);
    aptTradeSummary = getAptTradesCache();
    showDashboardData();
    whenDashboardContentNear(() => preloadAptTrades().then(data => {
      aptTradeSummary = data;
      if (hasDashboardData()) showDashboardData();
    }).catch(() => {}));
  } else {
    updateQueryUi();
    whenDashboardContentNear(() => loadDashboardData());
  }
}

// ── 지역 선택 ─────────────────────────────────────────
function selectRegion(clsId, name) {
  selectedClsId = clsId;
  selectedName  = name;
  dashboardMapRegionFilter = name === '서울' ? 'seoul' : name === '경기' ? 'gyeonggi' : 'capital';

  document.querySelectorAll('.db-region-btn').forEach(btn => {
    const isActive = parseInt(btn.dataset.id) === clsId;
    btn.classList.toggle('active', isActive);
  });

  if (typeof renderDashboardAptSearchSection === 'function') renderDashboardAptSearchSection();
  if (dashboardApartmentMapState.items.length) renderDashboardApartmentMap(dashboardApartmentMapState.items);

  if (hasDashboardData()) {
    const swapId = ++regionSwapSeq;
    const currentStage = document.querySelector('#dbFacts .db-region-stage');

    if (!currentStage || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      pendingRegionStageEnter = true;
      showDashboardData();
      return;
    }

    currentStage.classList.remove('db-region-stage-enter');
    currentStage.classList.add('db-region-stage-exit');

    window.setTimeout(() => {
      if (swapId !== regionSwapSeq) return;
      pendingRegionStageEnter = true;
      showDashboardData();
    }, 180);
  }
}

// ── 조회 버튼 ─────────────────────────────────────────
function handleQuery() {
  if (hasDashboardData()) {
    showDashboardData();
    return;
  }
  loadDashboardData();
}

// ── 데이터 로드 ───────────────────────────────────────
async function loadDashboardData() {
  const loading     = document.getElementById('dbLoading');
  const content     = document.getElementById('dbContent');
  const placeholder = document.getElementById('dbPlaceholder');
  placeholder.style.display = 'none';
  renderLoadingSkeleton();
  loading.style.display = 'flex';
  content.style.display = 'none';

  const cached = getMarketBundleCache();
  if (cached) {
    hydrateMarketBundle(cached);
    showDashboardData();
    return;
  }

  try {
    const [bundle, aptTrades] = await Promise.all([
      preloadMarketBundle(),
      preloadAptTrades().catch(() => null),
    ]);
    hydrateMarketBundle(bundle);
    aptTradeSummary = aptTrades;

    showDashboardData();
  } catch (e) {
    loading.style.display = 'none';
    content.innerHTML = `<div class="db-error">데이터를 불러오지 못했어요.<br>${e.message}</div>`;
    content.style.display = 'block';
    updateQueryUi();
  }
}

// ── 지역 필터 ─────────────────────────────────────────
function filterByRegion(rows, clsId) {
  const clsIdStr = String(clsId);
  return rows
    .filter(r => String(r.CLS_ID) === clsIdStr)
    .sort((a, b) => a.WRTTIME_IDTFR_ID.localeCompare(b.WRTTIME_IDTFR_ID));
}

function parseNumericValue(value) {
  const num = parseFloat(value);
  return Number.isFinite(num) ? num : null;
}

function getRecentValidRows(rows, minValue = null) {
  if (!Array.isArray(rows)) return [];
  return rows.filter(row => {
    const value = parseNumericValue(row?.DTA_VAL);
    if (value === null) return false;
    return minValue === null ? true : value > minValue;
  });
}

// ── 전월 대비 등락률 계산 ────────────────────────────
function prevMonthStr(yyyymm) {
  const y = parseInt(yyyymm.slice(0, 4));
  const m = parseInt(yyyymm.slice(4, 6));
  return m === 1
    ? `${y - 1}12`
    : `${y}${String(m - 1).padStart(2, '0')}`;
}

function calcPriceChange(rows) {
  const validRows = getRecentValidRows(rows);
  if (validRows.length < 2) return null;
  const currRow = validRows[validRows.length - 1];
  const prevRow = validRows[validRows.length - 2];
  if (prevRow.WRTTIME_IDTFR_ID !== prevMonthStr(currRow.WRTTIME_IDTFR_ID)) return null;
  const prev = parseNumericValue(prevRow.DTA_VAL);
  const curr = parseNumericValue(currRow.DTA_VAL);
  if (prev === null || curr === null || prev === 0) return null;
  return (curr - prev) / prev * 100;
}

function filterTradeByRegion(rows, clsId) {
  const tradeClsId = String(TRADE_REGION_ID_MAP[clsId] || clsId);
  return rows
    .filter(r => String(r.CLS_ID) === tradeClsId && String(r.ITM_ID) === '100001')
    .sort((a, b) => a.WRTTIME_IDTFR_ID.localeCompare(b.WRTTIME_IDTFR_ID));
}

function filterJeonseSupplyByRegion(rows, clsId) {
  const supplyClsId = String(JEONSE_SUPPLY_REGION_ID_MAP[clsId] || clsId);
  return rows
    .filter(r => String(r.CLS_ID) === supplyClsId && String(r.ITM_ID) === '100001')
    .sort((a, b) => a.WRTTIME_IDTFR_ID.localeCompare(b.WRTTIME_IDTFR_ID));
}

function filterIndexByRegion(rows, clsId) {
  const indexClsId = String(INDEX_REGION_ID_MAP[clsId] || clsId);
  return rows
    .filter(r => String(r.CLS_ID) === indexClsId)
    .sort((a, b) => a.WRTTIME_IDTFR_ID.localeCompare(b.WRTTIME_IDTFR_ID));
}

function getLatestCommonMonthId(rowGroups) {
  const monthSets = rowGroups
    .map(rows => new Set(getRecentValidRows(rows).map(row => row.WRTTIME_IDTFR_ID)))
    .filter(set => set.size > 0);

  if (monthSets.length !== rowGroups.length) return null;

  const [firstSet, ...restSets] = monthSets;
  const commonMonths = [...firstSet]
    .filter(monthId => restSets.every(set => set.has(monthId)))
    .sort();

  return commonMonths[commonMonths.length - 1] || null;
}

function clampRowsToMonth(rows, monthId) {
  if (!monthId) return rows;
  return rows.filter(row => row.WRTTIME_IDTFR_ID <= monthId);
}

function calcTradeChange(rows) {
  if (rows.length < 2) return null;
  const currRow = rows[rows.length - 1];
  const prevRow = rows[rows.length - 2];
  if (prevRow.WRTTIME_IDTFR_ID !== prevMonthStr(currRow.WRTTIME_IDTFR_ID)) return null;
  const curr = parseNumericValue(currRow.DTA_VAL);
  const prev = parseNumericValue(prevRow.DTA_VAL);
  if (curr === null || prev === null || prev === 0) return null;
  return (curr - prev) / prev * 100;
}

function renderChangeTag(pct) {
  if (pct === null) return '';
  const abs = Math.abs(pct).toFixed(2);
  if (pct > 0)  return `<div class="db-change up">▲ ${abs}% 전월 대비</div>`;
  if (pct < 0)  return `<div class="db-change down">▼ ${abs}% 전월 대비</div>`;
  return `<div class="db-change flat">— 전월 동일</div>`;
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderStreamingWords(text, className, startDelay = 0) {
  const tokens = String(text).trim().split(/\s+/).filter(token => token.length > 0);
  let delay = startDelay;

  return `
    <span class="${className}" aria-label="${escapeHtml(text)}">
      ${tokens.map(token => {
        const html = `<span class="db-stream-word" style="--stream-delay:${delay}ms">${escapeHtml(token)}</span>`;
        delay += 38;
        return html;
      }).join('')}
    </span>
  `;
}

function buildSummaryReport({ selectedName, indexChange, aptTrade, priceChange, ratio }) {
  const medianChange = aptTrade?.signals?.medianChangePct;
  const countChange = aptTrade?.signals?.countChangePct;

  if (!aptTrade) {
    return `${selectedName}은 아직 실제 거래 데이터가 충분하지 않아 방향을 단정하기 어려운 구간입니다. 지금은 지역 평균 가격 흐름을 먼저 보고, 실제 거래 데이터가 쌓이면 체감 가격과 최근 거래 수를 함께 보는 편이 좋습니다.`;
  }

  if (Number.isFinite(medianChange) && Number.isFinite(countChange) && medianChange >= 1 && countChange >= 8) {
    return `${selectedName}은 실제 거래가 조금씩 살아나는 구간에 가깝습니다. 지역 평균 가격보다 실제 거래 체감 가격과 최근 거래 수가 같이 오르면 일부 호가가 아니라 매수 움직임이 붙는 신호로 볼 수 있습니다. 다만 단기 급등으로 보긴 이르니 거래가 많았던 단지 TOP5 흐름을 같이 확인하는 편이 안전합니다.`;
  }

  if (Number.isFinite(priceChange) && Number.isFinite(medianChange) && priceChange >= 0.2 && medianChange <= 0) {
    return `${selectedName}은 지역 분위기 가격은 버티지만 실제 거래 체감은 아직 강하지 않은 구간입니다. 이런 때는 시장 전체가 회복했다기보다 일부 높은 호가나 특정 거래 영향이 섞였을 가능성을 같이 봐야 합니다. 지금은 평균 가격보다 최근 실제 거래가 꾸준히 이어지는지 확인하는 편이 더 중요합니다.`;
  }

  if (Number.isFinite(countChange) && countChange <= -8 && Number.isFinite(indexChange) && indexChange >= 0) {
    return `${selectedName}은 가격은 크게 밀리지 않지만 거래가 줄어든 잠김 장세에 가깝습니다. 규제나 매물 부족 영향으로 거래가 적으면 한두 건 가격이 더 크게 보일 수 있습니다. 이런 구간에서는 가격 숫자보다 최근 거래 수와 거래가 많았던 단지 흐름을 함께 보는 게 더 현실적입니다.`;
  }

  if (Number.isFinite(indexChange) && indexChange <= -0.15 && (!Number.isFinite(countChange) || countChange <= 0)) {
    return `${selectedName}은 아직 적극적으로 매수세가 붙는 장이라기보다 관망 구간에 가깝습니다. 지역 평균 가격과 실제 거래 체감 가격이 함께 약하면 시장 체감도 완전히 살아났다고 보기 어렵습니다. 초보자라면 지금은 급하게 판단하기보다 최근 거래가 줄어드는지부터 보는 편이 좋습니다.`;
  }

  if (Number.isFinite(ratio) && ratio >= 60) {
    return `${selectedName}은 실거주 수요가 어느 정도 버티는 흐름으로 볼 수 있습니다. 매매 대비 전세 비율이 높으면 시장이 급하게 흔들릴 가능성이 상대적으로 낮아질 수 있습니다. 다만 이것만으로 상승장이라고 보긴 어렵기 때문에 지역 평균 가격과 실제 거래 체감 가격을 같이 보는 편이 맞습니다.`;
  }

  return `${selectedName}은 지금 한쪽으로 강하게 움직인다기보다 방향을 확인하는 구간입니다. 지역 평균 가격은 시장 분위기를, 실제 거래 체감 가격은 최근 거래 감각을 보여주기 때문에 두 값이 같은 방향인지 같이 봐야 해석이 쉬워집니다. 초보자라면 지금은 거래가 많았던 단지 TOP5에서 실제 가격 흐름이 이어지는지 보는 편이 좋습니다.`;
}

function buildNationalPositionLine({ selectedName, selectedClsId, nationalIndexChange, regionalGap, nationalPriceGap }) {
  if (selectedClsId === 500001) {
    return `전국 시장 흐름 기준 · 최근 가격 변화 ${Number.isFinite(nationalIndexChange) ? formatSignedPct(nationalIndexChange, 2) : '확인 중'}`;
  }

  if (!Number.isFinite(regionalGap)) {
    return `${selectedName} · 전국과 비교할 데이터 준비 중`;
  }

  let position = '전국과 비슷한 흐름';
  if (regionalGap >= 0.08) position = '전국보다 강한 흐름';
  else if (regionalGap <= -0.08) position = '전국보다 약한 흐름';

  const gapText = `최근 가격 변화 ${regionalGap > 0 ? '+' : regionalGap < 0 ? '' : '±'}${Math.abs(regionalGap).toFixed(2)}%p`;
  const priceText = Number.isFinite(nationalPriceGap)
    ? `전국 평균 가격 대비 ${nationalPriceGap > 0 ? '+' : nationalPriceGap < 0 ? '' : '±'}${Math.abs(nationalPriceGap).toFixed(1)}%`
    : '전국 평균 가격 비교 중';

  return `${selectedName} · ${position} · ${gapText} · ${priceText}`;
}

function formatTradePrice(value) {
  const price = Number(value);
  if (!Number.isFinite(price)) return '—';
  const eok = Math.floor(price / 10000);
  const man = price % 10000;
  if (eok > 0 && man > 0) return `${eok}억 ${man.toLocaleString()}만원`;
  if (eok > 0) return `${eok}억원`;
  return `${price.toLocaleString()}만원`;
}

function formatTradeMonth(month) {
  if (!month || String(month).length !== 6) return '';
  return `${String(month).slice(0, 4)}.${String(month).slice(4, 6)}`;
}

function formatTradeMonthFromDate(dateText) {
  const raw = String(dateText || '').trim();
  if (!raw) return '';
  const match = raw.match(/^(\d{4})-(\d{2})-/);
  if (!match) return '';
  return `${match[1]}.${match[2]}`;
}

function formatAreaToPyeong(area) {
  const numeric = Number(area);
  if (!Number.isFinite(numeric) || numeric <= 0) return '';
  return `${(numeric / 3.3058).toFixed(1)}평`;
}

function formatSignedPct(value, digits = 1) {
  if (!Number.isFinite(value)) return '—';
  const abs = Math.abs(value).toFixed(digits);
  if (value > 0) return `▲${abs}%`;
  if (value < 0) return `▼${abs}%`;
  return '±0%';
}

function signalClass(value) {
  if (!Number.isFinite(value)) return 'flat';
  if (value > 0) return 'up';
  if (value < 0) return 'down';
  return 'flat';
}

function getMarketFlowMeta(indexChange) {
  if (!Number.isFinite(indexChange)) {
    return { tone: '흐름 확인 중', state: 'idle' };
  }

  if (indexChange >= 0.35) {
    return { tone: '강한 상승', state: 'strong-up' };
  }

  if (indexChange >= 0.15) {
    return { tone: '상승 흐름', state: 'up' };
  }

  if (indexChange <= -0.35) {
    return { tone: '강한 하락', state: 'strong-down' };
  }

  if (indexChange <= -0.15) {
    return { tone: '하락 흐름', state: 'down' };
  }

  return { tone: '보합 흐름', state: 'flat' };
}

function getSelectedDealCity(regionId, aptTrade) {
  const scopes = Array.isArray(aptTrade?.cityScopes) ? aptTrade.cityScopes : [];
  if (!scopes.length) return 'all';
  const current = selectedDealCityByRegion[regionId] || scopes[0]?.name || 'all';
  return scopes.some(scope => scope.name === current) ? current : (scopes[0]?.name || 'all');
}

function centerActiveDealScopeTab(behavior = 'auto') {
  const tabRow = document.querySelector('#dbTopDealsCard .db-deal-scope-tabs');
  const activeTab = tabRow?.querySelector('.db-deal-scope-tab.active');
  if (!tabRow || !activeTab) return;

  const targetLeft = activeTab.offsetLeft - ((tabRow.clientWidth - activeTab.offsetWidth) / 2);
  const maxScrollLeft = Math.max(0, tabRow.scrollWidth - tabRow.clientWidth);
  const nextScrollLeft = Math.min(Math.max(0, targetLeft), maxScrollLeft);
  tabRow.scrollTo({ left: nextScrollLeft, behavior });
}

function syncActiveDealScopeTab({ previousScrollLeft = 0, smooth = false } = {}) {
  const tabRow = document.querySelector('#dbTopDealsCard .db-deal-scope-tabs');
  const activeTab = tabRow?.querySelector('.db-deal-scope-tab.active');
  if (!tabRow || !activeTab) return;

  tabRow.scrollLeft = previousScrollLeft;
  const viewportLeft = tabRow.scrollLeft;
  const viewportRight = viewportLeft + tabRow.clientWidth;
  const tabLeft = activeTab.offsetLeft;
  const tabRight = tabLeft + activeTab.offsetWidth;
  const edgePadding = 20;
  const minVisibleLeft = viewportLeft + edgePadding;
  const maxVisibleRight = viewportRight - edgePadding;
  let nextScrollLeft = null;

  if (tabLeft < minVisibleLeft) {
    nextScrollLeft = Math.max(0, tabLeft - edgePadding);
  } else if (tabRight > maxVisibleRight) {
    nextScrollLeft = Math.max(0, tabRight - tabRow.clientWidth + edgePadding);
  }

  if (nextScrollLeft !== null) {
    const maxScrollLeft = Math.max(0, tabRow.scrollWidth - tabRow.clientWidth);
    requestAnimationFrame(() => {
      tabRow.scrollTo({
        left: Math.min(nextScrollLeft, maxScrollLeft),
        behavior: smooth ? 'smooth' : 'auto',
      });
    });
  }
}

function setDealCity(regionId, cityName) {
  selectedDealCityByRegion[regionId] = cityName;
  const aptTrade = aptTradeSummary?.sido?.[String(regionId)] || null;
  const target = document.getElementById('dbTopDealsCard');
  const previousScrollLeft = target?.querySelector('.db-deal-scope-tabs')?.scrollLeft || 0;
  if (!target) {
    renderFacts();
    return;
  }
  const swapId = ++dealCitySwapSeq;
  target.querySelectorAll('.db-deal-list-card').forEach((card, index) => {
    card.style.setProperty('--deal-exit-delay', `${index * 24}ms`);
    card.classList.remove('db-deal-list-card-enter');
    card.classList.add('db-deal-list-card-exit');
  });

  window.setTimeout(() => {
    if (swapId !== dealCitySwapSeq) return;
    const liveTarget = document.getElementById('dbTopDealsCard');
    if (!liveTarget) return;
    liveTarget.outerHTML = renderTopDealsCard({ regionId, aptTrade });
    syncActiveDealScopeTab({ previousScrollLeft, smooth: true });
    const selectedDealCity = getSelectedDealCity(regionId, aptTrade);
    const activeScope = selectedDealCity === 'all'
      ? null
      : (Array.isArray(aptTrade?.cityScopes) ? aptTrade.cityScopes.find(scope => scope.name === selectedDealCity) || null : null);
    const leadComplex = Array.isArray(activeScope?.popularComplexes) && activeScope.popularComplexes.length
      ? activeScope.popularComplexes[0]
      : Array.isArray(aptTrade?.popularComplexes) ? aptTrade.popularComplexes[0] : null;
    hydrateTopComplexInsight({ aptTrade, complex: leadComplex || null, allowNetwork: true });
  }, 180);
}

function renderTopDealsCard({ regionId, aptTrade }) {
  if (!aptTrade) {
    return `
      <div class="db-actual-card db-actual-card--empty" id="dbTopDealsCard">
        <div class="db-fact-label">거래 많은 단지 TOP5</div>
        <div class="db-actual-empty">거래 많은 단지 데이터가 아직 없어요.</div>
      </div>
    `;
  }

  const selectedDealCity = getSelectedDealCity(regionId, aptTrade);
  const cityScopes = Array.isArray(aptTrade.cityScopes) ? aptTrade.cityScopes : [];
  const activeScope = selectedDealCity === 'all'
    ? null
    : cityScopes.find(scope => scope.name === selectedDealCity) || null;
  const popularComplexes = Array.isArray(activeScope?.popularComplexes)
    ? activeScope.popularComplexes.slice(0, 5)
    : Array.isArray(aptTrade.popularComplexes)
      ? aptTrade.popularComplexes.slice(0, 5)
      : [];
  const leadComplex = popularComplexes[0] || null;
  const scopeTabs = cityScopes.map(scope => ({ name: scope.name, label: scope.name }));
  const showCityTabs = regionId !== 500001 && scopeTabs.length > 0;
  const scopeTitle = selectedDealCity === 'all' ? selectedName : selectedDealCity;
  const latestTradeMonth = formatTradeMonthFromDate(aptTrade.latestDealDate)
    || aptTrade.latestDealMonth
    || aptTrade.summaryMonth
    || aptTrade.meta?.summaryMonth
    || '';

  return `
    <div class="db-actual-card db-actual-card--deals" id="dbTopDealsCard">
      <div class="db-deal-hero">
        <div class="db-fact-label">거래 많은 단지 TOP5 · ${formatTradeMonth(latestTradeMonth) || latestTradeMonth}</div>
        ${showCityTabs ? `
        <div class="db-deal-scope-tabs">
          ${scopeTabs.map(tab => `
            <button
              class="db-deal-scope-tab${selectedDealCity === tab.name ? ' active' : ''}"
              type="button"
              onclick="setDealCity(${regionId}, '${tab.name}')"
            >${tab.label}</button>
          `).join('')}
        </div>` : `<strong class="db-deal-hero-title">${escapeHtml(scopeTitle)}</strong>`}
        <p class="db-deal-hero-desc">최근 거래가 몰린 단지를 먼저 보면 실거래 흐름이 더 빨리 읽힙니다.</p>
      </div>
      <div class="db-deal-table-wrap">
        ${popularComplexes.length ? `
          <div class="db-deal-list-cards">
            ${popularComplexes.map((complex, index) => `
              <article class="db-deal-list-card db-deal-list-card-enter" style="--deal-enter-delay:${index * 48}ms">
                <div class="db-deal-list-top">
                  <span class="db-deal-rank">TOP ${index + 1}</span>
                  <span class="db-deal-count">${Number(complex.tradeCount || 0).toLocaleString()}건</span>
                </div>
                <div class="db-deal-list-copy">
                  <strong>${escapeHtml(complex.aptName || '단지명 없음')}</strong>
                </div>
                <div class="db-deal-price">${complex.latestTradePrice ? formatTradePrice(complex.latestTradePrice) : '—'}</div>
                <div class="db-deal-meta">
                  <span>${escapeHtml([complex.sigunguName, complex.umdName].filter(Boolean).join(' ')) || '지역 정보 없음'}</span>
                  <span>${complex.latestTradeArea ? escapeHtml(formatAreaToPyeong(complex.latestTradeArea)) : '면적 정보 없음'}</span>
                </div>
                <div class="db-deal-date">${complex.latestDealDate ? escapeHtml(complex.latestDealDate) : '최근 거래일 없음'}</div>
                ${index === 0 ? `
                  <div class="db-deal-insight db-deal-insight--inline" id="dbTopComplexInsight">
                    <div class="db-deal-insight-loading">입지와 거래 해석을 준비하는 중…</div>
                  </div>
                ` : ''}
              </article>
            `).join('')}
          </div>
        ` : '<div class="db-actual-empty">거래 많은 단지 데이터가 아직 없어요.</div>'}
      </div>
    </div>
  `;
}

function renderAptTradeCards({
  regionId,
  aptTrade,
  selectedName,
  marketTone,
  marketState,
  marketMonth,
  summaryReport,
  latestPrice,
  latestJeonse,
  priceChange,
  jeonseChange,
  ratio,
  ratioChange,
  latestJeonseSupply,
  jeonseSupplyChange,
}) {
  if (!aptTrade) {
    return `
      <div class="db-actual-card db-actual-card--empty">
        <div class="db-fact-label">국토부 실거래</div>
        <div class="db-actual-empty">실거래 요약 데이터 준비 중</div>
      </div>
    `;
  }

  const countChange = aptTrade.signals?.countChangePct;
  const medianChange = aptTrade.signals?.medianChangePct;
  const latestTradeMonth = formatTradeMonthFromDate(aptTrade.latestDealDate)
    || aptTrade.latestDealMonth
    || aptTrade.summaryMonth
    || aptTrade.meta?.summaryMonth
    || '';

  return `
    <div class="db-actual-grid">
      <div class="db-actual-card db-actual-card--market db-market-state--${escapeHtml(marketState)}">
        <div class="db-actual-data-head">최근 실제 거래 흐름 · ${formatTradeMonth(latestTradeMonth) || latestTradeMonth}</div>
        <div class="db-actual-main">
          <div class="db-actual-chip">
            <span class="db-actual-k">지역 평균 가격</span>
            <strong>${formatPrice(latestPrice)}</strong>
            <em class="${signalClass(priceChange)}">${formatSignedPct(priceChange, 2)} 지난달보다</em>
          </div>
          <div class="db-actual-chip">
            <span class="db-actual-k">실거래 체감 가격</span>
            <strong>${formatTradePrice(aptTrade.medianPrice)}</strong>
            <em class="${signalClass(medianChange)}">${formatSignedPct(medianChange)} 지난달보다</em>
          </div>
          <div class="db-actual-chip">
            <span class="db-actual-k">지역 평균 전세 가격</span>
            <strong>${formatPrice(latestJeonse)}</strong>
            <em class="${signalClass(jeonseChange)}">${formatSignedPct(jeonseChange, 2)} 지난달보다</em>
          </div>
          <div class="db-actual-chip">
            <span class="db-actual-k">최근 거래 수</span>
            <strong>${Number(aptTrade.tradeCount || 0).toLocaleString()}건</strong>
            <em class="${signalClass(countChange)}">${formatSignedPct(countChange)} 지난달보다</em>
          </div>
          <div class="db-actual-chip">
            <span class="db-actual-inline-label">매매 대비 전세 비율</span>
            <strong>${ratio !== null ? `${ratio.toFixed(1)}%` : '—'}</strong>
            ${ratioChange !== null ? `<em class="${signalClass(ratioChange)}">${ratioChange > 0 ? '▲' : ratioChange < 0 ? '▼' : '—'} ${Math.abs(ratioChange).toFixed(1)}%p</em>` : ''}
          </div>
          <div class="db-actual-chip">
            <span class="db-actual-inline-label">전세 수요 분위기</span>
            <strong>${latestJeonseSupply !== null ? latestJeonseSupply.toFixed(1) : '—'}</strong>
            ${jeonseSupplyChange !== null ? `<em class="${signalClass(jeonseSupplyChange)}">${formatSignedPct(jeonseSupplyChange, 2)}</em>` : ''}
          </div>
        </div>
        <div class="db-actual-sub">
          가장 최근 거래일 ${aptTrade.latestDealDate || '—'} · 최근 ${aptTrade.totalTradeCount?.toLocaleString?.() || 0}건 기준
        </div>
        <div class="db-actual-data-head">평균 가격 흐름 · ${selectedName}</div>
        <div
          class="db-chart-wrap db-chart-wrap--market"
          data-buy-value="${escapeHtml(formatPrice(latestPrice))}"
          data-buy-change="${Number.isFinite(priceChange) ? priceChange.toFixed(2) : ''}"
          data-jeonse-value="${escapeHtml(formatPrice(latestJeonse))}"
          data-jeonse-change="${Number.isFinite(jeonseChange) ? jeonseChange.toFixed(2) : ''}"
        >
          <div class="db-chart-copy db-chart-copy--market">
            <div class="db-chart-stat">
              <strong id="dbChartStatValue">${formatPrice(latestPrice)}</strong>
              <em id="dbChartStatChange" class="${signalClass(priceChange)}">${formatSignedPct(priceChange, 2)}</em>
            </div>
            <div class="db-chart-label-lite" id="dbChartStatLabel">평균 매매 가격 흐름 →</div>
          </div>
          <div class="db-chart-top">
            <div class="db-chart-tabs">
              <button class="db-chart-tab active" onclick="switchChartMode('buy', this)">매매</button>
              <button class="db-chart-tab" onclick="switchChartMode('jeonse', this)">전세</button>
            </div>
          </div>
          <div class="db-chart-canvas-shell">
            <canvas id="dbChart"></canvas>
          </div>
        </div>
      </div>
      ${renderTopDealsCard({ regionId, aptTrade })}
    </div>
  `;
}

// ── 팩트 카드 렌더 ───────────────────────────────────
function renderFacts() {
  const facts = document.getElementById('dbFacts');
  if (!facts || !allPriceData) return;

  const priceRows       = filterByRegion(allPriceData,  selectedClsId);
  const jeonseRows      = filterByRegion(allJeonseData, selectedClsId);
  const marketIndexRows = filterIndexByRegion(allIndexData, selectedClsId);
  const tradeRows       = filterTradeByRegion(allTradeData, selectedClsId);
  const jeonseSupplyRows = filterJeonseSupplyByRegion(allJeonseSupplyData, selectedClsId);
  const latestCommonMonthId = getLatestCommonMonthId([
    priceRows,
    jeonseRows,
    tradeRows,
    jeonseSupplyRows,
  ]);
  const priceRowsForDisplay = clampRowsToMonth(priceRows, latestCommonMonthId);
  const jeonseRowsForDisplay = clampRowsToMonth(jeonseRows, latestCommonMonthId);
  const tradeRowsForDisplay = clampRowsToMonth(tradeRows, latestCommonMonthId);
  const jeonseSupplyRowsForDisplay = clampRowsToMonth(jeonseSupplyRows, latestCommonMonthId);
  const validPriceRows  = getRecentValidRows(priceRowsForDisplay, 0);
  const validJeonseRows = getRecentValidRows(jeonseRowsForDisplay, 0);

  const latestPrice  = validPriceRows.length  ? validPriceRows[validPriceRows.length - 1].DTA_VAL   : null;
  const latestJeonse = validJeonseRows.length ? validJeonseRows[validJeonseRows.length - 1].DTA_VAL : null;
  const latestJeonseSupply = jeonseSupplyRowsForDisplay.length
    ? parseNumericValue(jeonseSupplyRowsForDisplay[jeonseSupplyRowsForDisplay.length - 1].DTA_VAL)
    : null;

  const priceChange  = calcPriceChange(priceRowsForDisplay);
  const jeonseChange = calcPriceChange(jeonseRowsForDisplay);
  const indexChange  = calcPriceChange(marketIndexRows);
  const jeonseSupplyChange = calcPriceChange(jeonseSupplyRowsForDisplay);
  const marketMonth = marketIndexRows.length
    ? marketIndexRows[marketIndexRows.length - 1].WRTTIME_DESC
    : '';

  // 전국 가격변동률 (선택 지역이 전국이 아닐 때 비교용)
  const nationalIndexRows   = filterIndexByRegion(allIndexData, 500001);
  const nationalIndexChange = calcPriceChange(nationalIndexRows);
  const nationalPriceRows   = filterByRegion(allPriceData, 500001);
  const validNationalPriceRows = getRecentValidRows(nationalPriceRows, 0);

  // 전세가율
  const currP    = parseNumericValue(latestPrice);
  const currJ    = parseNumericValue(latestJeonse);
  const ratio    = (currP && currJ) ? currJ / currP * 100 : null;
  const prevP    = validPriceRows.length  >= 2 ? parseNumericValue(validPriceRows[validPriceRows.length - 2].DTA_VAL)   : null;
  const prevJ    = validJeonseRows.length >= 2 ? parseNumericValue(validJeonseRows[validJeonseRows.length - 2].DTA_VAL) : null;
  const prevRatio   = (prevP && prevJ) ? prevJ / prevP * 100 : null;
  const ratioChange = (ratio !== null && prevRatio !== null) ? ratio - prevRatio : null;

  const latestMonth = validPriceRows.length
    ? validPriceRows[validPriceRows.length - 1].WRTTIME_DESC
    : '';
  const regionalGap = (indexChange !== null && nationalIndexChange !== null)
    ? indexChange - nationalIndexChange
    : null;
  const latestNationalPrice = validNationalPriceRows.length
    ? parseNumericValue(validNationalPriceRows[validNationalPriceRows.length - 1].DTA_VAL)
    : null;
  const nationalPriceGap = (currP !== null && latestNationalPrice !== null && latestNationalPrice !== 0)
    ? ((currP - latestNationalPrice) / latestNationalPrice) * 100
    : null;
  const fmtPct = (v, digits = 2) => {
    if (v === null || v === undefined) return '—';
    const abs = Math.abs(v).toFixed(digits);
    if (v > 0)  return `▲${abs}%`;
    if (v < 0)  return `▼${abs}%`;
    return `±0%`;
  };

  const aptTrade = aptTradeSummary?.sido?.[String(selectedClsId)] || null;
  const summaryReport = buildSummaryReport({
    selectedName,
    indexChange,
    aptTrade,
    priceChange,
    ratio,
  });
  const marketFlow = getMarketFlowMeta(indexChange);
  const marketTone = marketFlow.tone;
  const marketState = marketFlow.state;
  const aptTradeHtml = renderAptTradeCards({
    regionId: selectedClsId,
    aptTrade,
    selectedName,
    marketTone,
    marketState,
    marketMonth,
    summaryReport,
    latestPrice,
    latestJeonse,
    priceChange,
    jeonseChange,
    ratio,
    ratioChange,
    latestJeonseSupply,
    jeonseSupplyChange,
  });
  const stageClass = pendingRegionStageEnter ? ' db-region-stage-enter' : '';
  pendingRegionStageEnter = false;

  facts.innerHTML = `
    <div class="db-region-stage${stageClass}">
    <div class="db-facts-grid">
      ${aptTradeHtml}

    </div>
    </div>
  `;
  syncActiveDealScopeTab();
  const selectedDealCity = getSelectedDealCity(selectedClsId, aptTrade);
  const activeScope = selectedDealCity === 'all'
    ? null
    : (Array.isArray(aptTrade?.cityScopes) ? aptTrade.cityScopes.find(scope => scope.name === selectedDealCity) || null : null);
  const leadComplex = Array.isArray(activeScope?.popularComplexes) && activeScope.popularComplexes.length
    ? activeScope.popularComplexes[0]
    : Array.isArray(aptTrade?.popularComplexes) ? aptTrade.popularComplexes[0] : null;
  hydrateTopComplexInsight({ aptTrade, complex: leadComplex || null, allowNetwork: true });
}

// ── 차트 모드/기간 전환 ──────────────────────────────
function switchChartMode(mode, btn) {
  chartMode = mode;
  document.querySelectorAll('.db-chart-tab').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  syncChartSummary();
  renderChart();
}

function getCurrentChartSeries() {
  const sourceRows = chartMode === 'buy' ? allPriceData : allJeonseData;
  if (!sourceRows) return { rows: [], labels: [], values: [] };

  const rows = filterByRegion(sourceRows, selectedClsId)
    .filter(r => r.DTA_VAL !== null)
    .slice(-chartPeriod);
  const labels = rows.map(r => r.WRTTIME_DESC.replace('년 ', '.').replace('월', ''));
  const values = rows.map(r => Math.round(r.DTA_VAL * 3.3058));
  return { rows, labels, values };
}

function syncChartSummary() {
  const valueEl = document.getElementById('dbChartStatValue');
  const changeEl = document.getElementById('dbChartStatChange');
  const labelEl = document.getElementById('dbChartStatLabel');
  if (!valueEl || !changeEl || !labelEl) return;

  const { rows } = getCurrentChartSeries();
  const latestRow = rows.length ? rows[rows.length - 1] : null;
  const firstRow = rows.length ? rows[0] : null;
  const latestValue = latestRow ? parseNumericValue(latestRow.DTA_VAL) : null;
  const firstValue = firstRow ? parseNumericValue(firstRow.DTA_VAL) : null;
  const averageValue = rows.length
    ? rows.reduce((sum, row) => sum + parseNumericValue(row.DTA_VAL || 0), 0) / rows.length
    : null;
  const change = Number.isFinite(latestValue) && Number.isFinite(firstValue) && firstValue !== 0
    ? ((latestValue - firstValue) / firstValue) * 100
    : null;
  const periodLabel = chartPeriod === 12 ? '1년' : `${chartPeriod}개월`;
  const rangeLabel = rows.length >= 2
    ? `${rows[0].WRTTIME_DESC} → ${rows[rows.length - 1].WRTTIME_DESC}`
    : '최근 기준';

  valueEl.textContent = formatPrice(averageValue);
  changeEl.textContent = Number.isFinite(change) ? formatSignedPct(change, 2) : '—';
  changeEl.className = signalClass(change);
  labelEl.textContent = `${periodLabel} ${chartMode === 'buy' ? '평균 매매 가격' : '평균 전세 가격'} · ${rangeLabel}`;
}

// ── 차트 렌더 ────────────────────────────────────────
function renderChart() {
  const ctx = document.getElementById('dbChart');
  if (!ctx || !window.Chart) { setTimeout(renderChart, 300); return; }
  syncChartSummary();
  const { labels, values } = getCurrentChartSeries();
  if (!labels.length) return;

  const color = chartMode === 'buy' ? '#66b8ff' : '#62e2a2';
  const transparentColor = chartMode === 'buy' ? 'rgba(102,184,255,0)' : 'rgba(98,226,162,0)';
  const fillColor = chartMode === 'buy' ? '102,184,255' : '98,226,162';

  if (chart) { chart.destroy(); chart = null; }

  chart = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [{
        data: values,
        borderColor: color,
        backgroundColor: context => {
          const chartArea = context.chart.chartArea;
          if (!chartArea) return `rgba(${fillColor},0.08)`;
          const gradient = context.chart.ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
          gradient.addColorStop(0, `rgba(${fillColor},0.16)`);
          gradient.addColorStop(0.72, `rgba(${fillColor},0.05)`);
          gradient.addColorStop(1, `rgba(${fillColor},0)`);
          return gradient;
        },
        borderWidth: 2.4,
        borderCapStyle: 'round',
        borderJoinStyle: 'round',
        pointRadius: chartPeriod <= 6 ? 2.5 : 2,
        pointHoverRadius: 4,
        pointHitRadius: 16,
        pointBorderWidth: 0,
        pointBackgroundColor: color,
        fill: true,
        tension: 0.36,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          displayColors: false,
          backgroundColor: 'rgba(9,13,22,0.94)',
          borderColor: 'rgba(255,255,255,0.08)',
          borderWidth: 1,
          padding: 10,
          titleFont: {
            family: "'Pretendard Variable', -apple-system, BlinkMacSystemFont, sans-serif",
            size: 11,
            weight: '700',
          },
          titleColor: 'rgba(238,246,255,0.98)',
          bodyFont: {
            family: "'Pretendard Variable', -apple-system, BlinkMacSystemFont, sans-serif",
            size: 11,
            weight: '700',
          },
          bodyColor: 'rgba(238,246,255,0.96)',
          bodySpacing: 4,
          caretSize: 6,
          cornerRadius: 10,
          callbacks: {
            title: items => items[0]?.label || '',
            label: ctx => `평당 평균가 ${ctx.parsed.y.toLocaleString()}만원`
          }
        }
      },
      interaction: {
        mode: 'index',
        intersect: false,
      },
      layout: {
        padding: {
          left: 2,
          right: 2,
          top: 2,
          bottom: 2,
        }
      },
      scales: {
        x: {
          display: true,
          ticks: {
            color: 'rgba(220,229,244,0.46)',
            font: {
              family: "'Pretendard Variable', -apple-system, BlinkMacSystemFont, sans-serif",
              size: 10,
              weight: '600',
            },
            maxTicksLimit: Math.min(chartPeriod, 4),
          },
          grid: {
            display: false,
          },
          border: { display: false },
        },
        y: {
          display: true,
          position: 'right',
          ticks: {
            color: 'rgba(220,229,244,0.42)',
            font: {
              family: "'Pretendard Variable', -apple-system, BlinkMacSystemFont, sans-serif",
              size: 10,
              weight: '600',
            },
            maxTicksLimit: 4,
            padding: 8,
            callback: value => `${Number(value).toLocaleString()}만`,
          },
          grid: {
            color: 'rgba(255,255,255,0.05)',
            drawTicks: false,
          },
          border: { display: false },
        }
      }
    }
  });
}

// ── 유틸 ─────────────────────────────────────────────
function formatPrice(val) {
  if (!val || isNaN(val)) return '—';
  // 만원/㎡ × 25평(=82.6㎡) → 총액 만원
  const total = Math.round(val * 82.6 / 10000); // 억 단위
  const 억 = Math.floor(total);
  const 천 = Math.round((total - 억) * 10) / 10;
  if (억 > 0 && 천 > 0) return `약 ${억}억 ${Math.round(천 * 1000).toLocaleString()}만원`;
  if (억 > 0) return `약 ${억}억원`;
  return `약 ${Math.round(val * 82.6).toLocaleString()}만원`;
}

function isPaywallUnlocked() {
  if (window.PaywallController?.isUnlocked) return window.PaywallController.isUnlocked();
  return localStorage.getItem('authVerified') === '1'
    || localStorage.getItem('paywallUnlocked') === '1';
}

function showEntryToast() {
  const toast = document.getElementById('entryToast');
  if (!toast) return;
  if (isPaywallUnlocked()) {
    window.clearTimeout(showEntryToast._timer);
    window.clearTimeout(showEntryToast._exitTimer);
    toast.classList.remove('show', 'is-hiding');
    return;
  }
  initEntryToastLottie();
  window.clearTimeout(showEntryToast._timer);
  window.clearTimeout(showEntryToast._exitTimer);
  toast.classList.remove('is-hiding');
  toast.classList.add('show');
  showEntryToast._timer = window.setTimeout(() => {
    toast.classList.add('is-hiding');
    toast.classList.remove('show');
    showEntryToast._exitTimer = window.setTimeout(() => {
      toast.classList.remove('is-hiding');
    }, 260);
  }, 3800);
}

function initEntryToastLottie() {
  const target = document.getElementById('entryToastLottie');
  if (!target || target.dataset.lottieReady === '1' || typeof window.lottie?.loadAnimation !== 'function') return;
  target.dataset.lottieReady = '1';
  window.lottie.loadAnimation({
    container: target,
    renderer: 'svg',
    loop: true,
    autoplay: true,
    path: '/data/sparkles-loop-loader.json',
    rendererSettings: {
      preserveAspectRatio: 'xMidYMid meet',
    },
  });
}

// ── 진입점 ───────────────────────────────────────────
(function() {
  const cachedBundle = getMarketBundleCache();
  if (cachedBundle) renderCalculatorMarquee(cachedBundle, getAptTradesCache());

  const pwScreen = document.getElementById('pwScreen');
  if (pwScreen) pwScreen.style.display = 'none';
  if (isPaywallUnlocked()) {
    startCalculatorFlow();
  } else {
    enterAsGuest();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', showEntryToast, { once: true });
  } else {
    showEntryToast();
  }
  preloadMarketBundle().catch(() => {});
})();
