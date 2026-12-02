// 실서버: 장소 검색·인식·보관함 (/places/search, /places/resolve/*, /saved-places)
import { File } from 'expo-file-system';

import { apiRequest } from '@/lib/apiClient';
import { UnsupportedError } from '@/lib/problem';
import { REGIONS } from '@/lib/regions';
import { distanceMeters } from '@/lib/walking';
import type { CandidateSearchParams, PlaceInput, PlaceListParams, RecognitionRequest } from '@/types/api';
import type { PlaceId } from '@/types/ids';
import type { Candidate, Page, PageParam, Place, Recognition } from '@/types/model';
import type {
  SrvCandidate,
  SrvCursorPage,
  SrvNearby,
  SrvNearbyCategory,
  SrvResolve,
  SrvResolvedCandidate,
  SrvSavedPlace,
  SrvSavePlace,
} from '@/types/server';

import { srvShared } from './couples';

export function srvToCandidate(c: SrvCandidate | SrvResolvedCandidate): Candidate {
  const resolved = 'matchType' in c ? c : null;
  const server: SrvCandidate = {
    providerPlaceId: c.providerPlaceId,
    name: c.name,
    address: c.address,
    roadAddress: c.roadAddress,
    category: c.category,
    categoryGroupCode: c.categoryGroupCode,
    lat: c.lat,
    lng: c.lng,
    placeUrl: c.placeUrl,
  };
  return {
    name: c.name,
    address: c.roadAddress || c.address || null,
    coords: { latitude: c.lat, longitude: c.lng },
    sourceUrl: c.placeUrl,
    // 카카오 카테고리는 "음식점 > 카페 > 커피전문점"처럼 온다. 마지막 단계만 보여 준다.
    categoryLabel: c.category ? (c.category.split('>').pop()?.trim() ?? null) : null,
    openingHours: null,
    tags: resolved?.tags ?? [],
    server,
    matchType: resolved?.matchType ?? null,
  };
}

export function srvToPlace(p: SrvSavedPlace): Place {
  return {
    id: p.savedPlaceId as PlaceId,
    name: p.name,
    address: p.roadAddress || p.address || null,
    jibunAddress: p.address || null,
    coords: { latitude: p.lat, longitude: p.lng },
    sourceUrl: p.placeUrl,
    // 목록 응답에는 공유 여부가 없다. 상세(get)에서만 채운다.
    sharedPlaceId: null,
    providerPlaceId: p.providerPlaceId,
    tags: p.tags ?? [],
    category: p.category,
    favorite: p.favorite ?? false,
    createdAt: p.savedAt,
  };
}

function toRecognition(res: SrvResolve): Recognition {
  // EXACT 후보를 먼저 보여 준다.
  const sorted = [...res.candidates].sort((a, b) => Number(b.matchType === 'EXACT') - Number(a.matchType === 'EXACT'));
  return {
    found: res.status === 'CANDIDATES_FOUND' && sorted.length > 0,
    extractedQuery: res.extractedQuery,
    candidates: sorted.map(srvToCandidate),
    message: res.status === 'NEEDS_SEARCH' ? '장소를 직접 검색해 확인해 주세요.' : null,
  };
}

/** 주소에서 "구 동" 부분만 뽑는다. 주변 검색어 앞에 붙인다. 예) "서울 성북구 삼선동2가 389" → "성북구 삼선동2가" */
export function areaOf(address: string | null | undefined): string {
  if (!address) return '';
  const words = address.split(/\s+/);
  const gu = words.findIndex((w) => /(구|군|시)$/.test(w) && w.length > 1);
  return gu >= 0 ? words.slice(gu, gu + 2).join(' ') : '';
}

export const srvPlaces = {
  /**
   * 서버 검색은 검색어가 필수이고 위치 파라미터가 없다(연동 가이드 §3).
   * - 지역 칩: "지역 이름 + 검색어"로 검색한다.
   * - 좌표 기준(코스 편집의 주변 장소): "주소의 구·동 + 검색어"로 검색하고 반경 밖은 거른다.
   */
  async search(params: CandidateSearchParams & { nearText?: string }, cursor: PageParam): Promise<Page<Candidate>> {
    const words = params.query?.trim() ?? '';
    const region = params.regionId ? REGIONS.find((r) => r.regionId === params.regionId) : null;
    const hasCoords = params.latitude !== undefined && params.longitude !== undefined;
    const prefix = region?.name ?? (hasCoords ? areaOf(params.nearText) : '');
    const query = [prefix, words].filter(Boolean).join(' ').slice(0, 100);
    if (!words && !region) return { items: [], hasNext: false, next: null };

    const res = await apiRequest<SrvCursorPage<SrvCandidate>>('/places/search', {
      query: { query, cursor, size: Math.min(params.size ?? 15, 15) },
    });
    let items = res.items.map(srvToCandidate);
    if (hasCoords) {
      const pivot = { latitude: params.latitude!, longitude: params.longitude! };
      // 검색어로 찾은 결과라 반경을 넉넉히 둔다. 코스에서 걷는 거리는 화면이 다시 보여 준다.
      const radius = (params.radiusMeters ?? 1000) * 2;
      items = items.filter((c) => c.coords && distanceMeters(pivot, c.coords) <= radius);
    }
    return { items, hasNext: res.hasNext, next: res.nextCursor };
  },

  async resolveLink(req: RecognitionRequest): Promise<Recognition> {
    // 서버는 URL을 열지 않는다. 공유받은 텍스트 전체를 보낸다.
    const sharedText = [req.sharedText, req.sourceUrl].filter(Boolean).join('\n').slice(0, 20000);
    const res = await apiRequest<SrvResolve>('/places/resolve/link', {
      method: 'POST',
      body: { sharedText },
      timeoutMs: 30_000,
    });
    return toRecognition(res);
  },

  async resolveImage(image: { uri: string; mimeType: string; fileName: string }): Promise<Recognition> {
    const form = new FormData();
    const uri = /^[a-z]+:\/\//i.test(image.uri) ? image.uri : `file://${image.uri}`;
    // 앱의 fetch는 Expo fetch라 RN식 { uri, name, type }을 못 보낸다("Unsupported FormDataPart").
    // name·type·bytes()를 가진 객체로 넣으면 파일 내용을 읽어 multipart로 보낸다.
    const file = new File(uri);
    form.append('image', {
      name: image.fileName,
      type: image.mimeType,
      bytes: () => file.bytes(),
    } as unknown as Blob);
    const res = await apiRequest<SrvResolve>('/places/resolve/image', {
      method: 'POST',
      body: form,
      // 서버 공지: 응답이 1분 넘게 걸릴 수 있어 70초 이상으로 잡는다.
      timeoutMs: 75_000,
    });
    return toRecognition(res);
  },

  /**
   * 서버 목록에는 검색어·지역 필터가 없다. 필터가 있으면 전부(최대 500개) 받아서 앱에서 거른다.
   */
  async list(params: PlaceListParams, cursor: PageParam): Promise<Page<Place>> {
    const q = params.query?.replace(/\s+/g, '') ?? '';
    const region = params.regionId ? REGIONS.find((r) => r.regionId === params.regionId) : null;
    if (!q && !region) {
      const res = await apiRequest<SrvCursorPage<SrvSavedPlace>>('/saved-places', {
        query: { cursor, size: params.size ?? 20 },
      });
      return { items: res.items.map(srvToPlace), hasNext: res.hasNext, next: res.nextCursor };
    }
    const all: SrvSavedPlace[] = [];
    let next: string | null = null;
    for (let i = 0; i < 5; i += 1) {
      const res: SrvCursorPage<SrvSavedPlace> = await apiRequest('/saved-places', { query: { cursor: next, size: 100 } });
      all.push(...res.items);
      if (!res.hasNext) break;
      next = res.nextCursor;
    }
    const items = all
      .map(srvToPlace)
      .filter((p) => !q || [p.name, p.address ?? ''].some((v) => v.replace(/\s+/g, '').includes(q)))
      .filter((p) => !region || (p.coords !== null && distanceMeters(region, p.coords) <= 1500));
    return { items, hasNext: false, next: null };
  },

  async save(input: PlaceInput & { server?: SrvCandidate | null }): Promise<Place> {
    if (!input.server) {
      throw new UnsupportedError('직접 입력한 장소는 아직 서버에 저장할 수 없어요. 검색해서 나온 장소를 골라 주세요.');
    }
    const body: SrvSavePlace = { ...input.server };
    // 인식 결과의 태그는 서버가 다시 알 수 없어서 앱이 보내야 저장된다.
    if (input.tags && input.tags.length > 0) body.tags = input.tags.slice(0, 5);
    // 새로 저장이면 201, 이미 저장한 장소면 200으로 같은 항목이 온다. 둘 다 성공이다.
    return srvToPlace(await apiRequest<SrvSavedPlace>('/saved-places', { method: 'POST', body }));
  },

  async get(id: PlaceId): Promise<Place> {
    const place = srvToPlace(await apiRequest<SrvSavedPlace>(`/saved-places/${id}`));
    // 보관함 응답에는 공유 여부가 없어서 공동 보관함 목록과 맞춰 본다.
    return { ...place, sharedPlaceId: await srvShared.sharedIdOf(place.providerPlaceId) };
  },

  async remove(id: PlaceId): Promise<void> {
    await apiRequest<void>(`/saved-places/${id}`, { method: 'DELETE' });
  },

  async setFavorite(id: PlaceId, favorite: boolean): Promise<Place> {
    const place = srvToPlace(
      await apiRequest<SrvSavedPlace>(`/saved-places/${id}/favorite`, { method: 'PUT', body: { favorite } }),
    );
    return { ...place, sharedPlaceId: await srvShared.sharedIdOf(place.providerPlaceId) };
  },

  /** 보관함 장소 기준 반경 1km 후보(가까운 순) */
  async nearby(id: PlaceId, category: SrvNearbyCategory): Promise<Candidate[]> {
    const res = await apiRequest<SrvNearby>(`/saved-places/${id}/nearby`, { query: { category } });
    return res.items.map((i) => srvToCandidate(i.place));
  },
};
