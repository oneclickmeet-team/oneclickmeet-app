import type { Region } from '@/types/api';

// 추천을 지원하는 6곳. 서버에 지역 목록 API가 없어서 앱이 고정으로 들고 있는다(연동 가이드 §4-11).
// 좌표는 지역 중심(보관함 지역 필터와 지역 검색에 쓴다).
export const REGIONS: (Region & { latitude: number; longitude: number })[] = [
  { regionId: 'HANSUNG', name: '한성대입구역', latitude: 37.5884, longitude: 127.006 },
  { regionId: 'SUNGSHIN', name: '성신여대입구역', latitude: 37.5926, longitude: 127.0164 },
  { regionId: 'HYEHWA', name: '혜화', latitude: 37.5822, longitude: 127.0019 },
  { regionId: 'SEOCHON', name: '서촌', latitude: 37.5797, longitude: 126.9705 },
  { regionId: 'YEONNAM', name: '연남', latitude: 37.5627, longitude: 126.9255 },
  { regionId: 'JAMSIL', name: '잠실', latitude: 37.5133, longitude: 127.1001 },
];
