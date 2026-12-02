import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { ErrorBanner } from '@/components/ErrorBanner';
import { colors, fontSize, radius, spacing } from '@/theme';
import type { Candidate } from '@/types/model';

import { CandidateList } from './CandidateList';
import { useRecognizeImage } from '../hooks/usePlaces';

interface PhotoSearchBoxProps {
  savingName?: string | null;
  onSave: (candidate: Candidate) => void;
  /** 사진에서 이름만 읽히고 후보가 없을 때, 이름 검색칸으로 넘긴다 */
  onQuery: (query: string) => void;
}

// 스크린샷(인스타·블로그 캡처 등)을 골라 AI 서버로 장소를 인식한다.
export function PhotoSearchBox({ savingName, onSave, onQuery }: PhotoSearchBoxProps) {
  const recognize = useRecognizeImage();
  const [uri, setUri] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<Candidate[] | null>(null);
  const [elapsed, setElapsed] = useState(0);

  // 인식이 길게 걸려서(최대 1분) 몇 초째인지 보여 준다.
  useEffect(() => {
    if (!recognize.isPending) return;
    const t = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [recognize.isPending]);

  const pick = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (res.canceled || !res.assets[0]) return;
    const a = res.assets[0];
    const mimeType = a.mimeType ?? 'image/jpeg';
    const fileName = a.fileName ?? `photo.${mimeType.split('/')[1] ?? 'jpg'}`;
    setUri(a.uri);
    setCandidates(null);
    recognize.reset();
    setElapsed(0);
    recognize.mutate(
      { uri: a.uri, mimeType, fileName },
      {
        onSuccess: (r) => {
          if (r.found) setCandidates(r.candidates);
          else if (r.extractedQuery) onQuery(r.extractedQuery);
        },
      },
    );
  };

  return (
    <View style={styles.box}>
      <Text style={styles.note}>가게 이름이 보이는 스크린샷을 고르면 장소를 찾아 줘요.</Text>
      {uri ? <Image source={{ uri }} style={styles.preview} resizeMode="cover" /> : null}
      <Button
        title={uri ? '다른 사진 고르기' : '사진 고르기'}
        variant="secondary"
        loading={recognize.isPending}
        onPress={pick}
      />
      {recognize.isPending ? (
        <View style={styles.progress}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.note}>
            {elapsed < 10 ? '사진에서 가게 이름을 읽는 중' : elapsed < 30 ? '장소를 찾는 중' : '거의 다 됐어요'} ·{' '}
            {elapsed}초
          </Text>
        </View>
      ) : null}
      <ErrorBanner error={recognize.error} />
      {recognize.data && !recognize.data.found ? (
        <Text style={styles.note}>
          {recognize.data.message ?? '사진에서 장소를 찾지 못했어요.'}
          {recognize.data.extractedQuery ? ' 읽은 이름으로 위에서 검색해 볼게요.' : ' 위에서 이름으로 검색해 주세요.'}
        </Text>
      ) : null}
      {candidates ? <CandidateList candidates={candidates} savingName={savingName} onSave={onSave} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  note: { fontSize: fontSize.caption, color: colors.textSub },
  progress: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  preview: { width: '100%', height: 160, borderRadius: radius.md },
});
