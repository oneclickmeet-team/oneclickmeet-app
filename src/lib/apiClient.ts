import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore } from '@/stores/settingsStore';
import type { SrvEnvelope, SrvTokens } from '@/types/server';

import { ApiError, NetworkError, SERVER_CODE_REASONS } from './problem';

// 실제 서버 호출은 전부 이 함수를 거친다. src/server/* 안에서만 부른다.
// 서버 규칙(app-integration-guide.md §1):
// - 응답은 { success, data, error }로 감싸서 온다. data만 꺼내 돌려준다.
// - 401(COMMON-0401)이면 토큰을 한 번 갱신하고 원래 요청을 다시 보낸다.
// - 갱신 토큰은 한 번만 쓸 수 있다. 동시에 여러 요청이 401을 받아도 갱신은 한 번만 한다.

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

type QueryValue = string | number | boolean | null | undefined;

interface RequestOptions {
  method?: Method;
  /** 객체는 JSON으로 보낸다. FormData면 multipart로 보낸다(이미지 인식). */
  body?: unknown;
  query?: Record<string, QueryValue | QueryValue[]>;
  /** 로그인·토큰 갱신은 false */
  auth?: boolean;
  timeoutMs?: number;
  /** 서버가 Idempotency-Key 헤더를 요구하는 API는 true. 요청마다 새 UUID를 만든다. */
  idempotent?: boolean;
  /** 저장된 토큰 대신 이 접근 토큰을 쓴다(개발용 토큰 로그인). 401이어도 갱신하지 않는다. */
  accessToken?: string;
}

const DEFAULT_TIMEOUT_MS = 15_000;

/** 멱등성 키용 UUID v4. 보안용이 아니라 같은 요청을 구분하는 용도다. */
export function uuid() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function buildQuery(query?: RequestOptions['query']) {
  if (!query) return '';
  const parts: string[] = [];
  for (const [k, v] of Object.entries(query)) {
    for (const one of Array.isArray(v) ? v : [v]) {
      if (one === undefined || one === null || one === '') continue;
      parts.push(`${encodeURIComponent(k)}=${encodeURIComponent(String(one))}`);
    }
  }
  return parts.length ? `?${parts.join('&')}` : '';
}

async function rawFetch(path: string, opts: RequestOptions, accessToken: string | null, idemKey: string | null) {
  const baseUrl = useSettingsStore.getState().apiBaseUrl;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? DEFAULT_TIMEOUT_MS);

  const isForm = typeof FormData !== 'undefined' && opts.body instanceof FormData;
  const headers: Record<string, string> = { Accept: 'application/json' };
  // multipart는 fetch가 boundary를 붙여야 하므로 Content-Type을 직접 넣지 않는다.
  if (opts.body !== undefined && !isForm) headers['Content-Type'] = 'application/json';
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  if (idemKey) headers['Idempotency-Key'] = idemKey;

  let body: BodyInit | undefined;
  if (isForm) body = opts.body as FormData;
  else if (opts.body !== undefined) body = JSON.stringify(opts.body);

  try {
    return await fetch(`${baseUrl}${path}${buildQuery(opts.query)}`, {
      method: opts.method ?? 'GET',
      headers,
      body,
      signal: controller.signal,
    });
  } catch (e) {
    const aborted = e instanceof Error && e.name === 'AbortError';
    const detail = e instanceof Error ? e.message : String(e);
    // 원인 확인용: Metro 터미널에 찍힌다.
    console.warn(`[api] ${opts.method ?? 'GET'} ${path} 실패: ${detail}`);
    throw new NetworkError(
      aborted ? '서버 응답이 너무 늦어요.' : __DEV__ ? `서버에 연결하지 못했어요. (${detail})` : '서버에 연결하지 못했어요.',
    );
  } finally {
    clearTimeout(timer);
  }
}

async function readEnvelope<T>(res: Response): Promise<SrvEnvelope<T> | null> {
  try {
    return (await res.json()) as SrvEnvelope<T>;
  } catch {
    return null;
  }
}

function toApiError(status: number, env: SrvEnvelope<unknown> | null): ApiError {
  const err = env?.error;
  if (!err) return new ApiError({ status, title: `HTTP ${status}` });
  return new ApiError({
    status,
    code: err.code,
    reason: SERVER_CODE_REASONS[err.code] ?? null,
    detail: err.message,
    errors: err.errors ?? [],
    serverMessage: err.message,
  });
}

let refreshing: Promise<boolean> | null = null;

async function refreshTokens(): Promise<boolean> {
  const { refreshToken, setTokens } = useAuthStore.getState();
  if (!refreshToken) return false;
  try {
    const res = await rawFetch('/auth/refresh', { method: 'POST', body: { refreshToken } }, null, null);
    if (!res.ok) return false;
    const env = await readEnvelope<SrvTokens>(res);
    if (!env?.data) return false;
    // 갱신 토큰도 새로 온다. 반드시 바꿔 저장한다(이전 것은 다시 쓰면 모든 기기 로그인이 폐기된다).
    setTokens(env.data.accessToken, env.data.refreshToken);
    return true;
  } catch {
    return false;
  }
}

export async function apiRequest<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const needsAuth = opts.auth ?? true;
  // 재시도해도 같은 요청으로 보이도록 키는 한 번만 만든다.
  const idemKey = opts.idempotent ? uuid() : null;
  const token = opts.accessToken ?? (needsAuth ? useAuthStore.getState().accessToken : null);
  let res = await rawFetch(path, opts, token, idemKey);

  if (res.status === 401 && needsAuth && !opts.accessToken) {
    refreshing ??= refreshTokens().finally(() => {
      refreshing = null;
    });
    const ok = await refreshing;
    if (!ok) {
      const env = await readEnvelope(res);
      useAuthStore.getState().signOut();
      throw toApiError(401, env);
    }
    res = await rawFetch(path, opts, useAuthStore.getState().accessToken, idemKey);
  }

  if (res.status === 204) return undefined as T;
  const env = await readEnvelope<T>(res);
  if (!res.ok || !env || env.success === false) throw toApiError(res.status, env);
  return env.data as T;
}
