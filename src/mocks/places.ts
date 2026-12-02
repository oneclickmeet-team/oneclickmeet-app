// P01~P09 mock. 후보 장소는 데모 지역 6곳 주변의 가상 장소다(실제 가게 아님).
import type {
  CandidateSearchParams,
  CategoryCode,
  CandidateSearchResponse,
  PageResponse,
  PlaceCandidate,
  PlaceInput,
  PlaceListParams,
  PlaceResponse,
  PlaceTag,
  RecognitionRequest,
  RecognitionResponse,
  Region,
  RegionId,
  RegionsResponse,
} from '@/types/api';

import { badRequest, delay, fail, nowIso, requireMemberId } from './core';
import { db, saveDb, type MockPlace } from './db';

export { REGIONS } from '@/lib/regions';
import { REGIONS } from '@/lib/regions';

// [이름 뒤에 붙일 말, 표시 카테고리, 추천 코드, 위도 오프셋, 경도 오프셋] (오프셋 0.001 ≈ 100m)
const TEMPLATES: [string, string, CategoryCode, number, number][] = [
  ['소금빵 카페', '카페', 'CAFE', 0.0012, 0.0008],
  ['루프탑 카페', '카페', 'CAFE', -0.0015, 0.0021],
  ['디저트 카페', '카페', 'CAFE', 0.0004, -0.0016],
  ['파스타 식당', '음식점', 'MEAL', 0.0021, -0.0011],
  ['돈카츠', '음식점', 'MEAL', -0.0008, -0.0019],
  ['수제버거', '음식점', 'MEAL', 0.0026, 0.0012],
  ['와인바', '술집', 'BAR', -0.0021, 0.0006],
  ['이자카야', '술집', 'BAR', 0.0009, 0.0024],
  ['소품샵', '쇼핑', 'SHOPPING', 0.0006, 0.0028],
  ['편집숍', '쇼핑', 'SHOPPING', -0.0017, -0.0004],
  ['보드게임 카페', '놀거리', 'ACTIVITY', -0.0026, -0.0007],
  ['반지 공방', '놀거리', 'ACTIVITY', 0.0015, -0.0024],
  ['작은 전시관', '문화', 'CULTURE', 0.0017, -0.0006],
  ['독립 서점', '문화', 'CULTURE', -0.0005, 0.0015],
  ['산책길', '산책', 'WALK', -0.0011, 0.0029],
  ['동네 공원', '산책', 'WALK', 0.0024, 0.0003],
];

// 서버가 쓰는 태그 12개. mock 후보에는 카테고리에 맞는 것만 골라 붙인다.
const TAGS_BY_CODE: Record<CategoryCode, string[]> = {
  MEAL: ['음식이 맛있어요', '양이 많아요', '특별한 메뉴가 있어요', '아늑해요'],
  CAFE: ['디저트가 맛있어요', '사진이 잘나와요', '집중하기 좋아요', '차분한 분위기에요', '뷰가 좋아요'],
  BAR: ['혼술하기 좋아요', '아늑해요', '컨셉이 독특해요', '특별한 메뉴가 있어요'],
  ACTIVITY: ['컨셉이 독특해요', '사진이 잘나와요'],
  CULTURE: ['차분한 분위기에요', '컨셉이 독특해요', '사진이 잘나와요'],
  WALK: ['야외공간이 멋져요', '뷰가 좋아요', '차분한 분위기에요'],
  SHOPPING: ['컨셉이 독특해요', '사진이 잘나와요'],
};

/** 네 곳 중 한 곳은 근거가 약한 장소로 보고 []를 준다(태그 영역 숨김 확인용). */
function mockTags(code: CategoryCode, i: number): PlaceTag[] {
  if (i % 4 === 3) return [];
  const labels = TAGS_BY_CODE[code];
  const n = Math.min(labels.length, 2 + (i % 3));
  return Array.from({ length: n }, (_, k) => ({
    label: labels[(i + k) % labels.length],
    mentionCount: Math.max(3, 18 - k * 5 - (i % 4)),
  }));
}

export const CATALOG: (PlaceCandidate & { regionId: RegionId; code: CategoryCode })[] = REGIONS.flatMap((r) =>
  TEMPLATES.map(([suffix, category, code, dLat, dLng], i) => ({
    regionId: r.regionId,
    code,
    name: `${r.name} ${suffix}`,
    address: `서울 (가상 주소) ${r.name} ${i + 1}번지`,
    latitude: Number((r.latitude + dLat).toFixed(6)),
    longitude: Number((r.longitude + dLng).toFixed(6)),
    sourceUrl: null,
    categoryLabel: category,
    openingHours: i % 3 === 0 ? null : '11:00~21:00',
    tags: mockTags(code, i),
  })),
);

function distanceMeters(aLat: number, aLng: number, bLat: number, bLng: number) {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function paginate<T>(all: T[], page = 0, size = 20): PageResponse<T> {
  const start = page * size;
  return { items: all.slice(start, start + size), page, size, hasNext: start + size < all.length };
}

// 검색(P02) 후보에는 tags가 없다. 링크·이미지 인식 후보에만 붙는다(서버 공지 11/10).
function stripRegion({ regionId: _r, code: _c, tags: _t, ...rest }: (typeof CATALOG)[number]): PlaceCandidate {
  return rest;
}

function withTags(c: PlaceCandidate): PlaceCandidate {
  return { ...c, tags: CATALOG.find((x) => x.name === c.name)?.tags ?? [] };
}

function searchCatalog(query: string): PlaceCandidate[] {
  const q = query.replace(/\s+/g, '');
  if (!q) return [];
  return CATALOG.filter((c) =>
    [c.name, c.address ?? '', c.categoryLabel ?? ''].some((v) => v.replace(/\s+/g, '').includes(q)),
  ).map(stripRegion);
}

function validatePlaceInput(input: PlaceInput) {
  if (!input.name || input.name.trim().length === 0 || input.name.length > 255) {
    badRequest('name', '장소명은 1~255자로 입력해 주세요.');
  }
  if (input.address && input.address.length > 500) badRequest('address', '주소가 너무 길어요.');
  if ((input.latitude === null) !== (input.longitude === null)) {
    badRequest('latitude', '위도와 경도는 함께 입력해야 해요.');
  }
  if (input.tags && input.tags.length > 5) badRequest('tags', '태그는 5개까지 보낼 수 있어요.');
}

export function toPlaceResponse({ ownerId: _o, categoryCode: _c, ...rest }: MockPlace): PlaceResponse {
  // 태그 기능 전에 저장된 mock 데이터에는 tags가 없다.
  return { ...rest, tags: rest.tags ?? [] };
}

function findOwned(placeId: number) {
  const me = requireMemberId();
  const place = db().places.find((p) => p.placeId === placeId && p.ownerId === me);
  if (!place) {
    fail({ status: 404, title: 'Not Found', code: 'COMMON-0404', reason: 'RESOURCE_NOT_FOUND' });
  }
  return place;
}

export const mockPlaces = {
  // P01
  async regions(): Promise<RegionsResponse> {
    await delay(150);
    return { items: REGIONS.map(({ regionId, name }) => ({ regionId, name })) };
  },

  // P02
  async searchCandidates(params: CandidateSearchParams): Promise<CandidateSearchResponse> {
    await delay();
    const query = params.query?.trim() ?? '';
    const hasCoords = params.latitude !== undefined && params.longitude !== undefined;
    if (!query && !hasCoords && !params.regionId) {
      badRequest('query', '검색어나 좌표가 필요해요.');
    }
    let results = CATALOG.filter((c) => !params.regionId || c.regionId === params.regionId);
    if (hasCoords) {
      const radius = params.radiusMeters ?? 1000;
      results = results.filter(
        (c) => distanceMeters(params.latitude!, params.longitude!, c.latitude!, c.longitude!) <= radius,
      );
    }
    let items: PlaceCandidate[] = results.map(stripRegion);
    if (query) {
      const matched = new Set(searchCatalog(query).map((c) => c.name));
      items = items.filter((c) => matched.has(c.name));
    }
    return paginate(items, params.page, params.size ?? 15);
  },

  // P03
  async recognizeLink(req: RecognitionRequest): Promise<RecognitionResponse> {
    await delay(700);
    if (!req.sourceUrl && !req.sharedText) badRequest('sourceUrl', '링크나 텍스트가 필요해요.');
    const lines = (req.sharedText ?? '').split('\n').map((l) => l.trim()).filter(Boolean);
    // 네이버지도 공유 텍스트면 두 번째 줄이 장소명
    const query = lines[0] === '[네이버지도]' ? lines[1] ?? null : null;
    const candidates = query ? searchCatalog(query) : [];
    if (candidates.length > 0) {
      return {
        status: 'CANDIDATES_FOUND',
        extractedQuery: query,
        candidates: candidates.map(withTags),
        sourceUrl: req.sourceUrl ?? null,
        message: null,
      };
    }
    return {
      status: 'NEEDS_SEARCH',
      extractedQuery: query,
      candidates: [],
      sourceUrl: req.sourceUrl ?? null,
      message: query
        ? '장소를 직접 검색해 확인해 주세요.'
        : 'mock 서버는 링크만으로는 장소를 찾지 못해요. 실제 서버에서는 AI가 인식해요.',
    };
  },

  // P04: mock은 이미지를 보지 않고 한성대입구역 후보 3개를 돌려준다.
  async recognizeImage(_uri: string): Promise<RecognitionResponse> {
    await delay(1000);
    return {
      status: 'CANDIDATES_FOUND',
      extractedQuery: '한성대입구역 카페',
      candidates: searchCatalog('한성대입구역').slice(0, 4).map(withTags),
      sourceUrl: null,
      message: null,
    };
  },

  // P05
  async list(params: PlaceListParams): Promise<PageResponse<PlaceResponse>> {
    await delay(300);
    const me = requireMemberId();
    const q = params.query?.replace(/\s+/g, '') ?? '';
    const region = params.regionId ? REGIONS.find((r) => r.regionId === params.regionId) : null;
    const items = db()
      .places.filter((p) => p.ownerId === me)
      .filter(
        (p) => !q || [p.name, p.address ?? ''].some((v) => v.replace(/\s+/g, '').includes(q)),
      )
      .filter(
        (p) =>
          !region ||
          (p.latitude !== null &&
            p.longitude !== null &&
            distanceMeters(region.latitude, region.longitude, p.latitude, p.longitude) <= 1500),
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.placeId - a.placeId)
      .map(toPlaceResponse);
    return paginate(items, params.page, params.size ?? 20);
  },

  // P06
  async create(input: PlaceInput): Promise<PlaceResponse> {
    await delay();
    validatePlaceInput(input);
    const me = requireMemberId();
    const store = db();
    const now = nowIso();
    const place: MockPlace = {
      placeId: store.nextPlaceId,
      ownerId: me,
      name: input.name.trim(),
      address: input.address?.trim() || null,
      latitude: input.latitude,
      longitude: input.longitude,
      sourceUrl: input.sourceUrl,
      sharedPlaceId: null,
      sourceSharedPlaceId: null,
      tags: input.tags ?? [],
      createdAt: now,
      updatedAt: now,
      // mock 전용: 가상 후보에서 저장했으면 그 카테고리를 기억해 둔다.
      categoryCode: CATALOG.find((c) => c.name === input.name.trim())?.code ?? null,
    };
    store.nextPlaceId += 1;
    store.places.push(place);
    saveDb();
    return toPlaceResponse(place);
  },

  // P07
  async get(placeId: number): Promise<PlaceResponse> {
    await delay(200);
    return toPlaceResponse(findOwned(placeId));
  },

  // P08
  async update(placeId: number, input: Partial<PlaceInput>): Promise<PlaceResponse> {
    await delay();
    const place = findOwned(placeId);
    const next = { ...place, ...input, updatedAt: nowIso() };
    validatePlaceInput(next);
    Object.assign(place, next);
    saveDb();
    return toPlaceResponse(place);
  },

  async setFavorite(placeId: number, favorite: boolean): Promise<PlaceResponse> {
    await delay(150);
    const place = findOwned(placeId);
    place.favorite = favorite;
    saveDb();
    return toPlaceResponse(place);
  },

  // P09
  async remove(placeId: number): Promise<void> {
    await delay();
    const place = findOwned(placeId);
    if (place.sharedPlaceId !== null) {
      fail({ status: 409, title: 'Conflict', code: 'PLACE-0409', reason: 'ACTIVE_SHARE_EXISTS' });
    }
    const store = db();
    store.places = store.places.filter((p) => p.placeId !== placeId);
    saveDb();
  },
};
