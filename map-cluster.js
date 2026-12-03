/**
 * 지도 단지 묶음 (supercluster)
 * 확대된 지도(단지 모드)에서 가까운 단지를 묶음 핀으로 보여준다.
 * 칸마다 한 단지만 남기고 나머지를 숨기던 방식 대신, 숨는 단지 없이 "+N" 묶음으로 표시하고
 * 누르면 묶음이 풀리는 수준까지 확대한다.
 */
const MAP_CLUSTER_RADIUS = 110;    // 묶는 거리(px). 단지 카드 폭(약 110px)만큼
const MAP_CLUSTER_MAX_ZOOM = 17;   // 이 확대 수준보다 가까우면 묶지 않음 (카카오 레벨 3 이하)
const mapClusterState = { index: null, signature: '' };

// 카카오 지도 레벨 ↔ 웹 지도 확대 수준(근사)
function kakaoLevelToZoom(level) { return Math.max(0, Math.min(20, 21 - Number(level))); }
function zoomToKakaoLevel(zoom) { return Math.max(1, Math.min(14, 21 - Number(zoom))); }

function getMapClusterPolicyRank(item) {
  if (typeof mapPolicyLayerEnabled === 'undefined' || !mapPolicyLayerEnabled || typeof getMapPolicyBasis !== 'function') return null;
  const basis = getMapPolicyBasis(item);
  return basis ? getMapTierRank(basis.tier) : null;
}

function getMapClusterSignature(items) {
  let hash = 0;
  for (let i = 0; i < items.length; i += 1) {
    const id = String(items[i]?.kaptCode || items[i]?.id || i);
    for (let j = 0; j < id.length; j += 1) hash = (hash * 31 + id.charCodeAt(j)) | 0;
  }
  const policy = typeof mapPolicyLayerEnabled !== 'undefined' ? `${mapPolicyLayerEnabled}:${typeof mapPolicySizeKey !== 'undefined' ? mapPolicySizeKey : ''}` : '';
  return `${items.length}:${hash}:${policy}`;
}

function getMapClusterIndex(items) {
  if (typeof window.Supercluster !== 'function') return null;
  const signature = getMapClusterSignature(items);
  if (mapClusterState.index && mapClusterState.signature === signature) return mapClusterState.index;
  const index = new window.Supercluster({
    radius: MAP_CLUSTER_RADIUS,
    maxZoom: MAP_CLUSTER_MAX_ZOOM,
    minPoints: 2,
    map: props => ({ minPrice: props.price || null, affordable: props.policyRank !== null && props.policyRank <= 1 ? 1 : 0 }),
    reduce: (acc, props) => {
      if (props.minPrice && (!acc.minPrice || props.minPrice < acc.minPrice)) acc.minPrice = props.minPrice;
      acc.affordable += props.affordable;
    },
  });
  const points = [];
  items.forEach((item, idx) => {
    const lat = Number(item?.location?.lat);
    const lng = Number(item?.location?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    points.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [lng, lat] },
      properties: {
        idx,
        price: typeof getDashboardMapRepresentativePrice === 'function' ? getDashboardMapRepresentativePrice(item) : null,
        policyRank: getMapClusterPolicyRank(item),
      },
    });
  });
  index.load(points);
  mapClusterState.index = index;
  mapClusterState.signature = signature;
  mapClusterState.items = items;
  return index;
}

// 화면 안의 단지/묶음 목록. Supercluster를 못 불러오면 null (기존 방식으로 대체)
function selectMapClusteredOverlays(items, bounds, level) {
  const index = getMapClusterIndex(items);
  if (!index) return null;
  const sw = bounds.getSouthWest();
  const ne = bounds.getNorthEast();
  const features = index.getClusters([sw.getLng(), sw.getLat(), ne.getLng(), ne.getLat()], kakaoLevelToZoom(level));
  return features.map(feature => {
    const [lng, lat] = feature.geometry.coordinates;
    if (feature.properties.cluster) {
      return {
        isCluster: true,
        clusterId: feature.properties.cluster_id,
        count: feature.properties.point_count,
        minPrice: feature.properties.minPrice,
        affordable: feature.properties.affordable,
        lat,
        lng,
      };
    }
    const item = items[feature.properties.idx];
    return { ...item, lat, lng };
  });
}

function getMapClusterExpansionLevel(clusterId) {
  const index = mapClusterState.index;
  if (!index) return null;
  try { return zoomToKakaoLevel(index.getClusterExpansionZoom(clusterId)); } catch (error) { return null; }
}

function buildMapClusterOverlayHtml(cluster) {
  const priceText = cluster.minPrice ? `최저 ${(cluster.minPrice / 10000).toFixed(1)}억` : '';
  const policyText = typeof mapPolicyLayerEnabled !== 'undefined' && mapPolicyLayerEnabled && cluster.affordable
    ? `<span class="db-map-area-overlay-policy">6억↓ ${Number(cluster.affordable).toLocaleString()}개</span>` : '';
  return `<strong>단지 ${Number(cluster.count).toLocaleString()}개</strong>${priceText ? `<span>${priceText}</span>` : ''}${policyText}`;
}
