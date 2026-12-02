// 실제 서버(oneclickmeet-server main) 계약. design/app-integration-guide.md와 서버 DTO 기준.
// TRD 기준인 api.ts와 다르다. 가짜 서버(mock)는 api.ts를, 실제 서버 호출은 이 파일을 쓴다.

/** 모든 응답은 이 형식으로 감싸서 온다. */
export interface SrvEnvelope<T> {
  success: boolean;
  data: T | null;
  error: SrvError | null;
}

export interface SrvError {
  code: string;
  message: string;
  errors?: { field: string; message: string }[];
}

/** 목록은 전부 cursor 방식. cursor는 해석하지 않고 그대로 돌려보낸다. */
export interface SrvCursorPage<T> {
  items: T[];
  nextCursor: string | null;
  hasNext: boolean;
}

// ---- 회원
export interface SrvMember {
  memberId: number;
  provider: 'KAKAO' | 'GOOGLE' | string | null;
  nickname: string;
  email: string | null;
  createdAt: string;
}

export interface SrvTokens {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
}

export interface SrvLogin {
  tokens: SrvTokens;
  newMember: boolean;
  member: SrvMember;
}

// ---- 장소
export interface SrvTag {
  label: string;
  mentionCount: number;
}

export interface SrvCandidate {
  providerPlaceId: string;
  name: string;
  address: string;
  roadAddress: string | null;
  category: string | null;
  categoryGroupCode: string | null;
  lat: number;
  lng: number;
  placeUrl: string | null;
}

export interface SrvResolvedCandidate extends SrvCandidate {
  matchType: 'EXACT' | 'SIMILAR' | string | null;
  matchReasons: string[];
  tags: SrvTag[];
}

export interface SrvResolve {
  status: 'CANDIDATES_FOUND' | 'NEEDS_SEARCH';
  extractedQuery: string | null;
  candidates: SrvResolvedCandidate[];
}

export interface SrvSavePlace extends SrvCandidate {
  tags?: SrvTag[];
}

export interface SrvSavedPlace extends SrvCandidate {
  savedPlaceId: number;
  savedAt: string;
  tags: SrvTag[];
  /** 개인 하트(#113). 기본 false */
  favorite?: boolean;
}

export interface SrvNearby {
  savedPlaceId: number;
  category: SrvNearbyCategory;
  items: { place: SrvCandidate; distanceMeters: number }[];
}

export type SrvNearbyCategory = 'CAFE' | 'RESTAURANT' | 'EXHIBITION' | 'PARK';

// ---- 추천
export interface SrvRecommendRequest {
  anchor: { type: 'REGION'; regionId: string } | { type: 'PLACE'; placeId: number };
  placeCount: number;
  categorySequence: string[];
  requiredPlaceOrder?: number;
  excludeCandidateKeys?: string[];
}

export interface SrvRecommendedPlace {
  order: number;
  source: 'PERSONAL' | 'EXTERNAL';
  anchor: boolean;
  providerPlaceId: string | null;
  name: string;
  address: string | null;
  roadAddress: string | null;
  category: string | null;
  categoryCode: string | null;
  lat: number;
  lng: number;
  placeUrl: string | null;
  savedPlaceId: number | null;
  walkMinutesFromPrevious: number | null;
}

export interface SrvRecommendation {
  status: 'OK' | 'NOT_ENOUGH_CANDIDATES';
  reason: 'INSUFFICIENT_PLACES' | 'UNSUPPORTED_REGION' | 'NO_MORE_COURSES' | null;
  courses: { candidateKey: string; title: string; totalWalkMinutes: number; places: SrvRecommendedPlace[] }[];
}

// ---- 코스
export interface SrvMenuInput {
  /** 새 메뉴는 null. 키는 꼭 있어야 한다. */
  menuId: number | null;
  menuName: string;
  /** 금액을 비웠으면 null, 0원이면 0 */
  price: number | null;
  selected: boolean;
}

export interface SrvPlaceSnapshot {
  providerPlaceId?: string | null;
  name: string;
  address?: string | null;
  lat: number;
  lng: number;
}

export interface SrvCreateCourse {
  courseName: string;
  places: ({ placeId: number; menuList: SrvMenuInput[] } | { placeSnapshot: SrvPlaceSnapshot; menuList: SrvMenuInput[] })[];
}

export interface SrvUpdateCourse {
  courseName: string;
  places: (
    | { coursePlaceId: number; menuList: SrvMenuInput[] }
    | { coursePlaceId: null; placeSnapshot: SrvPlaceSnapshot; menuList: SrvMenuInput[] }
    | { coursePlaceId: null; placeId: number; menuList: SrvMenuInput[] }
  )[];
}

export interface SrvMenu {
  menuId: number;
  menuName: string;
  price: number | null;
  selected: boolean;
  updatedAt: string;
}

export interface SrvCoursePlace {
  coursePlaceId: number;
  placeId: number | null;
  placeName: string;
  latitude: number | null;
  longitude: number | null;
  estimatedWalkingMinutesFromPrevious: number | null;
  menuList: SrvMenu[];
  selectedSubtotal: number;
  provider?: string | null;
  providerPlaceId?: string | null;
  address?: string | null;
}

export interface SrvCourse {
  courseId: number;
  courseName: string;
  places: SrvCoursePlace[];
  selectedTotalPrice: number;
  placesWithoutSelectedMenusCount: number;
  walkingTimeSource: string;
  createdAt: string;
  updatedAt: string;
  /** 개인 코스 상세만: 지금 관계에서 공동 코스로 공유돼 있는지 (#108) */
  isShared?: boolean;
}

export interface SrvCourseListItem {
  courseId: number;
  courseName: string;
  placeCount: number;
  originSharedCourseId: number | null;
  createdAt: string;
  /** 지금 관계에서 공유돼 있는지 (#110) */
  isShared?: boolean;
}

export interface SrvPartner {
  memberId: number;
  displayName: string;
}

export interface SrvSharedCourse extends Omit<SrvCourse, 'courseId'> {
  sharedCourseId: number;
  coupleId: number;
  relationshipStatus: SrvCoupleStatus;
  readOnly: boolean;
  graceEndsAt: string | null;
  structureVersion: number;
  lastEditedBy: SrvPartner | null;
  /** 처음 공유한 사람 (#109) */
  sharedBy?: SrvPartner | null;
}

// 공동 장소 (/saved-places/{id}/share, /couples/me/places)
export interface SrvSharedPlace extends SrvCandidate {
  sharedPlaceId: number;
  tags: SrvTag[];
  sharedAt: string;
  /** 최초 공유자(#111). 알 수 없으면 null */
  sharedBy?: SrvPartner | null;
}

export interface SrvSharedPlaceList extends SrvCursorPage<SrvSharedPlace> {
  coupleId: number;
  relationshipStatus: SrvCoupleStatus;
  readOnly: boolean;
  graceEndsAt: string | null;
}

export interface SrvSharedCourseList extends SrvCursorPage<{
  sharedCourseId: number;
  courseName: string;
  placeCount: number;
  sharedAt: string;
}> {
  coupleId: number;
  relationshipStatus: SrvCoupleStatus;
  readOnly: boolean;
  graceEndsAt: string | null;
}

export interface SrvUpdateSharedCourse {
  courseName?: string;
  baseStructureVersion?: number;
  placeAdds?: { clientPlaceKey: string; placeId: number }[];
  placeDeletes?: number[];
  placeOrder?: ({ coursePlaceId: number } | { clientPlaceKey: string })[];
  menuUpserts?: ((
    | { coursePlaceId: number }
    | { clientPlaceKey: string }
  ) & SrvMenuInput)[];
  menuDeletes?: number[];
}

// ---- 커플
export type SrvCoupleStatus = 'CONNECTED' | 'GRACE' | 'ENDED';

export interface SrvCouple {
  coupleId: number;
  status: SrvCoupleStatus;
  partner: SrvPartner | null;
  connectedAt: string | null;
  disconnectedAt: string | null;
  graceEndsAt: string | null;
  remainingGraceDays: number | null;
  sharedReadOnly: boolean;
  canReconnect: boolean;
}

export interface SrvInvitation {
  invitationId: number;
  purpose: 'CONNECT' | 'RECONNECT';
  invitationCode: string;
  coupleId: number | null;
  expiresAt: string;
}

// ---- 메모·첨언
export type SrvMemoTarget = 'PLACE' | 'SHARED_PLACE' | 'COURSE' | 'SHARED_COURSE';

export interface SrvMemo {
  memoId: number;
  targetType: SrvMemoTarget;
  targetId: number;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export interface SrvComment {
  commentId: number;
  targetType: 'COURSE' | 'SHARED_COURSE';
  targetId: number;
  author: SrvPartner;
  content: string;
  isMine: boolean;
  archived: boolean;
  readOnly: boolean;
  editable: boolean;
  deletable: boolean;
  createdAt: string;
  updatedAt: string;
}

// ---- 활동 기록·알림
export type SrvActivityType = 'COURSE_SHARED' | 'COURSE_SHARE_CANCELED' | 'COURSE_DELETED' | 'AMOUNT_CHANGED';

export interface SrvActivity {
  activityId: number;
  type: SrvActivityType;
  targetType: string;
  targetId: number;
  summary: string;
  createdAt: string;
}

export interface SrvNotification {
  notificationId: number;
  type: SrvActivityType;
  title: string;
  body: string;
  targetType: string;
  targetId: number;
  read: boolean;
  createdAt: string;
}

export interface SrvNotificationList extends SrvCursorPage<SrvNotification> {
  unreadCount: number;
}
