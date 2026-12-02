import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { Screen } from '@/components/Screen';
import { cardShadow, colors, fontSize, radius, spacing } from '@/theme';

import { StopList } from '../components/StopList';
import { useCourseDraftStore, useRecommendationStore } from '../store/courseStores';

const REASON_TEXT = {
  UNSUPPORTED_REGION: '아직 지원하지 않는 지역이에요. 지금은 연남·서촌·혜화·잠실·성신여대역·한성대입구역에서 추천해요.',
  INSUFFICIENT_PLACES:
    '조건에 맞게 걸어서 이을 장소가 부족해요. 방문 순서의 카테고리를 바꾸거나 장소를 더 저장해 보세요. 지역은 자동으로 넓히지 않아요.',
  NO_MORE_COURSES: '더 추천할 코스가 없어요. 조건을 바꿔 다시 추천받아 보세요.',
} as const;

// 추천 결과는 저장되지 않는다. 하나를 골라 편집한 뒤 저장(T02)해야 코스가 생긴다.
export function CourseResultScreen() {
  const router = useRouter();
  const result = useRecommendationStore((s) => s.result);
  const startDraft = useCourseDraftStore((s) => s.start);
  // 코스를 세로로 다 늘어놓지 않고 탭으로 하나씩 본다(Figma V3 추천 결과).
  const [picked, setPicked] = useState(0);

  if (!result) {
    return (
      <Screen edges={[]}>
        <Text style={styles.note}>추천 결과가 없어요. 조건을 다시 골라 주세요.</Text>
        <Button title="조건 고르기" onPress={() => router.replace('/courses/builder')} />
      </Screen>
    );
  }

  if (result.courses.length === 0) {
    return (
      <Screen edges={[]}>
        <View style={styles.empty}>
          <View style={styles.emptyIcon}>
            <Text style={styles.emptyEmoji}>🔍</Text>
          </View>
          <Text style={styles.emptyTitle}>조건에 맞는 코스를 찾지 못했어요</Text>
          <Text style={styles.emptyText}>{result.reason ? REASON_TEXT[result.reason] : '조건을 바꿔 다시 추천받아 보세요.'}</Text>
        </View>
        <Button title="조건 수정" onPress={() => router.back()} />
        <Button title="취소" variant="secondary" onPress={() => router.replace('/course')} />
      </Screen>
    );
  }

  const c = result.courses[Math.min(picked, result.courses.length - 1)];
  return (
    <Screen edges={[]}>
      <Text style={styles.heading}>추천 코스</Text>
      {result.courses.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
          {result.courses.map((x, idx) => (
            <Chip key={x.key} label={`코스 ${idx + 1}`} selected={idx === picked} onPress={() => setPicked(idx)} />
          ))}
        </ScrollView>
      ) : null}
      <View style={styles.card}>
        <Text style={styles.title}>{c.title}</Text>
        <Text style={styles.note}>
          {c.stops.length}곳 · 총 도보 약 {c.legMinutes.reduce((a, b) => a + b, 0)}분 (추정)
        </Text>
        <StopList stops={c.stops} legMinutes={c.legMinutes} />
      </View>
      <Text style={styles.note}>고른 코스는 다음 화면에서 장소를 바꾸고 메뉴·금액을 넣은 뒤 저장해요.</Text>
      <Button
        title="이 코스 선택"
        onPress={() => {
          startDraft(c);
          router.push('/courses/edit');
        }}
      />
      <Button title="조건 바꾸기" variant="text" onPress={() => router.back()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', gap: spacing.md, paddingTop: 80, paddingBottom: 120, paddingHorizontal: spacing.lg },
  emptyIcon: {
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  emptyEmoji: { fontSize: 44 },
  emptyTitle: { fontSize: fontSize.title, fontWeight: '800', color: colors.text, textAlign: 'center' },
  emptyText: { fontSize: 14, color: colors.textSub, textAlign: 'center', lineHeight: 20 },
  heading: { fontSize: fontSize.heading, fontWeight: '800', color: colors.text },
  tabs: { gap: spacing.sm },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.lg,
    gap: spacing.md,
    ...cardShadow,
  },
  title: { fontSize: fontSize.title, fontWeight: '800', color: colors.text },
  note: { fontSize: fontSize.caption, color: colors.textSub },
});
