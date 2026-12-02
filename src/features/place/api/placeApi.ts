// 장소 API. mock은 TRD(P01~P09), 실서버는 src/server/places.ts. 전환은 이 파일 안에서만 일어난다.
import { UnsupportedError } from '@/lib/problem';
import { REGIONS } from '@/lib/regions';
import { mockPlaces } from '@/mocks/places';
import { srvPlaces } from '@/server/places';
import { isMockMode } from '@/stores/settingsStore';
import type {
  CandidateSearchParams,
  CandidateSearchResponse,
  PageResponse,
  PlaceCandidate,
  PlaceInput,
  PlaceListParams,
  PlaceResponse,
  RecognitionRequest,
  RecognitionResponse,
  Region,
} from '@/types/api';
import type { PlaceId, SharedPlaceId } from '@/types/ids';
import type { Candidate, Page, PageParam, Place, Recognition } from '@/types/model';
import type { SrvCandidate, SrvNearbyCategory } from '@/types/server';

function coords(lat: number | null, lng: number | null) {
  return lat !== null && lng !== null ? { latitude: lat, longitude: lng } : null;
}

export function toPlace(res: PlaceResponse): Place {
  return {
    id: res.placeId as PlaceId,
    name: res.name,
    address: res.address,
    coords: coords(res.latitude, res.longitude),
    sourceUrl: res.sourceUrl,
    sharedPlaceId: res.sharedPlaceId === null ? null : (res.sharedPlaceId as SharedPlaceId),
    providerPlaceId: null,
    tags: res.tags ?? [],
    favorite: res.favorite ?? false,
    createdAt: res.createdAt,
  };
}

export function toCandidate(res: PlaceCandidate): Candidate {
  return {
    name: res.name,
    address: res.address,
    coords: coords(res.latitude, res.longitude),
    sourceUrl: res.sourceUrl,
    categoryLabel: res.categoryLabel,
    openingHours: res.openingHours,
    tags: res.tags ?? [],
    server: null,
    matchType: null,
  };
}

function toRecognition(res: RecognitionResponse): Recognition {
  return {
    found: res.status === 'CANDIDATES_FOUND' && res.candidates.length > 0,
    extractedQuery: res.extractedQuery,
    candidates: res.candidates.map(toCandidate),
    message: res.message,
  };
}

export function toPage<A, B>(res: PageResponse<A>, map: (a: A) => B): Page<B> {
  return { items: res.items.map(map), hasNext: res.hasNext, next: res.hasNext ? String(res.page + 1) : null };
}

/** mock은 쪽 번호를 쓴다. 다음 쪽 값(next)을 숫자로 되돌린다. */
export const mockPage = (cursor: PageParam) => (cursor ? Number(cursor) : 0);

/** 후보 또는 직접 입력을 P06 요청 본문으로 바꾼다. */
export function toPlaceInput(c: {
  name: string;
  address: string | null;
  coords: { latitude: number; longitude: number } | null;
  sourceUrl: string | null;
  tags?: { label: string; mentionCount: number }[];
  server?: SrvCandidate | null;
}): PlaceInput & { server: SrvCandidate | null } {
  return {
    name: c.name,
    address: c.address,
    latitude: c.coords?.latitude ?? null,
    longitude: c.coords?.longitude ?? null,
    sourceUrl: c.sourceUrl,
    // 서버는 인식 결과를 다시 알 수 없어서 앱이 보내야 저장된다. 비어 있으면 아예 안 보낸다.
    ...(c.tags && c.tags.length > 0 ? { tags: c.tags.slice(0, 5) } : {}),
    // 실서버 저장은 후보 원본을 그대로 다시 보낸다. mock은 이 값을 쓰지 않는다.
    server: c.server ?? null,
  };
}

export const placeApi = {
  // P01: 서버에는 지역 목록 API가 없다. 6곳을 앱이 들고 있는다.
  async regions(): Promise<Region[]> {
    if (isMockMode()) return (await mockPlaces.regions()).items;
    return REGIONS.map(({ regionId, name }) => ({ regionId, name }));
  },

  // P02
  async searchCandidates(
    params: CandidateSearchParams & { nearText?: string },
    cursor: PageParam = null,
  ): Promise<Page<Candidate>> {
    if (!isMockMode()) return srvPlaces.search(params, cursor);
    const res: CandidateSearchResponse = await mockPlaces.searchCandidates({ ...params, page: mockPage(cursor) });
    return toPage(res, toCandidate);
  },

  // P03
  async recognizeLink(req: RecognitionRequest): Promise<Recognition> {
    if (!isMockMode()) return srvPlaces.resolveLink(req);
    return toRecognition(await mockPlaces.recognizeLink(req));
  },

  // P04 (multipart image)
  async recognizeImage(image: { uri: string; mimeType: string; fileName: string }): Promise<Recognition> {
    if (!isMockMode()) return srvPlaces.resolveImage(image);
    return toRecognition(await mockPlaces.recognizeImage(image.uri));
  },

  // P05
  async list(params: Omit<PlaceListParams, 'page'>, cursor: PageParam = null): Promise<Page<Place>> {
    if (!isMockMode()) return srvPlaces.list(params, cursor);
    const res: PageResponse<PlaceResponse> = await mockPlaces.list({ ...params, page: mockPage(cursor) });
    return toPage(res, toPlace);
  },

  // P06
  async create(input: PlaceInput & { server?: SrvCandidate | null }): Promise<Place> {
    if (!isMockMode()) return srvPlaces.save(input);
    const { server: _server, ...rest } = input;
    return toPlace(await mockPlaces.create(rest));
  },

  // P07
  async get(id: PlaceId): Promise<Place> {
    if (!isMockMode()) return srvPlaces.get(id);
    return toPlace(await mockPlaces.get(id));
  },

  // P08: 서버에 장소 수정 API가 없다. 실서버 모드에서는 화면에서 수정 버튼을 숨긴다.
  async update(id: PlaceId, input: Partial<PlaceInput>): Promise<Place> {
    if (!isMockMode()) throw new UnsupportedError('장소 정보 수정은 아직 서버에서 지원하지 않아요.');
    return toPlace(await mockPlaces.update(id, input));
  },

  // P09
  async remove(id: PlaceId): Promise<void> {
    if (!isMockMode()) return srvPlaces.remove(id);
    return mockPlaces.remove(id);
  },

  async setFavorite(id: PlaceId, favorite: boolean): Promise<Place> {
    if (!isMockMode()) return srvPlaces.setFavorite(id, favorite);
    return toPlace(await mockPlaces.setFavorite(id, favorite));
  },

  /** 실서버 전용: 보관함 장소 기준 주변 후보 */
  async nearby(id: PlaceId, category: SrvNearbyCategory): Promise<Candidate[]> {
    if (isMockMode()) throw new UnsupportedError('mock에서는 쓰지 않아요.');
    return srvPlaces.nearby(id, category);
  },
};
