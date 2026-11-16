// 실서버: 활동 기록(/activities)과 알림(/notifications)
// 서버 활동 기록은 커플 단위가 아니라 내 기록 전체다. 종류도 코스 관련 4가지뿐이다.
import { apiRequest } from '@/lib/apiClient';
import type { CommentTargetType } from '@/types/api';
import type { ActivityItem, NotificationItem, Page, PageParam } from '@/types/model';
import type { SrvActivity, SrvCursorPage, SrvNotification, SrvNotificationList } from '@/types/server';

function toActivity(a: SrvActivity): ActivityItem {
  return {
    id: a.activityId,
    actorName: null,
    mine: false,
    // 서버가 만든 요약 문장을 그대로 쓴다.
    text: a.summary,
    targetLabel: null,
    accessible: true,
    occurredAt: a.createdAt,
  };
}

function hrefOf(n: SrvNotification): NotificationItem['href'] {
  // 공동 코스 알림만 화면으로 이동한다. 커플 ID는 경로용이라 0을 넣고 화면이 /couples/me 기준으로 연다.
  if (n.targetType === 'SHARED_COURSE' && n.type !== 'COURSE_SHARE_CANCELED' && n.type !== 'COURSE_DELETED') {
    return `/couples/0/courses/${n.targetId}`;
  }
  return null;
}

function toNotification(n: SrvNotification): NotificationItem {
  const href = hrefOf(n);
  return {
    id: n.notificationId,
    message: n.body ? `${n.title} · ${n.body}` : n.title,
    href,
    hasTarget: href !== null,
    read: n.read,
    createdAt: n.createdAt,
  };
}

export const srvActivity = {
  async activities(params: { size?: number; targetType?: CommentTargetType; targetId?: number }): Promise<Page<ActivityItem>> {
    const res = await apiRequest<SrvCursorPage<SrvActivity>>('/activities', { query: { size: params.size ?? 20 } });
    const items = params.targetType
      ? res.items.filter((a) => a.targetType === params.targetType && a.targetId === params.targetId)
      : res.items;
    return { items: items.map(toActivity), hasNext: res.hasNext, next: res.nextCursor };
  },

  async notifications(params: { size?: number; unreadOnly?: boolean }, cursor: PageParam): Promise<Page<NotificationItem> & { unreadCount: number }> {
    const res = await apiRequest<SrvNotificationList>('/notifications', { query: { cursor, size: params.size ?? 20 } });
    const items = params.unreadOnly ? res.items.filter((n) => !n.read) : res.items;
    return { items: items.map(toNotification), hasNext: res.hasNext, next: res.nextCursor, unreadCount: res.unreadCount };
  },

  async markRead(id: number): Promise<NotificationItem> {
    return toNotification(await apiRequest<SrvNotification>(`/notifications/${id}/read`, { method: 'PATCH' }));
  },
};
