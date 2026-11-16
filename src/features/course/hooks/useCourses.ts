import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { CourseCreateRequest, CourseEditRequest, RecommendationRequest } from '@/types/api';
import type { CourseId } from '@/types/ids';
import type { Course, PageParam } from '@/types/model';

import { courseApi } from '../api/courseApi';

export const courseKeys = {
  all: ['courses'] as const,
  list: (query?: string) => ['courses', { query: query ?? '' }] as const,
  detail: (id: CourseId) => ['course', id] as const,
};

// R01은 POST지만 저장 부작용이 없는 분석 호출이라 mutation으로 부른다(설계서 8장).
export function useRecommend() {
  return useMutation({ mutationFn: (req: RecommendationRequest) => courseApi.recommend(req) });
}

export function useCreateCourse() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (req: CourseCreateRequest) => courseApi.create(req),
    onSuccess: (course) => {
      queryClient.setQueryData(courseKeys.detail(course.id), course);
      return queryClient.invalidateQueries({ queryKey: courseKeys.all });
    },
  });
}

export function useCourseList(query?: string) {
  return useInfiniteQuery({
    queryKey: courseKeys.list(query),
    queryFn: ({ pageParam }) => courseApi.list(query || undefined, pageParam),
    initialPageParam: null as PageParam,
    getNextPageParam: (last) => (last.hasNext ? last.next : undefined),
  });
}

export function useCourse(id: CourseId | null) {
  return useQuery({
    queryKey: courseKeys.detail(id ?? (0 as CourseId)),
    queryFn: () => courseApi.get(id!),
    enabled: id !== null,
  });
}

export function useUpdateCourse(id: CourseId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (req: CourseEditRequest) =>
      courseApi.update(id, req, queryClient.getQueryData<Course>(courseKeys.detail(id))),
    onSuccess: (course) => {
      queryClient.setQueryData(courseKeys.detail(id), course);
      // 공유 중인 코스면 공동 코스와 활동 기록에도 반영된다.
      if (course.sharedCourseId !== null) void queryClient.invalidateQueries({ queryKey: ['couples'] });
      return queryClient.invalidateQueries({ queryKey: courseKeys.all });
    },
    // 다른 사람이 먼저 구조를 바꿨으면(409) 최신 코스를 다시 불러온다(TRD 9.3-7).
    onError: () => queryClient.invalidateQueries({ queryKey: courseKeys.detail(id) }),
  });
}

export function useDeleteCourse() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: CourseId) => courseApi.remove(id),
    onSuccess: (_d, id) => {
      queryClient.removeQueries({ queryKey: courseKeys.detail(id) });
      return queryClient.invalidateQueries({ queryKey: courseKeys.all });
    },
  });
}
