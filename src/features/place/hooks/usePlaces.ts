import { type InfiniteData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { CandidateSearchParams, PlaceInput, PlaceListParams } from '@/types/api';
import { useSettingsStore } from '@/stores/settingsStore';
import type { PlaceId } from '@/types/ids';
import type { Page, PageParam, Place } from '@/types/model';

import { placeApi } from '../api/placeApi';

// queryKey는 설계서 8장 표를 따른다.
export const placeKeys = {
  all: ['places'] as const,
  list: (filters: Omit<PlaceListParams, 'page'>) => ['places', filters] as const,
  detail: (id: PlaceId) => ['place', id] as const,
  candidates: (params: CandidateSearchParams) => ['place-candidates', params] as const,
  regions: ['regions'] as const,
};

export function useRegions() {
  return useQuery({
    queryKey: placeKeys.regions,
    queryFn: () => placeApi.regions(),
    staleTime: Infinity,
  });
}

export function usePlaceList(filters: Omit<PlaceListParams, 'page'> = {}) {
  return useInfiniteQuery({
    queryKey: placeKeys.list(filters),
    queryFn: ({ pageParam }) => placeApi.list(filters, pageParam),
    initialPageParam: null as PageParam,
    getNextPageParam: (last) => (last.hasNext ? last.next : undefined),
  });
}

export function usePlace(id: PlaceId | null) {
  return useQuery({
    queryKey: placeKeys.detail(id ?? (0 as PlaceId)),
    queryFn: () => placeApi.get(id!),
    enabled: id !== null,
  });
}

export function useCandidateSearch(params: CandidateSearchParams & { nearText?: string }, enabled = true) {
  const mock = useSettingsStore((s) => s.useMock);
  // 실서버 검색은 검색어가 필수라 좌표만으로는 부르지 않는다(지역 칩은 지역 이름을 검색어로 쓴다).
  const hasInput =
    Boolean(params.query?.trim()) || params.regionId !== undefined || (mock && params.latitude !== undefined);
  return useQuery({
    queryKey: [...placeKeys.candidates(params), mock] as const,
    queryFn: () => placeApi.searchCandidates({ size: 15, ...params }),
    enabled: enabled && hasInput,
    staleTime: 60_000,
  });
}

export function useRecognizeLink() {
  return useMutation({ mutationFn: placeApi.recognizeLink });
}

export function useRecognizeImage() {
  return useMutation({ mutationFn: placeApi.recognizeImage });
}

export function useCreatePlace() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: PlaceInput) => placeApi.create(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: placeKeys.all }),
  });
}

export function useUpdatePlace(id: PlaceId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Partial<PlaceInput>) => placeApi.update(id, input),
    onSuccess: (place) => {
      queryClient.setQueryData(placeKeys.detail(id), place);
      void queryClient.invalidateQueries({ queryKey: placeKeys.all });
      // 공유 중이면 공동 보관함에도 반영된다(TRD 7.1).
      if (place.sharedPlaceId !== null) void queryClient.invalidateQueries({ queryKey: ['couples'] });
    },
  });
}

/** 하트는 바로 바뀐 것처럼 보이게 하고, 실패하면 되돌린다. */
export function useToggleFavorite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, favorite }: { id: PlaceId; favorite: boolean }) => placeApi.setFavorite(id, favorite),
    onMutate: ({ id, favorite }) => {
      const prev = queryClient.getQueryData<Place>(placeKeys.detail(id));
      if (prev) queryClient.setQueryData<Place>(placeKeys.detail(id), { ...prev, favorite });
      // 보관함 목록도 바로 바꿔 둔다. 끝나면 다시 받아온다.
      queryClient.setQueriesData<InfiniteData<Page<Place>>>({ queryKey: placeKeys.all }, (data) =>
        data?.pages
          ? {
              ...data,
              pages: data.pages.map((pg) => ({
                ...pg,
                items: pg.items.map((p) => (p.id === id ? { ...p, favorite } : p)),
              })),
            }
          : data,
      );
      return { prev };
    },
    onError: (_e, { id }, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(placeKeys.detail(id), ctx.prev);
    },
    onSuccess: (place, { id }) => queryClient.setQueryData(placeKeys.detail(id), place),
    onSettled: () => queryClient.invalidateQueries({ queryKey: placeKeys.all }),
  });
}

export function useDeletePlace() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: PlaceId) => placeApi.remove(id),
    onSuccess: (_data, id) => {
      queryClient.removeQueries({ queryKey: placeKeys.detail(id) });
      return queryClient.invalidateQueries({ queryKey: placeKeys.all });
    },
  });
}
