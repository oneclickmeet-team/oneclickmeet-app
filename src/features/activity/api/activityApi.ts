// 활동 기록과 알림. mock은 TRD(H01~H03), 실서버는 src/server/activity.ts.
import { mockPage } from '@/features/place/api/placeApi';
import { mockActivity } from '@/mocks/activity';
import { srvActivity } from '@/server/activity';
import { useAuthStore } from '@/stores/authStore';
import { isMockMode } from '@/stores/settingsStore';
import type { ActivityResponse, CommentTargetType, NotificationResponse, PageResponse } from '@/types/api';
import type { CoupleId } from '@/types/ids';
import type { ActivityItem, NotificationItem, Page, PageParam } from '@/types/model';

import { activitySentence } from '../lib/activityText';

function toActivity(res: ActivityResponse): ActivityItem {
  const me = useAuthStore.getState().member?.id;
  const mine = res.actor !== null && res.actor.memberId === me;
  const actorName = res.actor?.displayName ?? null;
  return {
    id: res.activityId,
    actorName,
    mine,
    text: activitySentence(res.actionType, actorName, mine),
    targetLabel: res.targetLabel,
    accessible: res.targetAccessible,
    occurredAt: res.occurredAt,
  };
}

function hrefOf(res: NotificationResponse): NotificationItem['href'] {
  if (!res.target || !res.targetAccessible) return null;
  const { coupleId, targetId } = res.target;
  return res.target.targetType === 'SHARED_PLACE'
    ? `/couples/${coupleId}/places/${targetId}`
    : `/couples/${coupleId}/courses/${targetId}`;
}

function toNotification(res: NotificationResponse): NotificationItem {
  return {
    id: res.notificationId,
    message: res.message,
    href: hrefOf(res),
    hasTarget: res.target !== null,
    read: res.readAt !== null,
    createdAt: res.createdAt,
  };
}

const toPage = <A, B>(res: PageResponse<A>, map: (a: A) => B): Page<B> => ({
  items: res.items.map(map),
  hasNext: res.hasNext,
  next: res.hasNext ? String(res.page + 1) : null,
});

export const activityApi = {
  // H01: 실서버는 커플 구분 없이 내 활동 기록 전체를 준다. 대상이 있으면 앱에서 거른다.
  async activities(
    coupleId: CoupleId,
    params: { size?: number; targetType?: CommentTargetType; targetId?: number } = {},
  ): Promise<Page<ActivityItem>> {
    if (!isMockMode()) return srvActivity.activities(params);
    return toPage(await mockActivity.activities(coupleId, { ...params, page: 0 }), toActivity);
  },

  // H02: 실서버 응답에는 읽지 않은 수(unreadCount)가 같이 온다.
  async notifications(
    params: { size?: number; unreadOnly?: boolean } = {},
    cursor: PageParam = null,
  ): Promise<Page<NotificationItem> & { unreadCount?: number }> {
    if (!isMockMode()) return srvActivity.notifications(params, cursor);
    return toPage(await mockActivity.notifications({ ...params, page: mockPage(cursor) }), toNotification);
  },

  // H03
  async markRead(id: number): Promise<NotificationItem> {
    if (!isMockMode()) return srvActivity.markRead(id);
    return toNotification(await mockActivity.markRead(id, true));
  },
};
