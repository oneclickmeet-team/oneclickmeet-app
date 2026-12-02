// 인증·회원 API. mock은 TRD(A01, A02, A05, M01, M02), 실서버는 src/server/members.ts.
// mock/실서버 전환은 이 파일 안에서만 일어난다.
import { mockAuth } from '@/mocks/auth';
import { srvMembers } from '@/server/members';
import { isMockMode } from '@/stores/settingsStore';
import type { LoginRequest, SignupRequest, UpdateMemberRequest } from '@/types/api';
import type { Member, Session } from '@/types/model';

import { kakaoAccessToken, kakaoLogout } from '../lib/kakao';

import { toMember, toSession } from './convert';

export const authApi = {
  // A01: 실서버에는 아직 이메일 가입이 없다.
  async signup(req: SignupRequest): Promise<Member> {
    if (!isMockMode()) return (await srvMembers.emailLogin()).member;
    return toMember(await mockAuth.signup(req));
  },

  // A02: 실서버에는 아직 이메일 로그인이 없다.
  async login(req: LoginRequest): Promise<Session> {
    if (!isMockMode()) return srvMembers.emailLogin();
    return toSession(await mockAuth.login(req));
  },

  /** 실서버: 카카오 SDK로 받은 토큰을 서버에 보내 로그인한다. 처음이면 서버가 가입시킨다. */
  async kakaoLogin(): Promise<Session> {
    const kakaoToken = await kakaoAccessToken();
    return srvMembers.kakaoLogin(kakaoToken);
  },

  /** 실서버 로컬 시연용: 이름으로 데모 회원 로그인 */
  async demoLogin(name: string): Promise<Session> {
    return srvMembers.demoLogin(name.trim());
  },

  /** 실서버 개발용: 접근 토큰으로 로그인 */
  async tokenLogin(accessToken: string, refreshToken: string): Promise<Session> {
    return srvMembers.tokenLogin(accessToken.trim(), refreshToken.trim());
  },

  // A05
  async logout(refreshToken: string): Promise<void> {
    if (!isMockMode()) {
      await kakaoLogout();
      return srvMembers.logout(refreshToken);
    }
    return mockAuth.logout({ refreshToken });
  },

  // M01
  async me(): Promise<Member> {
    if (!isMockMode()) return srvMembers.me();
    return toMember(await mockAuth.me());
  },

  // M02: 서버는 nickname 1~30자
  async updateMe(req: UpdateMemberRequest): Promise<Member> {
    if (!isMockMode()) return srvMembers.updateMe(req.displayName);
    return toMember(await mockAuth.updateMe(req));
  },
};
