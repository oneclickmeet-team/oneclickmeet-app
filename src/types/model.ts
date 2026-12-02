// 화면이 쓰는 모델. 서버 계약(api.ts)과 분리해 둔다.
import type { SrvCandidate } from './server';
import type {
  CoupleId,
  CourseId,
  LibraryId,
  MemberId,
  PlaceId,
  SharedCourseId,
  SharedPlaceId,
} from './ids';

export interface Member {
  id: MemberId;
  displayName: string;
  /** 실제 서버에는 없는 값(TRD 전용). 실서버 모드에서는 null */
  libraryId: LibraryId | null;
  currentCoupleId: CoupleId | null;
  createdAt: string;
}

export interface Session {
  accessToken: string;
  refreshToken: string;
  member: Member;
}

export interface Coords {
  latitude: number;
  longitude: number;
}

export interface Tag {
  label: string;
  mentionCount: number;
}

export interface Place {
  id: PlaceId;
  name: string;
  address: string | null;
  /** 좌표가 없으면 null. 추천 기준 장소로 쓰려면 좌표가 있어야 한다. */
  coords: Coords | null;
  sourceUrl: string | null;
  sharedPlaceId: SharedPlaceId | null;
  /** 카카오 장소 ID(실서버). 코스에 담을 때 같이 보낸다. mock은 null */
  providerPlaceId: string | null;
  /** 블로그 후기 기반 태그. 없으면 [] */
  tags: Tag[];
  /** 카카오 카테고리 (예: "음식점 > 카페"). 썸네일·필터용, 없으면 undefined */
  category?: string | null;
  /** 지번 주소(동 이름 표시용). 실서버만 */
  jibunAddress?: string | null;
  /** 개인 하트 */
  favorite: boolean;
  createdAt: string;
}

/** 저장 전 확인용 후보. placeId가 없다. */
export interface Candidate {
  name: string;
  address: string | null;
  coords: Coords | null;
  sourceUrl: string | null;
  categoryLabel: string | null;
  openingHours: string | null;
  tags: Tag[];
  /** 실서버 후보 원본. 보관함 저장 때 그대로 다시 보낸다. mock·직접 입력은 null */
  server: SrvCandidate | null;
  /** 링크·이미지 인식 결과에서 EXACT면 기본 선택, SIMILAR면 비슷한 후보 */
  matchType: string | null;
}

export interface Recognition {
  found: boolean;
  extractedQuery: string | null;
  candidates: Candidate[];
  message: string | null;
}

/** 목록 한 쪽. next는 다음 쪽을 부를 때 그대로 넘기는 값(실서버 cursor, mock은 쪽 번호 문자열) */
export interface Page<T> {
  items: T[];
  hasNext: boolean;
  next: string | null;
}

export type PageParam = string | null;

// ---- 코스
export interface CourseStop {
  name: string;
  address: string | null;
  coords: Coords;
  /** 카카오 장소 ID(실서버 추천·보관함 장소). 코스 저장 때 스냅샷에 담는다 */
  providerPlaceId?: string | null;
  /** 내 보관함 장소에서 왔으면 그 ID. 공동 코스에 장소를 더할 때 필요하다 */
  savedPlaceId?: number | null;
  /** 실서버: 근처 검색에서 고른 장소의 원본. 공동 코스에 넣을 때 보관함에 먼저 저장하는 데 쓴다 */
  candidate?: SrvCandidate | null;
}

export interface RecommendedCourseModel {
  key: string;
  title: string;
  stops: CourseStop[];
  /** legMinutes[i] = i번째 → i+1번째 장소 추정 도보 분 */
  legMinutes: number[];
}

export interface Recommendation {
  courses: RecommendedCourseModel[];
  reason: 'INSUFFICIENT_PLACES' | 'UNSUPPORTED_REGION' | 'NO_MORE_COURSES' | null;
}

export interface CourseItem {
  id: number;
  name: string;
  twoPersonAmount: number | null;
  isChecked: boolean;
}

export interface CoursePlace extends CourseStop {
  id: number;
  items: CourseItem[];
  checkedSubtotal: number;
}

export interface AmountSummaryModel {
  knownTotal: number;
  placesWithoutChecked: number;
  checkedWithoutAmount: number;
  status: 'EMPTY' | 'PARTIAL' | 'COMPLETE';
}

export interface Course {
  id: CourseId;
  title: string;
  places: CoursePlace[];
  legMinutes: number[];
  amount: AmountSummaryModel;
  /** 실서버 개인 코스: 공유 중인지(공유 ID는 안 알려 줌). mock은 undefined */
  shared?: boolean;
  sharedCourseId: number | null;
  createdAt: string;
}

export interface CourseSummaryModel {
  id: CourseId;
  title: string;
  placeCount: number;
  /** 실서버 목록에는 금액이 없어서 null */
  amount: AmountSummaryModel | null;
  shared: boolean;
  createdAt: string;
}

// ---- 커플·공유

export type CoupleStatusModel = 'ACTIVE' | 'GRACE' | 'CLOSED';

export interface Couple {
  id: CoupleId;
  status: CoupleStatusModel;
  partner: { id: MemberId; name: string } | null;
  disconnectedAt: string | null;
  graceExpiresAt: string | null;
  /** 유예 종료까지 남은 일수(서버 시각 기준). GRACE가 아니면 null */
  graceDaysLeft: number | null;
  readOnly: boolean;
  canReconnect: boolean;
}

export interface Invitation {
  code: string;
  purpose: 'CONNECT' | 'RECONNECT';
  expiresAt: string;
}

export interface SharedMeta {
  coupleId: CoupleId;
  /** 실서버는 누가 공유했는지 알려 주지 않아서 null */
  sharedByMe: boolean | null;
  sharedAt: string;
  readOnly: boolean;
}

export interface SharedPlace extends SharedMeta {
  sharedId: SharedPlaceId;
  place: Place;
}

export interface SharedCourse extends SharedMeta {
  sharedId: SharedCourseId;
  course: Course;
  /** 실서버 목록은 장소 수만 준다(course.places는 비어 있음) */
  placeCount: number;
  /** 실서버 공동 코스 수정 때 보내는 구조 버전 */
  structureVersion: number | null;
}

export interface SharedPage<T> extends Page<T> {
  readOnly: boolean;
  status: CoupleStatusModel;
  graceExpiresAt: string | null;
}

// ---- 메모·첨언
export interface Memo {
  id: number;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export interface Comment {
  id: number;
  authorName: string;
  mine: boolean;
  content: string;
  createdAt: string;
  edited: boolean;
}

// ---- 활동 기록·알림
export interface ActivityItem {
  id: number;
  actorName: string | null;
  mine: boolean;
  text: string;
  targetLabel: string | null;
  accessible: boolean;
  occurredAt: string;
}

export interface NotificationItem {
  id: number;
  message: string;
  /** 눌렀을 때 이동할 경로. 대상이 없거나 볼 수 없으면 null */
  href: `/couples/${number}/places/${number}` | `/couples/${number}/courses/${number}` | null;
  hasTarget: boolean;
  read: boolean;
  createdAt: string;
}
