import { StyleSheet, Text, View } from 'react-native';

import { colors, fontSize, radius, spacing } from '@/theme';
import type { Tag } from '@/types/model';

// 블로그 제목·요약을 AI가 읽고 고른 태그다. 네이버 리뷰 선택 횟수가 아니라서 출처를 같이 쓴다.
// 근거가 약한 장소는 tags가 []로 오고, 그때는 아무것도 그리지 않는다.
export function TagChips({ tags, compact = false }: { tags: Tag[]; compact?: boolean }) {
  if (tags.length === 0) return null;
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        {tags.map((t) => (
          <Text key={t.label} style={[styles.chip, compact && styles.chipCompact]}>
            {t.label}
            {compact ? '' : ` ${t.mentionCount}`}
          </Text>
        ))}
      </View>
      <Text style={styles.source}>블로그 후기 기반</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 4 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  chip: {
    fontSize: fontSize.caption,
    color: colors.text,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
  chipCompact: { paddingVertical: 1 },
  source: { fontSize: 11, color: colors.textSub },
});
