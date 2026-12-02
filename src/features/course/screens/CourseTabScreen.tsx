import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { DemoBadge } from '@/components/DemoBadge';
import { ErrorBanner } from '@/components/ErrorBanner';
import { SegmentTabs } from '@/components/SegmentTabs';
import { GraceBanner } from '@/features/couple/components/GraceBanner';
import { useCurrentCouple, useSharedCourses } from '@/features/couple/hooks/useCouple';
import { cardShadow, colors, fontSize, radius, spacing } from '@/theme';

import { useCourseList } from '../hooks/useCourses';
import { amountText } from './CourseDetailScreen';
import type { Couple } from '@/types/model';
import { josa } from '@/lib/josa';

type Tab = 'mine' | 'ours';

// 코스 탭: 내 코스(T01) / 우리 코스(S05)
export function CourseTabScreen() {
  const { couple } = useCurrentCouple();
  const [tab, setTab] = useState<Tab>('mine');
  const tabs = couple ? (
    <SegmentTabs<Tab>
      value={tab}
      onChange={setTab}
      options={[
        { value: 'mine', label: '개인' },
        { value: 'ours', label: '공동' },
      ]}
    />
  ) : null;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <DemoBadge />
      {couple && tab === 'ours' ? <OurCourses couple={couple} tabs={tabs} /> : <MyCourses tabs={tabs} />}
    </SafeAreaView>
  );
}

function OurCourses({ couple, tabs }: { couple: Couple; tabs: ReactNode }) {
  const router = useRouter();
  const list = useSharedCourses(couple.id);
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];
  const name = couple.partner?.name ?? '상대';

  return (
    <FlatList
      data={items}
      keyExtractor={(s) => String(s.sharedId)}
      contentContainerStyle={styles.content}
      ListHeaderComponent={
        <View style={styles.header}>
          <Text style={styles.heading}>코스</Text>
          {tabs}
          {couple.status === 'GRACE' ? <GraceBanner daysLeft={couple.graceDaysLeft} /> : null}
          <ErrorBanner error={list.error} />
        </View>
      }
      renderItem={({ item }) => (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push(`/couples/${couple.id}/courses/${item.sharedId}`)}
          style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
        >
          {item.sharedByMe !== null ? (
            <Text style={styles.sub}>{item.sharedByMe ? '내가 공유' : `${josa(name, '가')} 공유`}</Text>
          ) : null}
          <Text style={styles.title}>{item.course.title}</Text>
          <Text style={styles.sub}>
            {item.placeCount}곳{item.course.places.length > 0 ? ` · ${amountText(item.course.amount)}` : ''}
          </Text>
        </Pressable>
      )}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      ListEmptyComponent={
        list.isPending ? (
          <ActivityIndicator color={colors.primary} />
        ) : (
          <Text style={styles.empty}>아직 같이 보는 코스가 없어요.{'\n'}코스 상세에서 ‘{josa(name, '와')} 공유하기’를 눌러 보세요.</Text>
        )
      }
      onEndReached={() => {
        if (list.hasNextPage && !list.isFetchingNextPage) void list.fetchNextPage();
      }}
      refreshControl={
        <RefreshControl
          refreshing={list.isRefetching && !list.isFetchingNextPage}
          onRefresh={() => void list.refetch()}
          tintColor={colors.primary}
        />
      }
    />
  );
}

function MyCourses({ tabs }: { tabs: ReactNode }) {
  const router = useRouter();
  const list = useCourseList();
  const courses = list.data?.pages.flatMap((p) => p.items) ?? [];

  return (
      <FlatList
        data={courses}
        keyExtractor={(c) => String(c.id)}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <View style={styles.header}>
            <Text style={styles.heading}>코스</Text>
            {tabs}
            <Button title="새 코스 만들기" onPress={() => router.push('/courses/builder')} />
            <ErrorBanner error={list.error} />
            {courses.length > 0 ? <Text style={styles.section}>저장한 개인 코스</Text> : null}
          </View>
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push(`/courses/${item.id}`)}
            style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
          >
            <Text style={styles.title}>{item.title}</Text>
            <Text style={styles.sub}>
              {item.placeCount}곳 · {item.shared ? '공유한 코스' : '나만 보여요'}
              {item.amount ? ` · ${amountText(item.amount)}` : ''}
            </Text>
          </Pressable>
        )}
        ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
        ListEmptyComponent={
          list.isPending ? (
            <ActivityIndicator color={colors.primary} />
          ) : (
            <Text style={styles.empty}>아직 저장한 코스가 없어요.{'\n'}추천받아서 첫 코스를 만들어 보세요.</Text>
          )
        }
        onEndReached={() => {
          if (list.hasNextPage && !list.isFetchingNextPage) void list.fetchNextPage();
        }}
        refreshControl={
          <RefreshControl
            refreshing={list.isRefetching && !list.isFetchingNextPage}
            onRefresh={() => void list.refetch()}
            tintColor={colors.primary}
          />
        }
      />
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.xl },
  header: { gap: spacing.md, marginBottom: spacing.md },
  heading: { fontSize: fontSize.heading, fontWeight: '800', color: colors.text },
  section: { fontSize: fontSize.title, fontWeight: '800', color: colors.text, marginTop: spacing.sm },
  row: { backgroundColor: colors.surface, borderRadius: radius.md, padding: spacing.lg, gap: spacing.sm, ...cardShadow },
  title: { fontSize: fontSize.body, fontWeight: '700', color: colors.text },
  sub: { fontSize: 14, color: colors.textSub },
  empty: {
    fontSize: fontSize.body,
    color: colors.textSub,
    textAlign: 'center',
    paddingVertical: spacing.xxl,
    lineHeight: 22,
  },
});
