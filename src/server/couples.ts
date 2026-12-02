// 실서버: 커플 연결과 공동 코스 (/couples/*, /couple-invitations, /couple-connections, /shared-courses)
// 공동 장소는 공유(POST /saved-places/{id}/share)와 목록(/couples/me/places)만 있다. 단건 조회·공유 취소는 없다.
import { apiRequest } from '@/lib/apiClient';
import { ApiError } from '@/lib/problem';
import { useAuthStore } from '@/stores/authStore';
import type { CourseEditOperation } from '@/types/api';
import type { CoupleId, CourseId, MemberId, PlaceId, SharedCourseId, SharedPlaceId } from '@/types/ids';
import type {
  Couple,
  Course,
  CoupleStatusModel,
  Invitation,
  PageParam,
  SharedCourse,
  SharedPage,
  SharedPlace,
} from '@/types/model';
import type {
  SrvCouple,
  SrvCoupleStatus,
  SrvInvitation,
  SrvSharedCourse,
  SrvSharedCourseList,
  SrvSharedPlace,
  SrvSharedPlaceList,
} from '@/types/server';

import { srvCourses, srvToCourse } from './courses';

function srvToSharedPlace(p: SrvSharedPlace, coupleId: number, readOnly: boolean): SharedPlace {
  const me = useAuthStore.getState().member?.id ?? null;
  return {
    sharedId: p.sharedPlaceId as SharedPlaceId,
    coupleId: coupleId as CoupleId,
    // 최초 공유자(#111). 예전 데이터는 null
    sharedByMe: p.sharedBy && me !== null ? p.sharedBy.memberId === me : null,
    sharedAt: p.sharedAt,
    readOnly,
    place: {
      // 공동 장소는 보관함 장소 id가 없어서 공동 장소 id를 넣는다(보관함 상세로 가지 않는다).
      id: p.sharedPlaceId as unknown as PlaceId,
      name: p.name,
      address: p.roadAddress || p.address || null,
      jibunAddress: p.address || null,
      coords: { latitude: p.lat, longitude: p.lng },
      sourceUrl: p.placeUrl,
      sharedPlaceId: p.sharedPlaceId as SharedPlaceId,
      providerPlaceId: p.providerPlaceId,
      tags: p.tags ?? [],
      category: p.category,
      favorite: false,
      createdAt: p.sharedAt,
    },
  };
}

const STATUS: Record<SrvCoupleStatus, CoupleStatusModel> = { CONNECTED: 'ACTIVE', GRACE: 'GRACE', ENDED: 'CLOSED' };

function srvToCouple(c: SrvCouple): Couple {
  return {
    id: c.coupleId as CoupleId,
    status: STATUS[c.status] ?? 'CLOSED',
    partner: c.partner ? { id: c.partner.memberId as MemberId, name: c.partner.displayName } : null,
    disconnectedAt: c.disconnectedAt,
    graceExpiresAt: c.graceEndsAt,
    graceDaysLeft: c.status === 'GRACE' ? c.remainingGraceDays ?? 0 : null,
    readOnly: c.sharedReadOnly,
    canReconnect: c.canReconnect,
  };
}

function srvToSharedCourse(res: SrvSharedCourse): SharedCourse {
  const me = useAuthStore.getState().member?.id ?? null;
  return {
    sharedId: res.sharedCourseId as SharedCourseId,
    coupleId: res.coupleId as CoupleId,
    // 최초 공유자(#109). 목록에는 없어서 상세에서만 채운다.
    sharedByMe: res.sharedBy && me !== null ? res.sharedBy.memberId === me : null,
    sharedAt: res.createdAt,
    readOnly: res.readOnly,
    // 공동 코스에는 개인 코스 ID가 없어서 공유 ID를 그대로 쓴다(메모는 SHARED_COURSE로 단다).
    course: srvToCourse(res, res.sharedCourseId),
    placeCount: res.places.length,
    structureVersion: res.structureVersion,
  };
}

async function current(): Promise<Couple | null> {
  const res = await apiRequest<{ couple: SrvCouple | null }>('/couples/me');
  return res.couple ? srvToCouple(res.couple) : null;
}

async function currentOrThrow(): Promise<Couple> {
  const c = await current();
  if (!c) throw new Error('연결 정보를 불러오지 못했어요. 새로 고침해 주세요.');
  return c;
}

export const srvCouples = {
  async list(): Promise<Couple[]> {
    const c = await current();
    return c && c.status !== 'CLOSED' ? [c] : [];
  },

  async invite(purpose: 'CONNECT' | 'RECONNECT'): Promise<Invitation> {
    const res = await apiRequest<SrvInvitation>('/couple-invitations', { method: 'POST', body: { purpose } });
    return { code: res.invitationCode, purpose: res.purpose, expiresAt: res.expiresAt };
  },

  async accept(code: string): Promise<Couple> {
    try {
      await apiRequest('/couple-connections', { method: 'POST', idempotent: true, body: { invitationCode: code } });
    } catch (e) {
      // 서버는 '내 코드 입력'과 '이미 연결됨'을 같은 코드(COUPLE-0409-02)로 준다. 내 코드인지 확인해 문구를 나눈다.
      if (e instanceof ApiError && e.code === 'COUPLE-0409-02') {
        const mine = await apiRequest<{ invitation: SrvInvitation | null }>('/couple-invitations/me', {
          query: { purpose: 'CONNECT' },
        }).catch(() => null);
        const own = mine?.invitation?.invitationCode === code;
        throw new ApiError({
          status: e.status,
          code: e.code,
          reason: own ? 'OWN_INVITATION' : 'ACTIVE_COUPLE_EXISTS',
          serverMessage: e.serverMessage,
        });
      }
      throw e;
    }
    return currentOrThrow();
  },

  async disconnect(id: CoupleId): Promise<Couple> {
    // 본문을 보내면 안 된다.
    await apiRequest(`/couples/${id}/disconnections`, { method: 'POST', idempotent: true });
    return currentOrThrow();
  },

  async reconnect(id: CoupleId, code: string): Promise<Couple> {
    await apiRequest(`/couples/${id}/reconnections`, { method: 'POST', idempotent: true, body: { invitationCode: code } });
    return currentOrThrow();
  },
};

export const srvShared = {
  async courses(cursor: PageParam): Promise<SharedPage<SharedCourse>> {
    const res = await apiRequest<SrvSharedCourseList>('/couples/me/courses', { query: { cursor, size: 20 } });
    return {
      items: res.items.map((i) => ({
        sharedId: i.sharedCourseId as SharedCourseId,
        coupleId: res.coupleId as CoupleId,
        sharedByMe: null,
        sharedAt: i.sharedAt,
        readOnly: res.readOnly,
        // 목록에는 이름·장소 수만 온다. 상세는 들어가서 불러온다.
        course: {
          id: i.sharedCourseId as unknown as CourseId,
          title: i.courseName,
          places: [],
          legMinutes: [],
          amount: { knownTotal: 0, placesWithoutChecked: 0, checkedWithoutAmount: 0, status: 'EMPTY' },
          sharedCourseId: i.sharedCourseId,
          createdAt: i.sharedAt,
        },
        placeCount: i.placeCount,
        structureVersion: null,
      })),
      hasNext: res.hasNext,
      next: res.nextCursor,
      readOnly: res.readOnly,
      status: STATUS[res.relationshipStatus] ?? 'ACTIVE',
      graceExpiresAt: res.graceEndsAt,
    };
  },

  async shareCourse(courseId: CourseId): Promise<SharedCourse> {
    const sharedId = await srvCourses.share(courseId);
    return srvShared.course(sharedId as SharedCourseId);
  },

  async course(id: SharedCourseId): Promise<SharedCourse> {
    return srvToSharedCourse(await apiRequest<SrvSharedCourse>(`/shared-courses/${id}`));
  },

  async editCourse(id: SharedCourseId, current: SharedCourse | undefined, ops: CourseEditOperation[]): Promise<SharedCourse> {
    if (!current) throw new Error('코스를 다시 불러온 뒤 저장해 주세요.');
    await srvCourses.sharedPatch(id, current.course as Course, current.structureVersion, ops);
    return srvShared.course(id);
  },

  async unshareCourse(id: SharedCourseId): Promise<void> {
    await apiRequest<void>(`/shared-courses/${id}`, { method: 'DELETE' });
  },

  async places(cursor: PageParam, size = 20): Promise<SharedPage<SharedPlace>> {
    const res = await apiRequest<SrvSharedPlaceList>('/couples/me/places', { query: { cursor, size } });
    return {
      items: res.items.map((p) => srvToSharedPlace(p, res.coupleId, res.readOnly)),
      hasNext: res.hasNext,
      next: res.nextCursor,
      readOnly: res.readOnly,
      status: STATUS[res.relationshipStatus] ?? 'ACTIVE',
      graceExpiresAt: res.graceEndsAt,
    };
  },

  /** 이미 공유한 장소면 서버가 같은 항목을 200으로 돌려준다. */
  async sharePlace(placeId: PlaceId): Promise<SharedPlace> {
    const p = await apiRequest<SrvSharedPlace>(`/saved-places/${placeId}/share`, { method: 'POST' });
    const page = await srvShared.places(null, 1).catch(() => null);
    return srvToSharedPlace(p, page?.items[0]?.coupleId ?? 0, page?.readOnly ?? false);
  },

  /** 단건 조회 API가 없어서 목록에서 찾는다(최대 500개). */
  async place(id: SharedPlaceId): Promise<SharedPlace> {
    let cursor: PageParam = null;
    for (let i = 0; i < 5; i += 1) {
      const page = await srvShared.places(cursor, 100);
      const found = page.items.find((s) => s.sharedId === id);
      if (found) return found;
      if (!page.hasNext) break;
      cursor = page.next;
    }
    throw new Error('공동 보관함에서 이 장소를 찾지 못했어요.');
  },

  /** 보관함 장소가 공동 보관함에 있는지(카카오 장소 id로 맞춘다). 커플이 아니면 null. */
  async sharedIdOf(providerPlaceId: string | null): Promise<SharedPlaceId | null> {
    if (!providerPlaceId) return null;
    try {
      const page = await srvShared.places(null, 100);
      return page.items.find((s) => s.place.providerPlaceId === providerPlaceId)?.sharedId ?? null;
    } catch {
      return null;
    }
  },

  /** 공동 보관함에서만 뺀다. 각자 보관함은 그대로고, 공동 메모·첨언은 같이 지워진다(#114). */
  async unsharePlace(id: SharedPlaceId): Promise<void> {
    await apiRequest<void>(`/couples/me/places/${id}`, { method: 'DELETE' });
  },
};
