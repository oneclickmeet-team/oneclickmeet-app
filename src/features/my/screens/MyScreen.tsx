import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ErrorBanner } from '@/components/ErrorBanner';
import { MiniButton } from '@/components/MiniButton';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { useLogout, useMe, useUpdateMe } from '@/features/auth/hooks/useAuth';
import { useCurrentCouple } from '@/features/couple/hooks/useCouple';
import { useAuthStore } from '@/stores/authStore';
import { useIsMock } from '@/stores/settingsStore';
import { colors, fontSize, radius, spacing } from '@/theme';
import { josa } from '@/lib/josa';

export function MyScreen() {
  const router = useRouter();
  const me = useMe();
  const member = useAuthStore((s) => s.member);
  const logout = useLogout();
  const { couple } = useCurrentCouple();
  const updateMe = useUpdateMe();
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  // 서버 닉네임은 30자까지
  const nameMax = useIsMock() ? 50 : 30;
  const nameInvalid = nameDraft !== null && (nameDraft.trim().length === 0 || nameDraft.length > nameMax);
  const coupleText = !couple
    ? '아직 커플 연결 전이에요'
    : couple.status === 'ACTIVE'
      ? `${josa(couple.partner?.name ?? '상대', '와')} 연결됨`
      : `연결 해제됨 · ${couple.graceDaysLeft ?? 0}일 뒤 종료`;

  return (
    <Screen>
      <Text style={styles.heading}>마이</Text>

      <View style={styles.profile}>
        {nameDraft === null ? (
          <View style={styles.nameRow}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{(member?.displayName ?? '?').slice(0, 1)}</Text>
            </View>
            <View style={styles.flex}>
              <Text style={styles.name}>{member?.displayName ?? '...'}</Text>
              <Text style={styles.desc}>{coupleText}</Text>
            </View>
            <MiniButton label="이름 바꾸기" onPress={() => setNameDraft(member?.displayName ?? '')} />
          </View>
        ) : (
          <>
            <TextField
              label="표시 이름 (상대에게 보여요)"
              value={nameDraft}
              onChangeText={setNameDraft}
              maxLength={nameMax}
              autoFocus
              error={nameInvalid ? `1~${nameMax}자로 입력해 주세요.` : undefined}
            />
            <ErrorBanner error={updateMe.error} />
            <View style={styles.nameRow}>
              <MiniButton
                label="취소"
                onPress={() => {
                  setNameDraft(null);
                  updateMe.reset();
                }}
              />
              <MiniButton
                label={updateMe.isPending ? '저장 중…' : '저장'}
                disabled={nameInvalid || updateMe.isPending}
                onPress={() =>
                  updateMe.mutate({ displayName: nameDraft.trim() }, { onSuccess: () => setNameDraft(null) })
                }
              />
            </View>
          </>
        )}
      </View>

      <Pressable style={styles.coupleCard} onPress={() => router.push('/couple')} accessibilityRole="button">
        <Text style={styles.heart}>♡</Text>
        <View style={styles.flex}>
          <Text style={styles.coupleTitle}>{couple ? '커플 연결 관리' : '커플 연결하기'}</Text>
          <Text style={styles.desc}>
            {couple ? coupleText : '초대 코드로 연결하면 공동 보관함을 쓸 수 있어요'}
          </Text>
        </View>
        <Text style={styles.chev}>›</Text>
      </Pressable>
      <ErrorBanner error={me.error} />

      <View>
        <MenuRow label="알림" onPress={() => router.push('/notifications')} />
        <MenuRow label="개발자 설정 (서버 주소, mock)" onPress={() => router.push('/dev-settings')} />
        <MenuRow
          label={logout.isPending ? '로그아웃 중…' : '로그아웃'}
          danger
          last
          onPress={() => logout.mutate()}
        />
      </View>
    </Screen>
  );
}

function MenuRow({
  label,
  onPress,
  danger,
  last,
}: {
  label: string;
  onPress: () => void;
  danger?: boolean;
  last?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.menu, !last && styles.menuLine, pressed && { opacity: 0.6 }]}
    >
      <Text style={[styles.menuText, danger && { color: colors.primary }]}>{label}</Text>
      {danger ? null : <Text style={styles.chevGray}>›</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  profile: { gap: spacing.sm },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 22, fontWeight: '700', color: colors.textSub },
  coupleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.primarySoft,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  heart: { fontSize: 22, color: colors.primary },
  coupleTitle: { fontSize: fontSize.body, fontWeight: '700', color: colors.text },
  chev: { fontSize: 22, color: colors.primary },
  chevGray: { fontSize: 20, color: colors.textSub },
  menu: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: spacing.lg },
  menuLine: { borderBottomWidth: 1, borderBottomColor: colors.line },
  menuText: { fontSize: fontSize.body, color: colors.text },
  heading: { fontSize: fontSize.heading, fontWeight: '800', color: colors.text },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  name: { fontSize: fontSize.title, fontWeight: '700', color: colors.text },
  nameRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  section: { fontSize: fontSize.caption, fontWeight: '700', color: colors.textSub },
  desc: { fontSize: fontSize.caption, color: colors.textSub },
});
