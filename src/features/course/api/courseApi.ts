// 코스 추천·저장·편집 API. mock은 TRD(R01, T01~T05), 실서버는 src/server/courses.ts.
import { mockPage, toPage } from '@/features/place/api/placeApi';
import { mockCourses } from '@/mocks/courses';
import { srvCourses } from '@/server/courses';
import { isMockMode } from '@/stores/settingsStore';
import type {
  AmountSummary,
  CourseCreateRequest,
  CourseEditRequest,
  CourseResponse,
  CourseSummary,
  RecommendationRequest,
  RecommendationResponse,
  WalkingLeg,
} from '@/types/api';
import type { CourseId } from '@/types/ids';
import type {
  AmountSummaryModel,
  Course,
  CourseSummaryModel,
  Page,
  PageParam,
  Recommendation,
} from '@/types/model';

function legMinutes(legs: WalkingLeg[]) {
  return [...legs].sort((a, b) => a.fromVisitOrder - b.fromVisitOrder).map((l) => l.estimatedMinutes);
}

function toAmount(a: AmountSummary): AmountSummaryModel {
  return {
    knownTotal: a.knownTotalAmount,
    placesWithoutChecked: a.placesWithoutCheckedItems,
    checkedWithoutAmount: a.checkedItemsWithoutAmount,
    status: a.status,
  };
}

function toRecommendation(res: RecommendationResponse): Recommendation {
  return {
    reason: res.reason,
    courses: res.courses.map((c) => ({
      key: c.candidateKey,
      title: c.title,
      stops: [...c.places]
        .sort((a, b) => a.visitOrder - b.visitOrder)
        .map((p) => ({
          name: p.name,
          address: p.address,
          coords: { latitude: p.latitude, longitude: p.longitude },
        })),
      legMinutes: legMinutes(c.walkingLegs),
    })),
  };
}

export function toCourse(res: CourseResponse): Course {
  return {
    id: res.courseId as CourseId,
    title: res.title,
    places: [...res.places]
      .sort((a, b) => a.visitOrder - b.visitOrder)
      .map((p) => ({
        id: p.coursePlaceId,
        name: p.name,
        address: p.address,
        coords: { latitude: p.latitude, longitude: p.longitude },
        items: p.items.map((i) => ({
          id: i.courseItemId,
          name: i.name,
          twoPersonAmount: i.twoPersonAmount,
          isChecked: i.isChecked,
        })),
        checkedSubtotal: p.checkedSubtotal,
      })),
    legMinutes: legMinutes(res.walkingLegs),
    amount: toAmount(res.amountSummary),
    sharedCourseId: res.sharedCourseId,
    createdAt: res.createdAt,
  };
}

function toSummary(res: CourseSummary): CourseSummaryModel {
  return {
    id: res.courseId as CourseId,
    title: res.title,
    placeCount: res.placeCount,
    amount: toAmount(res.amountSummary),
    shared: res.sharedCourseId !== null,
    createdAt: res.createdAt,
  };
}

export const courseApi = {
  // R01: 결과는 저장되지 않는다. 고른 코스는 T02로 저장한다.
  async recommend(req: RecommendationRequest): Promise<Recommendation> {
    if (!isMockMode()) return srvCourses.recommend(req);
    return toRecommendation(await mockCourses.recommend(req));
  },

  // T02
  async create(req: CourseCreateRequest): Promise<Course> {
    if (!isMockMode()) return srvCourses.create(req);
    return toCourse(await mockCourses.create(req));
  },

  // T01
  async list(query: string | undefined, cursor: PageParam = null): Promise<Page<CourseSummaryModel>> {
    if (!isMockMode()) return srvCourses.list(query, cursor);
    return toPage(await mockCourses.list({ page: mockPage(cursor), query }), toSummary);
  },

  // T03
  async get(id: CourseId): Promise<Course> {
    if (!isMockMode()) return srvCourses.get(id);
    return toCourse(await mockCourses.get(id));
  },

  // T04: mock은 변경분(operations)만, 실서버는 적용한 최종 상태를 통째로(PUT) 보낸다.
  async update(id: CourseId, req: CourseEditRequest, current: Course | undefined): Promise<Course> {
    if (!isMockMode()) {
      if (!current) throw new Error('코스를 다시 불러온 뒤 저장해 주세요.');
      return srvCourses.update(id, current, req.operations);
    }
    return toCourse(await mockCourses.update(id, req));
  },

  // T05
  async remove(id: CourseId): Promise<void> {
    if (!isMockMode()) return srvCourses.remove(id);
    return mockCourses.remove(id);
  },
};
