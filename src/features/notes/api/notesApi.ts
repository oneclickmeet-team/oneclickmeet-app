// 비공개 메모와 공동 첨언 API. mock은 TRD(N01~N09), 실서버는 src/server/notes.ts.
import { mockPage } from '@/features/place/api/placeApi';
import { mockComments, mockMemos } from '@/mocks/notes';
import { srvComments, srvMemos } from '@/server/notes';
import { useAuthStore } from '@/stores/authStore';
import { isMockMode } from '@/stores/settingsStore';
import type {
  CommentResponse,
  CommentTargetType,
  MemoResponse,
  MemoTargetType,
  PageResponse,
} from '@/types/api';
import type { CoupleId } from '@/types/ids';
import type { Comment, Memo, Page, PageParam } from '@/types/model';

function toMemo(res: MemoResponse): Memo {
  return { id: res.memoId, content: res.content, createdAt: res.createdAt, updatedAt: res.updatedAt };
}

function toComment(res: CommentResponse): Comment {
  return {
    id: res.commentId,
    authorName: res.author.displayName,
    mine: res.author.memberId === useAuthStore.getState().member?.id,
    content: res.content,
    createdAt: res.createdAt,
    edited: res.updatedAt !== res.createdAt,
  };
}

const toPage = <A, B>(res: PageResponse<A>, map: (a: A) => B): Page<B> => ({
  items: res.items.map(map),
  hasNext: res.hasNext,
  next: res.hasNext ? String(res.page + 1) : null,
});

export const memoApi = {
  // N01
  async list(targetType: MemoTargetType, targetId: number, cursor: PageParam = null): Promise<Page<Memo>> {
    if (!isMockMode()) return srvMemos.list(targetType, targetId);
    return toPage(await mockMemos.list(targetType, targetId, mockPage(cursor)), toMemo);
  },
  // N02
  async create(targetType: MemoTargetType, targetId: number, content: string): Promise<Memo> {
    if (!isMockMode()) return srvMemos.create(targetType, targetId, content);
    return toMemo(await mockMemos.create({ targetType, targetId, content }));
  },
  // N04
  async update(memoId: number, content: string): Promise<Memo> {
    if (!isMockMode()) return srvMemos.update(memoId, content);
    return toMemo(await mockMemos.update(memoId, content));
  },
  // N05
  async remove(memoId: number): Promise<void> {
    if (!isMockMode()) return srvMemos.remove(memoId);
    return mockMemos.remove(memoId);
  },
};

export const commentApi = {
  // N06
  async list(coupleId: CoupleId, targetType: CommentTargetType, targetId: number, cursor: PageParam = null): Promise<Page<Comment>> {
    if (!isMockMode()) return srvComments.list(targetType, targetId);
    return toPage(await mockComments.list(coupleId, targetType, targetId, mockPage(cursor)), toComment);
  },
  // N07
  async create(coupleId: CoupleId, targetType: CommentTargetType, targetId: number, content: string): Promise<Comment> {
    if (!isMockMode()) return srvComments.create(targetType, targetId, content);
    return toComment(await mockComments.create(coupleId, { targetType, targetId, content }));
  },
  // N08
  async update(coupleId: CoupleId, commentId: number, content: string): Promise<Comment> {
    if (!isMockMode()) return srvComments.update(commentId, content);
    return toComment(await mockComments.update(coupleId, commentId, content));
  },
  // N09
  async remove(coupleId: CoupleId, commentId: number): Promise<void> {
    if (!isMockMode()) return srvComments.remove(commentId);
    return mockComments.remove(coupleId, commentId);
  },
};
