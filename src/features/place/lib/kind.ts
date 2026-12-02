// 장소 종류: 썸네일 이모지·색과 보관함 필터에 쓴다. 카카오 카테고리 → 없으면 이름으로 추측.
import type { Place } from '@/types/model';

export type PlaceKind = 'MEAL' | 'CAFE' | 'BAR' | 'PLAY' | 'ETC';

export const KIND_LABEL: Record<Exclude<PlaceKind, 'ETC'>, string> = {
  MEAL: '맛집',
  CAFE: '카페',
  BAR: '술집',
  PLAY: '놀거리',
};

const KIND_LOOK: Record<PlaceKind, { emoji: string; bg: string }> = {
  MEAL: { emoji: '🍝', bg: '#FCE3DC' },
  CAFE: { emoji: '☕', bg: '#E4EED9' },
  BAR: { emoji: '🍷', bg: '#EDE3F5' },
  PLAY: { emoji: '🎡', bg: '#FBEFC9' },
  ETC: { emoji: '📍', bg: '#ECE9F0' },
};

export function kindOf(place: Pick<Place, 'name' | 'category'>): PlaceKind {
  const t = `${place.category ?? ''} ${place.name}`;
  if (/카페|커피|디저트|베이커리|빵/.test(t)) return 'CAFE';
  if (/술집|바\b|호프|이자카야|와인|펍|포차/.test(t)) return 'BAR';
  if (/음식점|식당|맛집|파스타|고기|국밥|라멘|초밥|분식|치킨|피자|레스토랑/.test(t)) return 'MEAL';
  if (/공원|산책|전시|미술관|박물관|문화|공연|영화|체험|게임|방탈출|놀이|피크닉|한강|쇼핑|관광|명소/.test(t)) return 'PLAY';
  return 'ETC';
}

export const lookOf = (kind: PlaceKind) => KIND_LOOK[kind];

/** "서울 마포구 연남동 239-1" → "연남동" (동이 없으면 구) */
export function areaOf(address: string | null): string | null {
  if (!address) return null;
  const words = address.split(/\s+/);
  return words.find((w) => /(동|가|읍|면)$/.test(w) && w.length > 1) ?? words.find((w) => /(구|군)$/.test(w)) ?? null;
}
