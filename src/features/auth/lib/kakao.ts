// 카카오 SDK로 카카오 액세스 토큰을 받는다. 이 토큰을 서버(/auth/login/kakao)에 보내면 서버 토큰을 준다.
// 네이티브 앱 키는 app.json의 @react-native-seoul/kakao-login 플러그인 설정에 있다(앱에 들어가는 공개 키).
// REST API 키·시크릿은 서버 전용이라 앱에 넣지 않는다.
import { login, logout } from '@react-native-seoul/kakao-login';

export class KakaoCancelled extends Error {
  constructor() {
    super('카카오 로그인을 취소했어요.');
    this.name = 'KakaoCancelled';
  }
}

/** 카카오톡이 있으면 카카오톡으로, 없으면 카카오계정(웹)으로 로그인한다. */
export async function kakaoAccessToken(): Promise<string> {
  try {
    const token = await login();
    return token.accessToken;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/cancel/i.test(msg)) throw new KakaoCancelled();
    throw new Error(`카카오 로그인에 실패했어요. (${msg})`);
  }
}

/** 앱 로그아웃 때 카카오 쪽 세션도 정리한다. 실패해도 무시한다. */
export async function kakaoLogout() {
  await logout().catch(() => undefined);
}
