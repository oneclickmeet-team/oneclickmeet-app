import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { CandidateSearchParams, PlaceInput, PlaceListParams } from '@/types/api';
import { useSettingsStore } from '@/stores/settingsStore';
import type { PlaceId } from '@/types/ids';
import type { PageParam } from '@/types/model';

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
