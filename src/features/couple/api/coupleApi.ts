// 커플 연결과 공동 장소·코스 API. mock은 TRD(C01~C06, S01~S09), 실서버는 src/server/couples.ts.
// mock/실서버 전환은 이 파일 안에서만 일어난다.
import { toCourse } from '@/features/course/api/courseApi';
import { mockPage, toPlace } from '@/features/place/api/placeApi';
import { mockCouples, mockShared } from '@/mocks/couples';
import { srvCouples, srvShared } from '@/server/couples';
import { useAuthStore } from '@/stores/authStore';
import { isMockMode } from '@/stores/settingsStore';
import type {
  CourseEditRequest,
  CoupleResponse,
  CoupleStatus,
  InvitationResponse,
  SharedCourseResponse,
  SharedPageResponse,
  SharedPlaceResponse,
  UnshareScope,
} from '@/types/api';
import type { CoupleId, CourseId, MemberId, PlaceId, SharedCourseId, SharedPlaceId } from '@/types/ids';
import type { Couple, Invitation, PageParam, SharedCourse, SharedPage, SharedPlace } from '@/types/model';

const myId = () => useAuthStore.getState().member?.id ?? null;

function toCouple(res: CoupleResponse): Couple {
  const me = myId();
  const other = res.members.find((m) => m.memberId !== me) ?? null;
  const daysLeft =
    res.status === 'GRACE' && res.graceExpiresAt
      ? Math.max(0, Math.ceil((Date.parse(res.graceExpiresAt) - Date.parse(res.serverTime)) / 86_400_000))
      : null;
  return {
    id: res.coupleId as CoupleId,
    status: res.status,
    partner: other ? { id: other.memberId as MemberId, name: other.displayName } : null,
    disconnectedAt: res.disconnectedAt,
    graceExpiresAt: res.graceExpiresAt,
    graceDaysLeft: daysLeft,
    readOnly: res.readOnly,
    canReconnect: res.canReconnect,
  };
}

function toInvitation(res: InvitationResponse): Invitation {
  return { code: res.invitationCode, purpose: res.purpose, expiresAt: res.expiresAt };
}

function toSharedPlace(res: SharedPlaceResponse): SharedPlace {
  return {
    sharedId: res.sharedPlaceId as SharedPlaceId,
    coupleId: res.coupleId as CoupleId,
    sharedByMe: res.sharedByMemberId === myId(),
    sharedAt: res.sharedAt,
    readOnly: res.readOnly,
    place: toPlace(res.place),
  };
}

function toSharedCourse(res: SharedCourseResponse): SharedCourse {
  return {
    sharedId: res.sharedCourseId as SharedCourseId,
    coupleId: res.coupleId as CoupleId,
    sharedByMe: res.sharedByMemberId === myId(),
    sharedAt: res.sharedAt,
    readOnly: res.readOnly,
    course: toCourse(res.course),
    placeCount: res.course.places.length,
    structureVersion: null,
  };
}

function toSharedPage<A, B>(res: SharedPageResponse<A>, map: (a: A) => B): SharedPage<B> {
  return {
    items: res.items.map(map),
    hasNext: res.hasNext,
    next: res.hasNext ? String(res.page + 1) : null,
    readOnly: res.readOnly,
    status: res.relationshipStatus,
    graceExpiresAt: res.graceExpiresAt,
  };
}

export const coupleApi = {
  // C01: 생략하면 ACTIVE·GRACE. 실서버는 지금 관계 하나만 준다(/couples/me).
  async list(status?: CoupleStatus[]): Promise<Couple[]> {
    if (!isMockMode()) return srvCouples.list();
    return (await mockCouples.list(status)).items.map(toCouple);
  },

  // C02: 실서버는 재연결 대상 관계를 알아서 찾는다(coupleId를 보내지 않는다).
  async invite(purpose: 'CONNECT' | 'RECONNECT', coupleId?: CoupleId): Promise<Invitation> {
    if (!isMockMode()) return srvCouples.invite(purpose);
    const body = purpose === 'RECONNECT' ? { purpose, coupleId } : { purpose };
    return toInvitation(await mockCouples.invite(body));
  },

  // C03
  async accept(invitationCode: string): Promise<Couple> {
    const code = invitationCode.trim().toUpperCase();
    if (!isMockMode()) return srvCouples.accept(code);
    return toCouple(await mockCouples.accept(code));
  },

  // C05
  async disconnect(id: CoupleId): Promise<Couple> {
    if (!isMockMode()) return srvCouples.disconnect(id);
    return toCouple((await mockCouples.disconnect(id)).couple);
  },

  // C06
  async reconnect(id: CoupleId, invitationCode: string): Promise<Couple> {
    const code = invitationCode.trim().toUpperCase();
    if (!isMockMode()) return srvCouples.reconnect(id, code);
    return toCouple(await mockCouples.reconnect(id, code));
  },
};

const EMPTY_SHARED: SharedPage<SharedPlace> = {
  items: [],
  hasNext: false,
  next: null,
  readOnly: false,
  status: 'ACTIVE',
  graceExpiresAt: null,
};

export const sharedApi = {
  // S01: 실서버에는 공동 장소가 없다. 빈 목록을 준다(화면에서 탭을 숨긴다).
  async places(coupleId: CoupleId, cursor: PageParam = null): Promise<SharedPage<SharedPlace>> {
    if (!isMockMode()) return EMPTY_SHARED;
    return toSharedPage(await mockShared.places(coupleId, mockPage(cursor)), toSharedPlace);
  },
  // S02
  async sharePlace(coupleId: CoupleId, placeId: PlaceId): Promise<SharedPlace> {
    if (!isMockMode()) return srvShared.placeUnsupported();
    return toSharedPlace(await mockShared.sharePlace(coupleId, placeId));
  },
  // S03
  async place(coupleId: CoupleId, id: SharedPlaceId): Promise<SharedPlace> {
    if (!isMockMode()) return srvShared.placeUnsupported();
    return toSharedPlace(await mockShared.place(coupleId, id));
  },
  // S04: scope는 필수, 기본값 없음(TRD 10.2)
  async unsharePlace(coupleId: CoupleId, id: SharedPlaceId, scope: UnshareScope): Promise<void> {
    if (!isMockMode()) return srvShared.placeUnsupported();
    return mockShared.unsharePlace(coupleId, id, scope);
  },
  // S05: 실서버는 지금 관계의 공동 코스(/couples/me/courses)
  async courses(coupleId: CoupleId, cursor: PageParam = null): Promise<SharedPage<SharedCourse>> {
    if (!isMockMode()) return srvShared.courses(cursor);
    return toSharedPage(await mockShared.courses(coupleId, mockPage(cursor)), toSharedCourse);
  },
  // S06
  async shareCourse(coupleId: CoupleId, courseId: CourseId): Promise<SharedCourse> {
    if (!isMockMode()) return srvShared.shareCourse(courseId);
    return toSharedCourse(await mockShared.shareCourse(coupleId, courseId));
  },
  // S07
  async course(coupleId: CoupleId, id: SharedCourseId): Promise<SharedCourse> {
    if (!isMockMode()) return srvShared.course(id);
    return toSharedCourse(await mockShared.course(coupleId, id));
  },
  // S08: mock은 변경분(operations), 실서버는 PATCH(추가·삭제·순서·메뉴)로 바꿔 보낸다.
  async editCourse(
    coupleId: CoupleId,
    id: SharedCourseId,
    req: CourseEditRequest,
    current?: SharedCourse,
  ): Promise<SharedCourse> {
    if (!isMockMode()) return srvShared.editCourse(id, current, req.operations);
    return toSharedCourse(await mockShared.editCourse(coupleId, id, req));
  },
  // S09: 실서버는 범위 없이 공동에서만 뺀다.
  async unshareCourse(coupleId: CoupleId, id: SharedCourseId, scope: UnshareScope): Promise<void> {
    if (!isMockMode()) return srvShared.unshareCourse(id);
    return mockShared.unshareCourse(coupleId, id, scope);
  },
};
