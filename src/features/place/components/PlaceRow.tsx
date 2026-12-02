import { Pressable, StyleSheet, Text, View } from 'react-native';

import { cardShadow, colors, fontSize, radius, spacing } from '@/theme';
import type { Place } from '@/types/model';

import { areaOf, kindOf, lookOf } from '../lib/kind';

// 보관함·홈 장소 카드 (Figma V3: 썸네일 + 이름 + 동·태그 + 보관함 표시)
export function PlaceRow({
  place,
  onPress,
  boxLabel = '개인 보관함',
  onToggleFavorite,
}: {
  place: Place;
  onPress: () => void;
  boxLabel?: string | null;
  /** 있으면 오른쪽에 하트를 보여 준다(개인 보관함만) */
  onToggleFavorite?: () => void;
}) {
  const look = lookOf(kindOf(place));
  const sub = [areaOf(place.jibunAddress ?? place.address), place.tags[0]?.label].filter(Boolean).join(' · ');
  return (
    // 하트는 카드 누르기와 따로 눌리게 Pressable 밖에 둔다(중첩 버튼 방지).
    <View style={styles.row}>
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [styles.main, pressed && styles.pressed]}
        accessibilityRole="button"
      >
        <View style={[styles.thumb, { backgroundColor: look.bg }]}>
          <Text style={styles.emoji}>{look.emoji}</Text>
        </View>
        <View style={styles.info}>
          <Text style={styles.name} numberOfLines={1}>
            {place.name}
          </Text>
          <Text style={styles.sub} numberOfLines={1}>
            {sub || place.address || '주소 없음'}
          </Text>
          {boxLabel ? <Text style={styles.box}>{boxLabel}</Text> : null}
        </View>
        {!place.coords ? <Text style={styles.badge}>위치 없음</Text> : null}
      </Pressable>
      {onToggleFavorite ? (
        <View style={styles.heartBox}>
          <Heart on={place.favorite} onPress={onToggleFavorite} />
        </View>
      ) : null}
    </View>
  );
}

export function Heart({ on, onPress, size = 22 }: { on: boolean; onPress: () => void; size?: number }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={12}
      accessibilityRole="button"
      accessibilityLabel={on ? '하트 해제' : '하트'}
      accessibilityState={{ selected: on }}
    >
      <Text style={{ fontSize: size, color: on ? colors.primary : colors.border }}>
        {on ? '\u2665\uFE0E' : '\u2661\uFE0E'}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.md,
    ...cardShadow,
  },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  pressed: { opacity: 0.7 },
  heartBox: { alignSelf: 'flex-start' },
  thumb: { width: 72, height: 72, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 30 },
  info: { flex: 1, gap: 3 },
  name: { fontSize: 16, fontWeight: '700', color: colors.text },
  sub: { fontSize: fontSize.caption, color: colors.textSub },
  box: { fontSize: 13, fontWeight: '700', color: colors.text, marginTop: 2 },
  badge: {
    fontSize: fontSize.caption,
    color: colors.warning,
    backgroundColor: colors.warningSoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
});
