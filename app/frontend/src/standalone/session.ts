/**
 * 管理后台 standalone 演示模式 —— 与问卷工作台共享登录态
 *
 * 两个应用（工作台 `/` 与管理后台 `/admin/`）作为同源静态站点部署时，
 * 各自使用不同的持久化键：
 *  - 工作台（q-editor）：sessionStorage.accessToken + localStorage[q-editor-user-info]
 *  - 管理后台（frontend）：localStorage.accessToken + localStorage[frontend-user / frontend-user-info]
 *
 * 本模块把这些键统一写入/清理，使两个应用在任意一边登录后，
 * 跳转到另一边都能识别为同一会话。
 */

/** 共享的用户信息（与工作台 / 后台的 UserInfo 保持一致） */
export interface SharedSessionUser {
  id: string;
  email: string;
  username: string;
  role: "super_admin" | "user";
}

/** 共享的用户资料（头像 / 昵称等） */
export interface SharedSessionProfile {
  avatarUrl: string | null;
  nickname: string | null;
  occupation: string | null;
  bio: string | null;
  interests: string[];
}

/** 写入共享会话所需的全部字段 */
export interface SharedSessionInput {
  user: SharedSessionUser;
  profile: SharedSessionProfile;
  accessToken: string;
  refreshToken: string;
  /** Token 过期时间戳（毫秒） */
  expiresAt: number;
}

export const EMPTY_SHARED_PROFILE: SharedSessionProfile = {
  avatarUrl: null,
  nickname: null,
  occupation: null,
  bio: null,
  interests: []
};

const KEYS = {
  accessToken: "accessToken",
  refreshToken: "refreshToken",
  tokenExpiresAt: "tokenExpiresAt",
  adminUser: "frontend-user",
  adminPersist: "frontend-user-info",
  editorPersist: "q-editor-user-info"
} as const;

const LOCAL_KEYS = [
  KEYS.accessToken,
  KEYS.refreshToken,
  KEYS.tokenExpiresAt,
  KEYS.adminUser,
  KEYS.adminPersist,
  KEYS.editorPersist
] as const;

function normalizeRole(role: unknown): "super_admin" | "user" {
  return role === "super_admin" || role === "admin" ? "super_admin" : "user";
}

function parseJson<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function isCompleteUser(user: Partial<SharedSessionUser> | null | undefined): user is SharedSessionUser {
  return !!user && typeof user.id === "string" && !!user.id && !!user.email && !!user.username;
}

/** 把会话写入两个应用各自读取的全部存储键 */
export function persistSharedSession(input: SharedSessionInput): void {
  try {
    const user: SharedSessionUser = {
      id: input.user.id,
      email: input.user.email,
      username: input.user.username,
      role: normalizeRole(input.user.role)
    };
    const profile: SharedSessionProfile = { ...EMPTY_SHARED_PROFILE, ...input.profile };
    const persisted = JSON.stringify({ user, profile });

    localStorage.setItem(KEYS.accessToken, input.accessToken);
    localStorage.setItem(KEYS.refreshToken, input.refreshToken);
    localStorage.setItem(KEYS.tokenExpiresAt, String(input.expiresAt));
    localStorage.setItem(KEYS.adminUser, JSON.stringify(user));
    localStorage.setItem(KEYS.adminPersist, persisted);
    localStorage.setItem(KEYS.editorPersist, persisted);
    sessionStorage.setItem(KEYS.accessToken, input.accessToken);
  } catch {
    // 存储不可用（隐私模式等）时忽略，不阻塞登录
  }
}

/** 清除两个应用共享的全部会话键 */
export function clearSharedSession(): void {
  try {
    for (const key of LOCAL_KEYS) {
      localStorage.removeItem(key);
    }
    sessionStorage.removeItem(KEYS.accessToken);
  } catch {
    // 忽略
  }
}

/**
 * 启动时对齐两个应用之间的登录态
 *
 * 处理三类场景：
 *  1. 后台登录后返回工作台：localStorage.accessToken 回写 sessionStorage.accessToken
 *  2. 工作台登录后进入后台：sessionStorage.accessToken 回写 localStorage.accessToken
 *  3. 用户信息三处键（frontend-user / frontend-user-info / q-editor-user-info）补齐
 */
export function syncStandaloneSession(): void {
  try {
    const sessionAccess = sessionStorage.getItem(KEYS.accessToken);
    const localAccess = localStorage.getItem(KEYS.accessToken);

    if (localAccess && sessionAccess !== localAccess) {
      sessionStorage.setItem(KEYS.accessToken, localAccess);
    } else if (sessionAccess && !localAccess) {
      localStorage.setItem(KEYS.accessToken, sessionAccess);
    }

    if (!localAccess && !sessionAccess) return;

    const adminUser = parseJson<Partial<SharedSessionUser>>(localStorage.getItem(KEYS.adminUser));
    const adminPersisted = parseJson<{ user?: Partial<SharedSessionUser>; profile?: Partial<SharedSessionProfile> }>(
      localStorage.getItem(KEYS.adminPersist)
    );
    const editorPersisted = parseJson<{ user?: Partial<SharedSessionUser>; profile?: Partial<SharedSessionProfile> }>(
      localStorage.getItem(KEYS.editorPersist)
    );

    const candidates: Array<{
      user: Partial<SharedSessionUser> | null | undefined;
      profile: Partial<SharedSessionProfile> | undefined;
    }> = [
      { user: adminUser, profile: adminPersisted?.profile },
      { user: adminPersisted?.user, profile: adminPersisted?.profile },
      { user: editorPersisted?.user, profile: editorPersisted?.profile }
    ];

    let pickedUser: SharedSessionUser | null = null;
    let pickedProfile: SharedSessionProfile = EMPTY_SHARED_PROFILE;
    for (const item of candidates) {
      if (!isCompleteUser(item.user)) continue;
      pickedUser = {
        id: item.user.id,
        email: item.user.email,
        username: item.user.username,
        role: normalizeRole(item.user.role)
      };
      pickedProfile = { ...EMPTY_SHARED_PROFILE, ...item.profile };
      break;
    }
    if (!pickedUser) return;
    const user = pickedUser;
    const profile = pickedProfile;
    const persisted = JSON.stringify({ user, profile });

    localStorage.setItem(KEYS.adminUser, JSON.stringify(user));
    localStorage.setItem(KEYS.adminPersist, persisted);
    localStorage.setItem(KEYS.editorPersist, persisted);
  } catch {
    // 登录态同步失败不影响正常登录流程
  }
}
