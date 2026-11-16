// 실서버: 회원·토큰 (/auth/*, /members/me)
import { apiRequest } from '@/lib/apiClient';
import { UnsupportedError } from '@/lib/problem';
import type { MemberId } from '@/types/ids';
import type { Member, Session } from '@/types/model';
import type { SrvLogin, SrvMember } from '@/types/server';

export function srvToMember(m: SrvMember): Member {
  return {
    id: m.memberId as MemberId,
    displayName: m.nickname,
    libraryId: null,
    // 서버 회원 정보에는 커플 ID가 없다. 커플은 /couples/me로 따로 본다.
    currentCoupleId: null,
    createdAt: m.createdAt,
  };
}

function toSession(res: SrvLogin): Session {
  return {
    accessToken: res.tokens.accessToken,
    refreshToken: res.tokens.refreshToken,
    member: srvToMember(res.member),
  };
}

export const EMAIL_LOGIN_PENDING = '이메일 로그인은 서버에 아직 없어요(재원님 작업 예정). 지금은 mock 모드로 써 주세요.';

export const srvMembers = {
  async emailLogin(): Promise<Session> {
    // TODO: 서버에 이메일 로그인이 들어오면 경로·필드를 맞춘다(연동 가이드 §2 "예정").
    throw new UnsupportedError(EMAIL_LOGIN_PENDING);
  },

  async kakaoLogin(kakaoAccessToken: string): Promise<Session> {
    return toSession(
      await apiRequest<SrvLogin>('/auth/login/kakao', { method: 'POST', body: { accessToken: kakaoAccessToken }, auth: false }),
    );
  },

  /** 개발용: 서버 팀이 발급한 접근 토큰으로 바로 로그인한다. */
  async tokenLogin(accessToken: string, refreshToken: string): Promise<Session> {
    const me = await apiRequest<SrvMember>('/members/me', { accessToken });
    return { accessToken, refreshToken, member: srvToMember(me) };
  },

  async logout(refreshToken: string): Promise<void> {
    await apiRequest<void>('/auth/logout', { method: 'POST', body: { refreshToken } });
  },

  async me(): Promise<Member> {
    return srvToMember(await apiRequest<SrvMember>('/members/me'));
  },

  async updateMe(displayName: string): Promise<Member> {
    return srvToMember(await apiRequest<SrvMember>('/members/me', { method: 'PATCH', body: { nickname: displayName } }));
  },
};
