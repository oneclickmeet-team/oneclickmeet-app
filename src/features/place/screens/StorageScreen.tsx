import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Chip } from '@/components/Chip';
import { DemoBadge } from '@/components/DemoBadge';
import { ErrorBanner } from '@/components/ErrorBanner';
import { SegmentTabs } from '@/components/SegmentTabs';
import { GraceBanner } from '@/features/couple/components/GraceBanner';
import { useCurrentCouple, useSharedPlaces } from '@/features/couple/hooks/useCouple';
import { colors, fontSize, spacing } from '@/theme';
import type { Couple } from '@/types/model';

import { PlaceRow } from '../components/PlaceRow';
import { KIND_LABEL, kindOf, type PlaceKind } from '../lib/kind';
import { usePlaceList, useToggleFavorite } from '../hooks/usePlaces';
import { josa } from '@/lib/josa';

type Tab = 'mine' | 'ours';

// 보관함 탭: 내 보관함(P05) / 우리 보관함(S01). 연결 전이면 내 보관함만 보인다.
export function StorageScreen() {
  const router = useRouter();
  const { couple } = useCurrentCouple();
  const [tab, setTab] = useState<Tab>('mine');
  const showOurs = couple !== null && tab === 'ours';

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
      {showOurs ? <OurPlaces couple={couple} tabs={tabs} /> : <MyPlaces tabs={tabs} />}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="장소 추가"
        onPress={() => router.push('/place/add')}
        style={({ pressed }) => [styles.fab, pressed && { opacity: 0.85 }]}
      >
        <Text style={styles.fabText}>＋</Text>
      </Pressable>
    </SafeAreaView>
  );
}

function OurPlaces({ couple, tabs }: { couple: Couple; tabs: React.ReactNode }) {
  const router = useRouter();
  const list = useSharedPlaces(couple.id);
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];
  const name = couple.partner?.name ?? '상대';

  return (
    <FlatList
      data={items}
      keyExtractor={(s) => String(s.sharedId)}
      contentContainerStyle={styles.content}
      ListHeaderComponent={
        <View style={styles.header}>
          <Text style={styles.heading}>보관함</Text>
          {tabs}
          {couple.status === 'GRACE' ? <GraceBanner daysLeft={couple.graceDaysLeft} /> : null}
          <ErrorBanner error={list.error} />
        </View>
      }
      renderItem={({ item }) => (
        <View>
          {item.sharedByMe === null ? null : (
            <Text style={styles.by}>{item.sharedByMe ? '내가 공유' : `${josa(name, '가')} 공유`}</Text>
          )}
          <PlaceRow
            place={item.place}
            boxLabel="공동 보관함"
            onPress={() => router.push(`/couples/${couple.id}/places/${item.sharedId}`)}
          />
        </View>
      )}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      ListEmptyComponent={
        list.isPending ? (
          <ActivityIndicator color={colors.primary} />
        ) : (
          <Text style={styles.empty}>
            아직 같이 보는 장소가 없어요.{'\n'}장소 상세에서 ‘{josa(name, '와')} 공유하기’를 눌러 보세요.
          </Text>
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

function MyPlaces({ tabs }: { tabs: React.ReactNode }) {
  const router = useRouter();
  const [kind, setKind] = useState<PlaceKind | 'ALL' | 'FAV'>('ALL');
  const list = usePlaceList();
  const favorite = useToggleFavorite();

  const all = list.data?.pages.flatMap((p) => p.items) ?? [];
  // 종류·하트 필터는 서버에 없어서 받은 목록에서 거른다.
  const places =
    kind === 'ALL' ? all : kind === 'FAV' ? all.filter((p) => p.favorite) : all.filter((p) => kindOf(p) === kind);

  return (
      <FlatList
        data={places}
        keyExtractor={(p) => String(p.id)}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={styles.header}>
            <Text style={styles.heading}>보관함</Text>
            {tabs}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              <Chip label="전체" selected={kind === 'ALL'} onPress={() => setKind('ALL')} />
              <Chip label="♥ 하트" selected={kind === 'FAV'} onPress={() => setKind('FAV')} />
              {(Object.keys(KIND_LABEL) as (keyof typeof KIND_LABEL)[]).map((k) => (
                <Chip key={k} label={KIND_LABEL[k]} selected={kind === k} onPress={() => setKind(k)} />
              ))}
            </ScrollView>
            {all.length > 0 ? <Text style={styles.count}>저장한 장소 {places.length}곳</Text> : null}
            <ErrorBanner error={list.error} />
          </View>
        }
        renderItem={({ item }) => (
          <PlaceRow
            place={item}
            onPress={() => router.push(`/place/${item.id}`)}
            onToggleFavorite={() => favorite.mutate({ id: item.id, favorite: !item.favorite })}
          />
        )}
        ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
        ListEmptyComponent={
          list.isPending ? (
            <ActivityIndicator color={colors.primary} />
          ) : (
            <Text style={styles.empty}>
              {kind === 'FAV'
                ? '하트 누른 장소가 없어요.\n장소 오른쪽 ♡를 눌러 보세요.'
                : kind !== 'ALL'
                ? '이 종류로 저장한 장소가 없어요.'
                : '아직 저장한 장소가 없어요.\n인스타·네이버지도에서 공유하거나 직접 추가해 보세요.'}
            </Text>
          )
        }
        onEndReached={() => {
          if (list.hasNextPage && !list.isFetchingNextPage) void list.fetchNextPage();
        }}
        onEndReachedThreshold={0.4}
        ListFooterComponent={
          list.isFetchingNextPage ? <ActivityIndicator color={colors.primary} /> : null
        }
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
  content: { padding: spacing.xl, paddingBottom: 100, gap: spacing.sm },
  header: { gap: spacing.md, marginBottom: spacing.sm },
  heading: { fontSize: fontSize.heading, fontWeight: '800', color: colors.text },
  chips: { gap: spacing.sm },
  count: { fontSize: 13, color: colors.textSub },
  fab: {
    position: 'absolute',
    right: spacing.xl,
    bottom: spacing.xl,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  fabText: { fontSize: 28, lineHeight: 32, color: colors.white, fontWeight: '400' },
  by: { fontSize: fontSize.caption, color: colors.textSub, marginBottom: 2 },
  empty: {
    fontSize: fontSize.body,
    color: colors.textSub,
    textAlign: 'center',
    paddingVertical: spacing.xxl,
    lineHeight: 22,
  },
});
