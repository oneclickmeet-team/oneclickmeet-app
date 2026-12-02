import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { ErrorBanner } from '@/components/ErrorBanner';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { useSettingsStore } from '@/stores/settingsStore';
import { colors, fontSize, spacing } from '@/theme';

import { useKakaoLogin, useLogin } from '../hooks/useAuth';
import { KakaoCancelled } from '../lib/kakao';

export function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const router = useRouter();
  const login = useLogin();
  const kakao = useKakaoLogin();
  const useMock = useSettingsStore((s) => s.useMock);

  const canSubmit = email.trim().length > 0 && password.length > 0;

  return (
    <Screen>
      <View style={[styles.header, !useMock && styles.headerTall]}>
        <View style={styles.icon}>
          {/* 위치 핀 모양: 흰 고리 + 아래 꼭지 */}
          <View style={styles.pin} />
          <View style={styles.pinTip} />
        </View>
        <Text style={styles.logo}>원클릭밋</Text>
        <Text style={styles.sub}>저장해둔 장소로 둘이 갈 코스를 짜요</Text>
      </View>

      {useMock ? (
        <>
          <TextField
            label="이메일"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            placeholder="you@example.com"
          />
          <TextField
            label="비밀번호"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="password"
            placeholder="8자 이상"
          />

          <ErrorBanner error={login.error} />

          <Button
            title="로그인"
            loading={login.isPending}
            disabled={!canSubmit}
            onPress={() => login.mutate({ email: email.trim(), password })}
          />

          <Button title="이메일로 회원가입" variant="secondary" onPress={() => router.push('/signup')} />

          <Text style={styles.hint}>데모 계정: demo@oneclickmeet.app / demo1234</Text>
        </>
      ) : (
        <>
          {/* 실서버 로그인은 카카오만 있다. 처음 로그인하면 서버가 알아서 가입시킨다. */}
          <Pressable
            style={({ pressed }) => [styles.kakao, pressed && { opacity: 0.8 }]}
            disabled={kakao.isPending}
            onPress={() => kakao.mutate()}
          >
            <Text style={styles.kakaoText}>{kakao.isPending ? '로그인 중…' : '카카오로 시작하기'}</Text>
          </Pressable>
          {kakao.error && !(kakao.error instanceof KakaoCancelled) ? <ErrorBanner error={kakao.error} /> : null}
          <Text style={styles.hint}>시작하면 이용약관과 개인정보처리방침에 동의하게 돼요</Text>
        </>
      )}

      <Button
        title="개발자 설정 (서버 주소)"
        variant="text"
        onPress={() => router.push('/dev-settings')}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { marginTop: spacing.xxl, marginBottom: spacing.lg, gap: spacing.sm, alignItems: 'center' },
  headerTall: { marginTop: 140, marginBottom: 160 },
  icon: {
    width: 88,
    height: 88,
    borderRadius: 24,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  pin: { width: 34, height: 34, borderRadius: 17, borderWidth: 6, borderColor: colors.white, marginTop: 6 },
  pinTip: {
    width: 0,
    height: 0,
    marginTop: -4,
    borderLeftWidth: 9,
    borderRightWidth: 9,
    borderTopWidth: 12,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: colors.white,
  },
  logo: { fontSize: 28, fontWeight: '800', color: colors.text },
  sub: { fontSize: 14, color: colors.textSub },
  hint: { fontSize: fontSize.caption, color: colors.textSub, textAlign: 'center' },
  // 카카오 로그인 버튼 색은 카카오 디자인 가이드(#FEE500, 글자 #000 85%)를 따른다.
  kakao: {
    backgroundColor: colors.kakao,
    borderRadius: 14,
    minHeight: 52,
    justifyContent: 'center',
    alignItems: 'center',
  },
  kakaoText: { fontSize: fontSize.body, fontWeight: '700', color: 'rgba(0,0,0,0.85)' },
});
