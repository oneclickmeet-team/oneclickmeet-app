// 실서버: 비공개 메모(/memos)와 첨언(/comments)
// 메모는 대상마다 하나만 쓸 수 있다(MEMO-0409). 첨언은 공동 코스(SHARED_COURSE)에만 단다.
import { apiRequest } from '@/lib/apiClient';
import { UnsupportedError } from '@/lib/problem';
import type { CommentTargetType, MemoTargetType } from '@/types/api';
import type { Comment, Memo, Page } from '@/types/model';
import type { SrvComment, SrvCursorPage, SrvMemo } from '@/types/server';

const toMemo = (m: SrvMemo): Memo => ({ id: m.memoId, content: m.content, createdAt: m.createdAt, updatedAt: m.updatedAt });

const toComment = (c: SrvComment): Comment => ({
  id: c.commentId,
  authorName: c.author.displayName,
  mine: c.isMine,
  content: c.content,
  createdAt: c.createdAt,
  edited: c.updatedAt !== c.createdAt,
});

function commentTarget(type: CommentTargetType) {
  if (type !== 'SHARED_COURSE') throw new UnsupportedError('공동 장소 첨언은 아직 서버에서 지원하지 않아요.');
  return type;
}

// 서버 메모는 지금 코스(COURSE, SHARED_COURSE)에만 달 수 있다. 장소 메모는 서버가 막아 둔 상태다.
const PLACE_MEMO_PENDING = '장소 메모는 아직 서버에서 지원하지 않아요. 코스 메모는 쓸 수 있어요.';

export const srvMemos = {
  async list(targetType: MemoTargetType, targetId: number): Promise<Page<Memo>> {
    if (targetType === 'PLACE') return { items: [], hasNext: false, next: null };
    const res = await apiRequest<SrvCursorPage<SrvMemo>>('/memos', { query: { targetType, targetId, size: 50 } });
    return { items: res.items.map(toMemo), hasNext: res.hasNext, next: res.nextCursor };
  },
  async create(targetType: MemoTargetType, targetId: number, content: string): Promise<Memo> {
    if (targetType === 'PLACE') throw new UnsupportedError(PLACE_MEMO_PENDING);
    return toMemo(
      await apiRequest<SrvMemo>('/memos', { method: 'POST', idempotent: true, body: { targetType, targetId, content } }),
    );
  },
  async update(memoId: number, content: string): Promise<Memo> {
    return toMemo(await apiRequest<SrvMemo>(`/memos/${memoId}`, { method: 'PATCH', body: { content } }));
  },
  async remove(memoId: number): Promise<void> {
    await apiRequest<void>(`/memos/${memoId}`, { method: 'DELETE' });
  },
};

export const srvComments = {
  async list(targetType: CommentTargetType, targetId: number): Promise<Page<Comment>> {
    if (targetType !== 'SHARED_COURSE') return { items: [], hasNext: false, next: null };
    const res = await apiRequest<SrvCursorPage<SrvComment>>('/comments', {
      query: { targetType, targetId, size: 50 },
    });
    return { items: res.items.map(toComment), hasNext: res.hasNext, next: res.nextCursor };
  },
  async create(targetType: CommentTargetType, targetId: number, content: string): Promise<Comment> {
    return toComment(
      await apiRequest<SrvComment>('/comments', {
        method: 'POST',
        idempotent: true,
        body: { targetType: commentTarget(targetType), targetId, content },
      }),
    );
  },
  async update(commentId: number, content: string): Promise<Comment> {
    return toComment(await apiRequest<SrvComment>(`/comments/${commentId}`, { method: 'PATCH', body: { content } }));
  },
  async remove(commentId: number): Promise<void> {
    await apiRequest<void>(`/comments/${commentId}`, { method: 'DELETE' });
  },
};
