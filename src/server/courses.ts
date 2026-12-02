// 실서버: 코스 추천·저장·수정 (/recommendations/courses, /courses, /shared-courses)
// 서버 코스 수정은 PUT 전체 교체라서, 앱의 편집 명령(operations)을 먼저 최종 상태로 적용한 뒤 보낸다.
import { apiRequest } from '@/lib/apiClient';
import { UnsupportedError } from '@/lib/problem';
import { walkMinutes } from '@/lib/walking';
import type {
  CourseCreateRequest,
  CourseEditOperation,
  CourseItemInput,
  PlaceWithItems,
  RecommendationRequest,
} from '@/types/api';
import type { CourseId } from '@/types/ids';
import type { AmountSummaryModel, Course, CourseSummaryModel, Page, PageParam, Recommendation } from '@/types/model';
import type {
  SrvCourse,
  SrvCourseListItem,
  SrvCoursePlace,
  SrvCursorPage,
  SrvMenuInput,
  SrvPlaceSnapshot,
  SrvRecommendation,
  SrvSavedPlace,
  SrvSharedCourse,
  SrvUpdateCourse,
  SrvUpdateSharedCourse,
} from '@/types/server';

// ---- 변환

/** 금액을 비웠으면 null을 보낸다(0원과 구분). 키는 꼭 있어야 한다. */
const toMenuInput = (i: CourseItemInput, menuId: number | null = null): SrvMenuInput => ({
  menuId,
  menuName: i.name.trim(),
  price: i.twoPersonAmount ?? null,
  selected: i.isChecked,
});

function toAmount(
  total: number,
  placesWithout: number,
  anySelected: boolean,
  checkedWithoutAmount: number,
): AmountSummaryModel {
  return {
    knownTotal: total,
    placesWithoutChecked: placesWithout,
    checkedWithoutAmount,
    status: !anySelected ? 'EMPTY' : placesWithout > 0 || checkedWithoutAmount > 0 ? 'PARTIAL' : 'COMPLETE',
  };
}

function placesOf(places: SrvCoursePlace[]): Course['places'] {
  return places.map((p) => ({
    id: p.coursePlaceId,
    name: p.placeName,
    address: p.address ?? null,
    coords: { latitude: p.latitude ?? 0, longitude: p.longitude ?? 0 },
    providerPlaceId: p.providerPlaceId ?? null,
    savedPlaceId: p.placeId,
    items: p.menuList.map((m) => ({ id: m.menuId, name: m.menuName, twoPersonAmount: m.price, isChecked: m.selected })),
    checkedSubtotal: p.selectedSubtotal,
  }));
}

function legsOf(places: SrvCoursePlace[]): number[] {
  return places.slice(1).map((p, i) => {
    if (p.estimatedWalkingMinutesFromPrevious !== null) return p.estimatedWalkingMinutesFromPrevious;
    const a = places[i];
    return a.latitude !== null && a.longitude !== null && p.latitude !== null && p.longitude !== null
      ? walkMinutes({ latitude: a.latitude, longitude: a.longitude }, { latitude: p.latitude, longitude: p.longitude })
      : 0;
  });
}

export function srvToCourse(c: SrvCourse | SrvSharedCourse, id: number): Course {
  const anySelected = c.places.some((p) => p.menuList.some((m) => m.selected));
  return {
    id: id as CourseId,
    title: c.courseName,
    places: placesOf(c.places),
    legMinutes: legsOf(c.places),
    amount: toAmount(
      c.selectedTotalPrice,
      c.placesWithoutSelectedMenusCount,
      anySelected,
      c.places.reduce((n, p) => n + p.menuList.filter((m) => m.selected && m.price === null).length, 0),
    ),
    // 서버는 공유 여부(isShared)만 알려 주고 공동 코스 ID는 안 준다.
    sharedCourseId: null,
    shared: c.isShared,
    createdAt: c.createdAt,
  };
}

function toRecommendation(res: SrvRecommendation): Recommendation {
  return {
    reason: res.reason,
    courses: res.courses.map((c) => {
      const places = [...c.places].sort((a, b) => a.order - b.order);
      return {
        key: c.candidateKey,
        title: c.title,
        stops: places.map((p) => ({
          name: p.name,
          address: p.roadAddress || p.address,
          coords: { latitude: p.lat, longitude: p.lng },
          providerPlaceId: p.providerPlaceId,
          savedPlaceId: p.savedPlaceId,
        })),
        legMinutes: places
          .slice(1)
          .map((p, i) =>
            p.walkMinutesFromPrevious ??
            walkMinutes(
              { latitude: places[i].lat, longitude: places[i].lng },
              { latitude: p.lat, longitude: p.lng },
            ),
          ),
      };
    }),
  };
}

const snapshotOf = (p: { name: string; address: string | null; latitude: number; longitude: number; providerPlaceId?: string | null }): SrvPlaceSnapshot => ({
  providerPlaceId: p.providerPlaceId ?? null,
  name: p.name,
  address: p.address,
  lat: p.latitude,
  lng: p.longitude,
});

// ---- 편집 명령 → 최종 상태

interface EditPlace {
  coursePlaceId: number | null;
  clientKey: string | null;
  snapshot: PlaceWithItems | null;
  menus: (SrvMenuInput & { menuId: number | null })[];
}

interface EditState {
  title: string;
  places: EditPlace[];
}

function stateOf(course: Course): EditState {
  return {
    title: course.title,
    places: course.places.map((p) => ({
      coursePlaceId: p.id,
      clientKey: null,
      snapshot: null,
      menus: p.items.map((i) => toMenuInput(i, i.id)),
    })),
  };
}

const newPlace = (key: string, place: PlaceWithItems): EditPlace => ({
  coursePlaceId: null,
  clientKey: key,
  snapshot: place,
  menus: place.items.map((i) => toMenuInput(i)),
});

/** 앱의 편집 명령을 순서대로 적용한 최종 상태. 서버는 이 상태를 통째로 받는다. */
export function applyOperations(course: Course, ops: CourseEditOperation[]): EditState {
  const s = stateOf(course);
  const findPlace = (id: number) => s.places.find((p) => p.coursePlaceId === id);
  const findMenu = (menuId: number) => {
    for (const p of s.places) {
      const i = p.menus.findIndex((m) => m.menuId === menuId);
      if (i >= 0) return { place: p, index: i };
    }
    return null;
  };
  for (const op of ops) {
    switch (op.type) {
      case 'UPDATE_TITLE':
        s.title = op.title;
        break;
      case 'ADD_PLACE':
        s.places.push(newPlace(op.clientPlaceKey, op.place));
        break;
      case 'REPLACE_PLACE': {
        const i = s.places.findIndex((p) => p.coursePlaceId === op.coursePlaceId);
        if (i >= 0) s.places[i] = newPlace(op.clientPlaceKey, op.place);
        break;
      }
      case 'REMOVE_PLACE':
        s.places = s.places.filter((p) => p.coursePlaceId !== op.coursePlaceId);
        break;
      case 'REORDER_PLACES':
        s.places = op.places
          .map((r) =>
            'coursePlaceId' in r
              ? s.places.find((p) => p.coursePlaceId === r.coursePlaceId)
              : s.places.find((p) => p.clientKey === r.clientPlaceKey),
          )
          .filter((p): p is EditPlace => p !== undefined);
        break;
      case 'ADD_ITEM':
        findPlace(op.coursePlaceId)?.menus.push(toMenuInput(op.item));
        break;
      case 'UPDATE_ITEM': {
        const hit = findMenu(op.courseItemId);
        if (!hit) break;
        const m = hit.place.menus[hit.index];
        hit.place.menus[hit.index] = {
          ...m,
          ...(op.name !== undefined ? { menuName: op.name.trim() } : {}),
          ...(op.twoPersonAmount !== undefined ? { price: op.twoPersonAmount ?? null } : {}),
          ...(op.isChecked !== undefined ? { selected: op.isChecked } : {}),
        };
        break;
      }
      case 'REMOVE_ITEM': {
        const hit = findMenu(op.courseItemId);
        if (hit) hit.place.menus.splice(hit.index, 1);
        break;
      }
    }
  }
  return s;
}

function toUpdateBody(s: EditState): SrvUpdateCourse {
  return {
    courseName: s.title.trim(),
    places: s.places.map((p) =>
      p.coursePlaceId !== null
        ? { coursePlaceId: p.coursePlaceId, menuList: p.menus }
        : { coursePlaceId: null, placeSnapshot: snapshotOf(p.snapshot!), menuList: p.menus },
    ),
  };
}

/** 공동 코스는 PATCH로 바뀐 부분만 보낸다. 새 장소는 내 보관함 장소(placeId)만 넣을 수 있다. */
function toSharedPatch(original: Course, s: EditState, structureVersion: number | null): SrvUpdateSharedCourse {
  const body: SrvUpdateSharedCourse = {};
  if (s.title.trim() !== original.title) body.courseName = s.title.trim();
  if (structureVersion !== null) body.baseStructureVersion = structureVersion;

  // clientPlaceKey는 서버가 UUID를 요구한다.
  const keyMap = new Map<string, string>();
  const uuidOf = (k: string) => {
    if (!keyMap.has(k)) keyMap.set(k, uuidLike());
    return keyMap.get(k)!;
  };

  const kept = new Set(s.places.filter((p) => p.coursePlaceId !== null).map((p) => p.coursePlaceId!));
  const deletes = original.places.filter((p) => !kept.has(p.id)).map((p) => p.id);
  const adds = s.places.filter((p) => p.coursePlaceId === null);
  for (const a of adds) {
    if (!a.snapshot?.savedPlaceId) {
      throw new UnsupportedError('공동 코스에는 내 보관함에 저장한 장소만 새로 넣을 수 있어요.');
    }
  }
  if (deletes.length) body.placeDeletes = deletes;
  if (adds.length) body.placeAdds = adds.map((a) => ({ clientPlaceKey: uuidOf(a.clientKey!), placeId: a.snapshot!.savedPlaceId! }));
  const origOrder = original.places.map((p) => p.id).join(',');
  const newOrder = s.places.map((p) => p.coursePlaceId ?? `k${p.clientKey}`).join(',');
  if (adds.length || deletes.length || origOrder !== newOrder) {
    body.placeOrder = s.places.map((p) =>
      p.coursePlaceId !== null ? { coursePlaceId: p.coursePlaceId } : { clientPlaceKey: uuidOf(p.clientKey!) },
    );
  }

  const upserts: NonNullable<SrvUpdateSharedCourse['menuUpserts']> = [];
  const menuDeletes: number[] = [];
  for (const p of s.places) {
    const ref = p.coursePlaceId !== null ? { coursePlaceId: p.coursePlaceId } : { clientPlaceKey: uuidOf(p.clientKey!) };
    const orig = p.coursePlaceId !== null ? original.places.find((o) => o.id === p.coursePlaceId) : undefined;
    for (const m of p.menus) {
      const before = m.menuId !== null ? orig?.items.find((i) => i.id === m.menuId) : undefined;
      const changed =
        !before ||
        before.name !== m.menuName ||
        (before.twoPersonAmount ?? null) !== m.price ||
        before.isChecked !== m.selected;
      if (changed) upserts.push({ ...ref, ...m });
    }
    if (orig) {
      const left = new Set(p.menus.map((m) => m.menuId));
      for (const i of orig.items) if (!left.has(i.id)) menuDeletes.push(i.id);
    }
  }
  if (upserts.length) body.menuUpserts = upserts;
  if (menuDeletes.length) body.menuDeletes = menuDeletes;
  return body;
}

function uuidLike() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

// ---- 호출

export const srvCourses = {
  async recommend(req: RecommendationRequest, excludeKeys: string[] = []): Promise<Recommendation> {
    const a = req.anchor;
    if (a.type === 'PLACE' && a.source === 'SHARED') {
      throw new UnsupportedError('공동 보관함 장소를 기준으로 한 추천은 아직 서버에서 지원하지 않아요.');
    }
    const res = await apiRequest<SrvRecommendation>('/recommendations/courses', {
      method: 'POST',
      body: {
        anchor: a.type === 'REGION' ? { type: 'REGION', regionId: a.regionId } : { type: 'PLACE', placeId: a.placeId },
        placeCount: req.placeCount,
        categorySequence: req.categorySequence,
        ...(a.type === 'PLACE' ? { requiredPlaceOrder: req.requiredPlaceOrder } : {}),
        ...(excludeKeys.length ? { excludeCandidateKeys: excludeKeys.slice(0, 50) } : {}),
      },
      timeoutMs: 30_000,
    });
    return toRecommendation(res);
  },

  async create(req: CourseCreateRequest): Promise<Course> {
    const places = [...req.places].sort((a, b) => a.visitOrder - b.visitOrder);
    const res = await apiRequest<{ courseId: number }>('/courses', {
      method: 'POST',
      idempotent: true,
      body: {
        courseName: req.title.trim(),
        places: places.map((p) => ({ placeSnapshot: snapshotOf(p), menuList: p.items.map((i) => toMenuInput(i)) })),
      },
    });
    return srvCourses.get(res.courseId as CourseId);
  },

  async list(query: string | undefined, cursor: PageParam): Promise<Page<CourseSummaryModel>> {
    const res = await apiRequest<SrvCursorPage<SrvCourseListItem>>('/courses', { query: { cursor, size: 20 } });
    const q = query?.replace(/\s+/g, '') ?? '';
    return {
      items: res.items
        .filter((c) => !q || c.courseName.replace(/\s+/g, '').includes(q))
        .map((c) => ({
          id: c.courseId as CourseId,
          title: c.courseName,
          placeCount: c.placeCount,
          amount: null,
          shared: c.isShared ?? false,
          createdAt: c.createdAt,
        })),
      hasNext: res.hasNext,
      next: res.nextCursor,
    };
  },

  async get(id: CourseId): Promise<Course> {
    return srvToCourse(await apiRequest<SrvCourse>(`/courses/${id}`), id);
  },

  async update(id: CourseId, current: Course, ops: CourseEditOperation[]): Promise<Course> {
    const state = applyOperations(current, ops);
    await apiRequest<{ courseId: number }>(`/courses/${id}`, { method: 'PUT', idempotent: true, body: toUpdateBody(state) });
    return srvCourses.get(id);
  },

  async remove(id: CourseId): Promise<void> {
    await apiRequest<void>(`/courses/${id}`, { method: 'DELETE' });
  },

  async share(id: CourseId): Promise<number> {
    const res = await apiRequest<{ sharedCourseId: number }>(`/courses/${id}/shares`, { method: 'POST', idempotent: true });
    return res.sharedCourseId;
  },

  async sharedPatch(sharedId: number, current: Course, structureVersion: number | null, ops: CourseEditOperation[]) {
    const state = applyOperations(current, ops);
    // 공동 코스에는 보관함 장소만 넣을 수 있다. 근처 검색에서 고른 장소는 내 보관함에 먼저 저장한다.
    for (const p of state.places) {
      const snap = p.snapshot;
      if (p.coursePlaceId === null && snap && !snap.savedPlaceId && snap.candidate) {
        const saved = await apiRequest<SrvSavedPlace>('/saved-places', { method: 'POST', body: snap.candidate });
        p.snapshot = { ...snap, savedPlaceId: saved.savedPlaceId };
      }
    }
    const body = toSharedPatch(current, state, structureVersion);
    await apiRequest(`/shared-courses/${sharedId}`, { method: 'PATCH', idempotent: true, body });
  },
};
