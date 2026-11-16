// 실서버: 커플 연결과 공동 코스 (/couples/*, /couple-invitations, /couple-connections, /shared-courses)
// 서버에는 장소 공유(공동 장소)가 아직 없다.
import { apiRequest } from '@/lib/apiClient';
import { UnsupportedError } from '@/lib/problem';
import type { CourseEditOperation } from '@/types/api';
import type { CoupleId, CourseId, MemberId, SharedCourseId } from '@/types/ids';
import type { Couple, Course, CoupleStatusModel, Invitation, PageParam, SharedCourse, SharedPage } from '@/types/model';
import type { SrvCouple, SrvCoupleStatus, SrvInvitation, SrvSharedCourse, SrvSharedCourseList } from '@/types/server';

import { srvCourses, srvToCourse } from './courses';

export const PLACE_SHARE_PENDING = '장소 공유는 아직 서버에서 지원하지 않아요. 코스 공유는 쓸 수 있어요.';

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
  return {
    sharedId: res.sharedCourseId as SharedCourseId,
    coupleId: res.coupleId as CoupleId,
    sharedByMe: null,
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
    await apiRequest('/couple-connections', { method: 'POST', idempotent: true, body: { invitationCode: code } });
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

  placeUnsupported(): never {
    throw new UnsupportedError(PLACE_SHARE_PENDING);
  },
};
