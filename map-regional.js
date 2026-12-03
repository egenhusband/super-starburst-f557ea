/**
 * 지방(서울·경기 밖) 단지 지도 데이터
 * - data/apt-map-regional/index.json 에 시·도별 범위가 있고,
 *   지도 화면이 그 범위에 닿을 때만 해당 시·도 파일을 내려받는다.
 * - 입지 등급은 없다(isRegional). 가격·평형별 정책대출만 보여준다.
 */
const MAP_REGIONAL_INDEX_URL = '/data/apt-map-regional/index.json';
const MAP_REGIONAL_MAX_LEVEL = 12; // 이보다 멀리 보면(전국 화면) 새로 불러오지 않는다
const MAP_REGIONAL_METRO = new Set(['incheon', 'busan', 'daegu', 'gwangju', 'daejeon', 'ulsan', 'sejong']);
const mapRegionalState = { manifest: null, manifestPromise: null, loaded: new Set(), loading: new Map() };

function loadMapRegionalManifest() {
  if (mapRegionalState.manifest) return Promise.resolve(mapRegionalState.manifest);
  if (!mapRegionalState.manifestPromise) {
    mapRegionalState.manifestPromise = fetch(MAP_REGIONAL_INDEX_URL, { cache: 'no-cache' })
      .then(res => (res.ok ? res.json() : { regions: [] }))
      .catch(() => ({ regions: [] }))
      .then(payload => {
        mapRegionalState.manifest = Array.isArray(payload?.regions) ? payload : { regions: [] };
        return mapRegionalState.manifest;
      });
  }
  return mapRegionalState.manifestPromise;
}

function toMapRegionalItem(raw, region) {
  return {
    ...raw,
    id: `r:${raw.kaptCode}`,
    kaptCode: raw.kaptCode,
    regionKey: region.key,
    regionLabel: region.label,
    capitalArea: Boolean(region.capitalArea),
    isRegional: true,
    grade: null,
    gradeWithheld: false,
    displayScore: null,
    displayLocation: [region.label, raw.sigunguName, raw.umdName].filter(Boolean).join(' '),
    location: { lat: Number(raw.lat), lng: Number(raw.lng) },
  };
}

function loadMapRegionalRegion(region) {
  if (mapRegionalState.loaded.has(region.key)) return Promise.resolve([]);
  if (mapRegionalState.loading.has(region.key)) return mapRegionalState.loading.get(region.key);
  const promise = fetch(`/data/apt-map-regional/${region.file}?v=${encodeURIComponent(mapRegionalState.manifest?.meta?.generatedAt || '')}`, { cache: 'no-cache' })
    .then(res => (res.ok ? res.json() : { items: [] }))
    .then(payload => {
      mapRegionalState.loaded.add(region.key);
      return (payload.items || []).map(raw => toMapRegionalItem(raw, region));
    })
    .catch(() => [])
    .finally(() => mapRegionalState.loading.delete(region.key));
  mapRegionalState.loading.set(region.key, promise);
  return promise;
}

function mapRegionalBoundsIntersect(bbox, sw, ne) {
  const [minLng, minLat, maxLng, maxLat] = bbox;
  return !(maxLng < sw.getLng() || minLng > ne.getLng() || maxLat < sw.getLat() || minLat > ne.getLat());
}

function mergeMapRegionalItems(items) {
  if (!items.length || typeof dashboardApartmentMapState === 'undefined') return;
  const state = dashboardApartmentMapState;
  const seen = new Set((state.items || []).map(item => item.id || item.kaptCode));
  const fresh = items.filter(item => !seen.has(item.id));
  if (!fresh.length) return;
  state.items = (state.items || []).concat(fresh);
  if (typeof renderDashboardMapOverlays === 'function' && state.map) {
    renderDashboardMapOverlays(getDashboardMapVisibleItems(getDashboardMapScopedItems()));
  }
}

// 지도 화면이 닿은 시·도 파일을 불러온다 (renderDashboardMapOverlays 끝에서 호출)
function ensureMapRegionalForMap(map) {
  if (!map || typeof getDashboardMapRegionKey === 'function' && getDashboardMapRegionKey() !== 'capital') return;
  if (Number(map.getLevel()) > MAP_REGIONAL_MAX_LEVEL) {
    // 전국 화면: 시·도 묶음 핀을 그리려고 목록만 받아 둔다
    if (!mapRegionalState.manifest) {
      loadMapRegionalManifest().then(() => {
        if (typeof renderDashboardMapOverlays === 'function') renderDashboardMapOverlays(getDashboardMapVisibleItems(getDashboardMapScopedItems()));
      });
    }
    return;
  }
  const bounds = map.getBounds();
  const sw = bounds.getSouthWest();
  const ne = bounds.getNorthEast();
  loadMapRegionalManifest().then(manifest => {
    const targets = manifest.regions.filter(region => region.count > 0
      && !mapRegionalState.loaded.has(region.key)
      && mapRegionalBoundsIntersect(region.bbox, sw, ne));
    targets.forEach(region => loadMapRegionalRegion(region).then(mergeMapRegionalItems));
  });
}

// 지역 묶음 이름 (멀리 볼 때)
function getMapRegionalAreaNames(item) {
  const sgg = String(item.sigunguName || '').trim();
  if (MAP_REGIONAL_METRO.has(item.regionKey)) return { city: item.regionLabel, district: sgg || item.regionLabel };
  const city = sgg.split(/\s+/)[0] || item.regionLabel;
  return { city: `${item.regionLabel} ${city}`, district: sgg || city };
}

// 관심 단지에서 지방 단지를 열 때: 그 위치로 이동 → 시·도 파일 로드 → 시트 열기
function openMapRegionalApartment(payload) {
  const state = typeof dashboardApartmentMapState !== 'undefined' ? dashboardApartmentMapState : null;
  const lat = Number(payload?.lat);
  const lng = Number(payload?.lng);
  if (!state?.map || !window.kakao?.maps || !Number.isFinite(lat) || !Number.isFinite(lng)) return;
  const position = new window.kakao.maps.LatLng(lat, lng);
  state.map.setLevel(4);
  state.map.setCenter(position);
  loadMapRegionalManifest().then(manifest => {
    const region = manifest.regions.find(r => r.key === payload.regionKey)
      || manifest.regions.find(r => mapRegionalBoundsIntersect(r.bbox, { getLat: () => lat, getLng: () => lng }, { getLat: () => lat, getLng: () => lng }));
    return region ? loadMapRegionalRegion(region) : [];
  }).then(items => {
    mergeMapRegionalItems(items);
    const item = (state.items || []).find(entry => String(entry.kaptCode) === String(payload.kaptCode) && entry.isRegional);
    if (item && typeof openDashboardMapApartment === 'function') openDashboardMapApartment(item);
  });
}

// 전국 화면(시·도 단위)에서 아직 안 불러온 지방을 "부산 단지 1,117개" 묶음으로 보여준다
function getMapRegionalPlaceholderGroups(bounds) {
  const manifest = mapRegionalState.manifest;
  if (!manifest?.regions?.length || !bounds) return [];
  if (typeof getDashboardMapRegionKey === 'function' && getDashboardMapRegionKey() !== 'capital') return [];
  const sw = bounds.getSouthWest();
  const ne = bounds.getNorthEast();
  return manifest.regions
    .filter(region => region.count > 0 && !mapRegionalState.loaded.has(region.key) && mapRegionalBoundsIntersect(region.bbox, sw, ne))
    .map(region => ({
      label: region.label,
      count: region.count,
      lat: (region.bbox[1] + region.bbox[3]) / 2,
      lng: (region.bbox[0] + region.bbox[2]) / 2,
      members: null,
      isRegionalPlaceholder: true,
    }));
}
