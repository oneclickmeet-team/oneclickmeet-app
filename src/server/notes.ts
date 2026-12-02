// 실서버: 비공개 메모(/memos)와 첨언(/comments)
// 메모는 대상마다 하나만 쓸 수 있다(MEMO-0409). 첨언은 공동 코스·공동 장소에 단다.
import { apiRequest } from '@/lib/apiClient';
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

export const srvMemos = {
  async list(targetType: MemoTargetType, targetId: number): Promise<Page<Memo>> {
    const res = await apiRequest<SrvCursorPage<SrvMemo>>('/memos', { query: { targetType, targetId, size: 50 } });
    return { items: res.items.map(toMemo), hasNext: res.hasNext, next: res.nextCursor };
  },
  async create(targetType: MemoTargetType, targetId: number, content: string): Promise<Memo> {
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
        body: { targetType, targetId, content },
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
