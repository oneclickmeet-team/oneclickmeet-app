import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, Switch, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { ErrorBanner } from '@/components/ErrorBanner';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { authApi } from '@/features/auth/api/authApi';
import { mockPartner } from '@/mocks/couples';
import { resetDb } from '@/mocks/db';
import { partnerCommentOnLatest } from '@/mocks/notes';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { colors, fontSize, radius, spacing } from '@/theme';

type CheckResult = { ok: boolean; message: string } | null;

// 시연 때 노트북 IP가 바뀌면 여기서 고친다. 재빌드 필요 없음.
export function DevSettingsScreen() {
  const { apiBaseUrl, useMock, setApiBaseUrl, setUseMock } = useSettingsStore();
  const [draftUrl, setDraftUrl] = useState(apiBaseUrl);
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<CheckResult>(null);
  const queryClient = useQueryClient();
  const status = useAuthStore((s) => s.status);
  const setSession = useAuthStore((s) => s.setSession);
  const [token, setToken] = useState('');
  const [refresh, setRefresh] = useState('');
  const router = useRouter();
  const [demoName, setDemoName] = useState('');
  const demoLogin = useMutation({
    mutationFn: () => authApi.demoLogin(demoName),
    onSuccess: (session) => {
      setSession(session);
      router.replace('/');
    },
  });
  const tokenLogin = useMutation({
    mutationFn: () => authApi.tokenLogin(token, refresh),
    onSuccess: (session) => {
      setSession(session);
      setToken('');
      setRefresh('');
    },
  });

  const confirmReset = () =>
    Alert.alert('mock 데이터 초기화', '가짜 서버에 저장한 장소와 가입한 계정을 모두 지울까요? 데모 계정만 남아요.', [
      { text: '취소', style: 'cancel' },
      {
        text: '초기화',
        style: 'destructive',
        onPress: () => {
          resetDb();
          void queryClient.invalidateQueries();
        },
      },
    ]);

  // mock 전용: 상대 계정(partner@oneclickmeet.app)이 할 행동을 대신 실행한다.
  const [partnerMsg, setPartnerMsg] = useState<string | null>(null);
  const runPartner = (fn: () => string) => {
    try {
      setPartnerMsg(fn());
    } catch (e) {
      setPartnerMsg(e instanceof Error ? e.message : '실패했어요.');
    }
    void queryClient.invalidateQueries();
  };

  const dirty = draftUrl.trim().replace(/\/+$/, '') !== apiBaseUrl;

  // 서버가 살아 있는지만 본다. 어떤 응답이든 오면 연결은 된 것이다.
  const checkConnection = async () => {
    setChecking(true);
    setResult(null);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(`${draftUrl.trim().replace(/\/+$/, '')}/members/me`, {
        signal: controller.signal,
      });
      // 연결되면 주소도 바로 저장한다(주소 저장 버튼을 깜빡하는 일이 잦았음).
      setApiBaseUrl(draftUrl.trim().replace(/\/+$/, ''));
      setResult({ ok: true, message: `연결됨 (HTTP ${res.status}) · 주소 저장함` });
    } catch {
      setResult({
        ok: false,
        message: '연결 실패. 같은 와이파이인지, 주소·포트가 맞는지, 서버가 켜져 있는지 확인하세요.',
      });
    } finally {
      clearTimeout(timer);
      setChecking(false);
    }
  };

  return (
    <Screen edges={[]}>
      <View style={styles.card}>
        <View style={styles.row}>
          <View style={styles.rowText}>
            <Text style={styles.title}>mock 서버 사용</Text>
            <Text style={styles.desc}>켜면 앱 안의 가짜 데이터로 동작해요. 서버 없이 시연할 때 씁니다.</Text>
          </View>
          <Switch
            value={useMock}
            onValueChange={setUseMock}
            trackColor={{ true: colors.primary, false: colors.border }}
          />
        </View>
        {useMock ? <Button title="mock 데이터 초기화" variant="text" onPress={confirmReset} /> : null}
      </View>

      {useMock ? (
        <View style={styles.card}>
          <Text style={styles.title}>상대 역할 흉내 (mock)</Text>
          <Text style={styles.desc}>
            혼자서 커플 기능을 시험할 때 써요. 상대 계정 partner@oneclickmeet.app / demo1234로 로그인하면 반대편 화면도 볼 수 있어요.
          </Text>
          <Button title="상대가 내 초대 코드 수락" variant="secondary" onPress={() => runPartner(mockPartner.acceptMyInvitation)} />
          <Button title="상대가 초대 코드 만들기" variant="secondary" onPress={() => runPartner(mockPartner.issueInvitation)} />
          <Button title="상대가 장소 하나 공유" variant="secondary" onPress={() => runPartner(mockPartner.sharePlace)} />
          <Button title="상대가 최근 공동 기록에 첨언" variant="secondary" onPress={() => runPartner(partnerCommentOnLatest)} />
          <Button title="연결 해제 유예 바로 끝내기" variant="text" onPress={() => runPartner(mockPartner.expireGrace)} />
          {partnerMsg ? <Text style={styles.result} selectable>{partnerMsg}</Text> : null}
        </View>
      ) : null}

      {!useMock && status !== 'signedIn' ? (
        <View style={styles.card}>
          <Text style={styles.title}>데모 계정으로 로그인 (로컬 시연용)</Text>
          <Text style={styles.desc}>
            카카오 계정이 하나뿐일 때 두 번째 사람으로 써요. 같은 이름이면 같은 계정이에요. 서버를 local 프로필로 켰을
            때만 돼요.
          </Text>
          <TextField label="이름" value={demoName} onChangeText={setDemoName} maxLength={20} placeholder="예: 지민" />
          <ErrorBanner error={demoLogin.error} />
          <Button
            title="데모 계정으로 로그인"
            disabled={!demoName.trim()}
            loading={demoLogin.isPending}
            onPress={() => demoLogin.mutate()}
          />
        </View>
      ) : null}

      {!useMock && status !== 'signedIn' ? (
        <View style={styles.card}>
          <Text style={styles.title}>토큰으로 로그인 (개발용)</Text>
          <Text style={styles.desc}>
            서버에 이메일 로그인이 들어오기 전까지 쓰는 임시 방법이에요. 서버 팀이 발급한 접근 토큰을 붙여 넣어요.
          </Text>
          <TextField label="접근 토큰" value={token} onChangeText={setToken} autoCapitalize="none" autoCorrect={false} />
          <TextField
            label="갱신 토큰 (선택)"
            value={refresh}
            onChangeText={setRefresh}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <ErrorBanner error={tokenLogin.error} />
          <Button
            title="이 토큰으로 로그인"
            disabled={!token.trim()}
            loading={tokenLogin.isPending}
            onPress={() => tokenLogin.mutate()}
          />
        </View>
      ) : null}

      <View style={styles.card}>
        <TextField
          label="서버 주소 (기본 경로 포함)"
          value={draftUrl}
          onChangeText={setDraftUrl}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          placeholder="http://192.168.0.10:8080/api/v1"
        />
        <Button title="연결 확인" variant="secondary" loading={checking} onPress={checkConnection} />
        {result ? (
          <Text style={[styles.result, { color: result.ok ? colors.text : colors.danger }]}>
            {result.message}
          </Text>
        ) : null}
        <Button title="주소 저장" disabled={!dirty} onPress={() => setApiBaseUrl(draftUrl)} />
        <Text style={styles.desc}>현재: {apiBaseUrl}</Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  rowText: { flex: 1, gap: spacing.xs },
  title: { fontSize: fontSize.body, fontWeight: '700', color: colors.text },
  desc: { fontSize: fontSize.caption, color: colors.textSub },
  result: { fontSize: fontSize.caption },
});
