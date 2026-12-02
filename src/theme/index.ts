// Figma V3(mid-fi) 토큰. 이 파일만 바꾸면 전체에 반영된다.
// brand #C93553 · ink #1F1B24 · muted #6B6573 · bg #F7F6F9 · soft #FDEDF1 · line #ECE9F0 · border #DAD6E0
export const colors = {
  primary: '#C93553',
  primaryPressed: '#A82B45',
  primarySoft: '#FDEDF1',
  background: '#F7F6F9',
  surface: '#FFFFFF',
  text: '#1F1B24',
  textSub: '#6B6573',
  line: '#ECE9F0',
  border: '#DAD6E0',
  danger: '#D93025',
  dangerSoft: '#FDECEA',
  warning: '#B26A00',
  warningSoft: '#FFF4E0',
  kakao: '#FEE500',
  white: '#FFFFFF',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 32,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  pill: 999,
} as const;

export const fontSize = {
  caption: 12,
  body: 15,
  title: 18,
  heading: 26,
} as const;

/** 흰 카드에 깔리는 얕은 그림자 */
export const cardShadow = {
  shadowColor: '#1F1B24',
  shadowOpacity: 0.06,
  shadowRadius: 8,
  shadowOffset: { width: 0, height: 2 },
  elevation: 1,
} as const;
