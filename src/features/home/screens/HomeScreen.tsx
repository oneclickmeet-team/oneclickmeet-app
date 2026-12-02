import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { useUnreadCount } from '@/features/activity/hooks/useActivity';
import { useCurrentCouple } from '@/features/couple/hooks/useCouple';
import { useCourseList } from '@/features/course/hooks/useCourses';
import { PlaceRow } from '@/features/place/components/PlaceRow';
import { usePlaceList } from '@/features/place/hooks/usePlaces';
import { useAuthStore } from '@/stores/authStore';
import { cardShadow, colors, fontSize, radius, spacing } from '@/theme';

// 홈 (Figma V3 "홈 · 미연결 / 콘텐츠 있음"). 홈 전용 API는 없다(TRD 13): 최근 장소·코스는 목록 API를 작게 부른다.
export function HomeScreen() {
  const router = useRouter();
  const member = useAuthStore((s) => s.member);
  const { couple } = useCurrentCouple();
  const recent = usePlaceList({ size: 3 });
  const places = recent.data?.pages[0]?.items ?? [];
  const courses = useCourseList().data?.pages[0]?.items.slice(0, 2) ?? [];
  const unread = useUnreadCount();

  return (
    <Screen>
      <View style={styles.top}>
        <View style={styles.flex}>
          <Text style={styles.heading}>오늘은 어디 갈까요?</Text>
          <Text style={styles.sub}>{member?.displayName ? `${member.displayName}님, 저장해 둔 곳으로 코스를 짜 봐요` : ' '}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`알림 ${unread.count}개`}
          onPress={() => router.push('/notifications')}
          style={styles.bell}
          hitSlop={8}
        >
          <Text style={styles.bellIcon}>🔔</Text>
          {unread.count > 0 ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{unread.label}</Text>
            </View>
          ) : null}
        </Pressable>
      </View>

      {!couple ? (
        <Pressable style={styles.coupleCard} onPress={() => router.push('/couple')} accessibilityRole="button">
          <Text style={styles.coupleTitle}>커플 연결하기 ›</Text>
          <Text style={styles.coupleDesc}>개인 저장·추천은 지금도 이용할 수 있어요.</Text>
        </Pressable>
      ) : null}

      <View style={styles.actions}>
        <Button title="장소 추가하기" onPress={() => router.push('/place/add')} />
        <Button title="코스 추천받기" variant="secondary" onPress={() => router.push('/courses/builder')} />
      </View>

      {courses.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>최근 저장한 코스</Text>
          {courses.map((c) => (
            <Pressable
              key={c.id}
              style={({ pressed }) => [styles.courseCard, pressed && styles.pressed]}
              onPress={() => router.push(`/courses/${c.id}`)}
              accessibilityRole="button"
            >
              <Text style={styles.courseTitle}>{c.title}</Text>
              <Text style={styles.courseSub}>
                {c.placeCount}곳 · {c.shared ? '공유한 코스' : '개인 코스'}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>최근 저장한 장소</Text>
          <Pressable onPress={() => router.push('/storage')} hitSlop={8}>
            <Text style={styles.more}>전체 보기 ›</Text>
          </Pressable>
        </View>
        {places.length === 0 && !recent.isPending ? (
          <Text style={styles.empty}>아직 저장한 장소가 없어요. 인스타·네이버지도에서 공유하거나 직접 추가해 보세요.</Text>
        ) : (
          places.map((p) => <PlaceRow key={p.id} place={p} onPress={() => router.push(`/place/${p.id}`)} />)
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, marginTop: spacing.sm },
  heading: { fontSize: fontSize.heading, fontWeight: '800', color: colors.text },
  sub: { fontSize: 14, color: colors.textSub, marginTop: 2 },
  bell: { padding: spacing.xs },
  bellIcon: { fontSize: 22 },
  badge: {
    position: 'absolute',
    top: -2,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  badgeText: { fontSize: 10, fontWeight: '800', color: colors.white },
  coupleCard: { backgroundColor: colors.primarySoft, borderRadius: radius.md, padding: spacing.lg, gap: spacing.sm },
  coupleTitle: { fontSize: fontSize.body, fontWeight: '700', color: colors.primary },
  coupleDesc: { fontSize: 14, color: colors.textSub },
  actions: { gap: spacing.md },
  section: { gap: spacing.sm },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { fontSize: fontSize.title, fontWeight: '800', color: colors.text },
  more: { fontSize: fontSize.caption, color: colors.primary },
  courseCard: { backgroundColor: colors.surface, borderRadius: radius.md, padding: spacing.lg, gap: spacing.sm, ...cardShadow },
  courseTitle: { fontSize: fontSize.body, fontWeight: '700', color: colors.text },
  courseSub: { fontSize: 14, color: colors.textSub },
  pressed: { opacity: 0.7 },
  empty: { fontSize: 14, color: colors.textSub, lineHeight: 20, paddingVertical: spacing.md },
});
