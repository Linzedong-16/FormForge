/**
 * 管理后台 standalone 演示模式 —— Mock 路由处理器
 *
 * 按 `METHOD /api/...` 匹配请求并返回统一响应结构 `{ code, msg, data }`。
 * 未匹配的路由返回 null，由 adapter 统一转换为 404 响应。
 */
import type { InternalAxiosRequestConfig } from "axios";
import {
  DEMO_ACCOUNTS,
  adminConfig,
  adminUsers,
  aiConfigState,
  aiUsage,
  auditLogs,
  broadcasts,
  buildAdminResponses,
  buildSurveyCsv,
  buildSurveyStats,
  demoAdminUser,
  getAnalyticsErrors,
  getAnalyticsFunnel,
  getAnalyticsOverview,
  getAnalyticsPerformance,
  getAnalyticsRealtime,
  getAnalyticsTrend,
  getHealthStatus,
  getMediaReferences,
  getStatsOverview,
  getUserProfile,
  inboxMessages,
  log,
  mediaAssets,
  nextMockId,
  reviews,
  surveys,
  systemLogs,
  toReviewDetail,
  toReviewListItem,
  toSurveyDetail,
  toSurveyListItem,
  type DemoAccount,
  type MockMediaAsset,
  type MockSurvey
} from "./data";

export interface MockRequest {
  method: string;
  path: string;
  query: Record<string, string>;
  body: Record<string, unknown>;
  config: InternalAxiosRequestConfig;
}

export interface MockHandlerResult {
  code: number;
  msg: string;
  /** HTTP 状态码，默认 200；>= 400 时由 adapter 以 AxiosError 形式 reject */
  status?: number;
  data: unknown;
}

const ok = (data: unknown, msg = "ok"): MockHandlerResult => ({ code: 0, msg, data });
const fail = (code: number, msg: string, status = 200, data: unknown = null): MockHandlerResult => ({
  code,
  msg,
  status,
  data
});

// ── 状态型数据（支持交互式演示） ──────────────────────────────

let profileState = getUserProfile();

// ── 通用工具 ──────────────────────────────────────────────────

function issueTokens(account: DemoAccount) {
  return {
    token: `mock-access-${account.id}-${Date.now()}`,
    tokenType: "Bearer" as const,
    expiresIn: 7200,
    refreshToken: `mock-refresh-${account.id}-${Date.now()}`,
    refreshExpiresIn: 604800,
    user: {
      id: account.id,
      email: account.email,
      username: account.username,
      role: account.role
    }
  };
}

function toNumber(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function paginate<T>(items: T[], page: number, pageSize: number) {
  const safeSize = Math.max(1, pageSize);
  const totalPages = Math.max(1, Math.ceil(items.length / safeSize));
  const current = Math.min(Math.max(1, page), totalPages);
  const start = (current - 1) * safeSize;
  return {
    slice: items.slice(start, start + safeSize),
    total: items.length,
    page: current,
    pageSize: safeSize,
    totalPages
  };
}

function includesText(target: unknown, keyword: string): boolean {
  if (!keyword) return true;
  return JSON.stringify(target).toLowerCase().includes(keyword.toLowerCase());
}

function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => reject(new Error("读取文件失败"));
    reader.readAsDataURL(file);
  });
}

function getFormFile(config: InternalAxiosRequestConfig): File | null {
  const data: unknown = config.data;
  if (typeof FormData === "undefined" || !(data instanceof FormData)) return null;
  const file = data.get("file");
  return file && typeof file !== "string" ? (file as File) : null;
}

function getFormField(config: InternalAxiosRequestConfig, key: string): string {
  const data: unknown = config.data;
  if (typeof FormData === "undefined" || !(data instanceof FormData)) return "";
  const value = data.get(key);
  return typeof value === "string" ? value : "";
}

function findSurvey(id: string | undefined): MockSurvey | undefined {
  return surveys.find(s => s.id === id);
}

// ══════════════════════════════════════════════════════════════
//  路由分发
// ══════════════════════════════════════════════════════════════

export async function handleRequest(req: MockRequest): Promise<MockHandlerResult | null> {
  const { method, path, query, body } = req;

  // ─── 认证 ────────────────────────────────────────────────────
  if (method === "GET" && path === "/api/auth/status") {
    return ok({
      initialized: true,
      registrationEnabled: false,
      registrationMode: "closed",
      smtpConfigured: true
    });
  }

  if (method === "POST" && path === "/api/auth/login") {
    const email = String(body.email ?? "")
      .trim()
      .toLowerCase();
    const password = String(body.password ?? "");
    const account = DEMO_ACCOUNTS.find(a => a.email === email);
    if (!account || account.password !== password) {
      return fail(1007, "邮箱或密码错误", 401);
    }
    log("POST /api/auth/login", { email });
    return ok(issueTokens(account), "登录成功");
  }

  if (method === "POST" && path === "/api/auth/refresh") {
    const refreshToken = String(body.refreshToken ?? "");
    const matched = /^mock-refresh-(\d+)-/.exec(refreshToken);
    const account = matched ? DEMO_ACCOUNTS.find(a => a.id === matched[1]) : undefined;
    if (!account) {
      return fail(1012, "登录已过期，请重新登录", 401);
    }
    return ok(issueTokens(account), "刷新成功");
  }

  if (method === "POST" && path === "/api/auth/logout") {
    return ok(null, "已退出登录");
  }

  if (method === "POST" && path === "/api/auth/send-code") {
    return ok({ expireSeconds: 300 }, "验证码已发送（演示模式）");
  }

  if (method === "POST" && path === "/api/auth/register") {
    return ok({ ...issueTokens(demoAdminUser), isFirstUser: true }, "初始化成功");
  }

  if (method === "POST" && path === "/api/auth/verify-register") {
    return ok(issueTokens(DEMO_ACCOUNTS[0] ?? demoAdminUser), "注册成功");
  }

  if (method === "POST" && path === "/api/auth/reset-password") {
    return ok(null, "密码已重置（演示模式）");
  }

  // ─── 用户资料 ────────────────────────────────────────────────
  if (method === "GET" && path === "/api/user/profile") {
    return ok(profileState);
  }

  if (method === "PUT" && path === "/api/user/profile") {
    if (typeof body.nickname === "string") profileState.nickname = body.nickname;
    if (typeof body.occupation === "string") profileState.occupation = body.occupation;
    if (typeof body.bio === "string") profileState.bio = body.bio;
    if (Array.isArray(body.interests)) profileState.interests = body.interests.map(String);
    return ok(profileState, "资料已更新");
  }

  if (method === "POST" && path === "/api/user/avatar") {
    const file = getFormFile(req.config);
    if (!file) return fail(400, "请选择头像文件", 400);
    const url = await readFileAsDataUrl(file);
    profileState = { ...profileState, avatarUrl: url };
    return ok({ url, avatarUrl: url, thumbnailUrl: url }, "头像已更新");
  }

  if (method === "GET" && path === "/api/user/me") {
    return ok({
      ...demoAdminUser,
      status: 1,
      created_at: new Date(Date.now() - 60 * 86_400_000).toISOString(),
      last_login_at: new Date(Date.now() - 3 * 60_000).toISOString()
    });
  }

  // ─── 健康检查 ────────────────────────────────────────────────
  if (method === "GET" && path === "/api/health") {
    return ok(getHealthStatus());
  }

  // ─── 统计概览 ────────────────────────────────────────────────
  if (method === "GET" && path === "/api/admin/stats/overview") {
    return ok(getStatsOverview());
  }

  // ─── 系统配置 ────────────────────────────────────────────────
  if (method === "GET" && path === "/api/admin/config") {
    return ok(adminConfig);
  }

  if (method === "PUT" && path === "/api/admin/config/smtp") {
    adminConfig.smtp = {
      ...adminConfig.smtp,
      smtp_enabled: String(Boolean(body.enabled)),
      smtp_host: String(body.host ?? ""),
      smtp_port: String(body.port ?? ""),
      smtp_username: String(body.username ?? ""),
      ...(body.password ? { smtp_password: "••••••••" } : {}),
      smtp_from_email: String(body.fromEmail ?? "")
    };
    return ok({ updated: true }, "SMTP 配置已保存");
  }

  if (method === "GET" && path === "/api/admin/config/ai") {
    return ok({ ...aiConfigState });
  }

  if (method === "PUT" && path === "/api/admin/config/ai") {
    const apiKey = String(body.apiKey ?? "").trim();
    if (!apiKey.startsWith("sk-")) {
      return fail(400, "API Key 必须以 sk- 开头", 400);
    }
    aiConfigState.configured = true;
    aiConfigState.apiKeyMasked = `${apiKey.slice(0, 3)}****${apiKey.slice(-4)}`;
    aiConfigState.model = String(body.model ?? aiConfigState.model) || "deepseek-chat";
    aiConfigState.enabled = Boolean(body.enabled);
    return ok({ ...aiConfigState }, "AI 配置已保存");
  }

  // ─── AI 用量 ─────────────────────────────────────────────────
  if (method === "GET" && path === "/api/admin/ai/usage") {
    return ok(aiUsage);
  }

  // ─── 用户管理 ────────────────────────────────────────────────
  if (method === "GET" && path === "/api/admin/users") {
    const page = toNumber(query.page, 1);
    const limit = toNumber(query.limit, 10);
    const email = (query.email ?? "").trim().toLowerCase();
    const status = query.status !== undefined && query.status !== "" ? toNumber(query.status, -1) : undefined;
    const banStatus = query.ban_status;
    const filtered = adminUsers.filter(u => {
      if (u.isDeleted) return false;
      if (email && !u.email.toLowerCase().includes(email)) return false;
      if (status !== undefined && u.status !== status) return false;
      if (banStatus === "banned" && !u.isBanned) return false;
      if (banStatus === "active" && u.isBanned) return false;
      return true;
    });
    const { slice, total, page: current, pageSize, totalPages } = paginate(filtered, page, limit);
    return ok({ items: slice, total, page: current, limit: pageSize, totalPages });
  }

  if (method === "POST" && path === "/api/admin/users") {
    const email = String(body.email ?? "")
      .trim()
      .toLowerCase();
    const username = String(body.username ?? "").trim();
    if (!email || !username) return fail(400, "请填写用户名和邮箱", 400);
    if (adminUsers.some(u => !u.isDeleted && u.email.toLowerCase() === email)) {
      return fail(1001, "该邮箱已被注册", 400);
    }
    const numericIds = adminUsers.map(u => Number(u.id)).filter(n => Number.isFinite(n));
    const id = String(Math.max(0, ...numericIds) + 1);
    const created = {
      id,
      email,
      username,
      role: "user",
      status: 1,
      created_at: new Date().toISOString(),
      last_login_at: null,
      isBanned: false,
      banRemaining: null,
      isDeleted: false
    };
    adminUsers.push(created);
    return ok({
      id,
      email,
      username,
      role: "user",
      status: 1,
      defaultPassword: "Aa123456",
      requirePasswordChange: true
    });
  }

  const userUpdateMatch = /^\/api\/admin\/users\/([^/]+)$/.exec(path);
  if (userUpdateMatch && method === "PUT") {
    const target = adminUsers.find(u => u.id === userUpdateMatch[1]);
    if (!target || target.isDeleted) return fail(404, "用户不存在", 404);
    if (typeof body.username === "string" && body.username.trim()) target.username = body.username.trim();
    if (body.role === "user" || body.role === "super_admin") target.role = body.role;
    if (typeof body.status === "number") target.status = body.status;
    return ok({
      id: target.id,
      email: target.email,
      username: target.username,
      role: target.role,
      status: target.status
    });
  }

  if (userUpdateMatch && method === "DELETE") {
    const target = adminUsers.find(u => u.id === userUpdateMatch[1]);
    if (!target) return fail(404, "用户不存在", 404);
    target.isDeleted = true;
    return ok({
      id: target.id,
      deleted: true,
      deletedBy: demoAdminUser.id,
      deletedAt: new Date().toISOString()
    });
  }

  const userBanMatch = /^\/api\/admin\/users\/([^/]+)\/ban$/.exec(path);
  if (userBanMatch && method === "POST") {
    const target = adminUsers.find(u => u.id === userBanMatch[1]);
    if (!target) return fail(404, "用户不存在", 404);
    if (target.role === "super_admin") return fail(2011, "不能封禁超级管理员", 400);
    const duration = toNumber(String(body.ban_duration ?? 1440), 1440);
    const seconds = Math.max(1, duration) * 60;
    target.isBanned = true;
    target.banRemaining = seconds;
    return ok({
      id: target.id,
      username: target.username,
      isBanned: true,
      banRemaining: seconds,
      bannedUntil: new Date(Date.now() + seconds * 1000).toISOString()
    });
  }

  if (userBanMatch && method === "DELETE") {
    const target = adminUsers.find(u => u.id === userBanMatch[1]);
    if (!target) return fail(404, "用户不存在", 404);
    target.isBanned = false;
    target.banRemaining = null;
    return ok({ id: target.id, username: target.username, isBanned: false });
  }

  // ─── 审核管理 ────────────────────────────────────────────────
  if (method === "GET" && path === "/api/admin/reviews") {
    const reviewType = query.review_type;
    const status = query.status;
    const category = query.category;
    const page = toNumber(query.page, 1);
    const pageSize = toNumber(query.page_size, 10);
    const filtered = reviews
      .filter(r => {
        if (reviewType && r.review_type !== reviewType) return false;
        if (status && r.status !== status) return false;
        if (category && r.category !== category) return false;
        return true;
      })
      .sort((a, b) => new Date(b.submitted_at).getTime() - new Date(a.submitted_at).getTime());
    const { slice, total, page: current, pageSize: size, totalPages } = paginate(filtered, page, pageSize);
    return ok({
      list: slice.map(toReviewListItem),
      pagination: { page: current, page_size: size, total, total_pages: totalPages }
    });
  }

  const reviewActionMatch = /^\/api\/admin\/reviews\/([^/]+)\/(approve|reject)$/.exec(path);
  if (reviewActionMatch && method === "POST") {
    const review = reviews.find(r => r.review_id === reviewActionMatch[1]);
    if (!review) return fail(404, "审核记录不存在", 404);
    const action = reviewActionMatch[2];
    const comment = String(body.review_comment ?? "").trim();
    if (action === "reject" && !comment) return fail(400, "请填写驳回原因", 400);
    review.status = action === "approve" ? "approved" : "rejected";
    review.review_comment = comment || (action === "approve" ? "审核通过" : "");
    review.reviewer_id = demoAdminUser.id;
    review.reviewer_name = demoAdminUser.username;
    review.reviewed_at = new Date().toISOString();
    return ok({ review_id: review.review_id, status: review.status, reviewed_at: review.reviewed_at });
  }

  const reviewDetailMatch = /^\/api\/admin\/reviews\/([^/]+)$/.exec(path);
  if (reviewDetailMatch && method === "GET") {
    const review = reviews.find(r => r.review_id === reviewDetailMatch[1]);
    if (!review) return fail(404, "审核记录不存在", 404);
    return ok(toReviewDetail(review));
  }

  // ─── 问卷管理 ────────────────────────────────────────────────
  if (method === "GET" && path === "/api/surveys") {
    const status = query.status !== undefined && query.status !== "" ? toNumber(query.status, -1) : undefined;
    const keyword = (query.keyword ?? "").trim().toLowerCase();
    const page = toNumber(query.page, 1);
    const pageSize = toNumber(query.page_size, 10);
    const filtered = surveys.filter(s => {
      if (status !== undefined && s.status !== status) return false;
      if (keyword && !s.title.toLowerCase().includes(keyword)) return false;
      return true;
    });
    const { slice, total, page: current, pageSize: size } = paginate(filtered, page, pageSize);
    return ok({ surveys: slice.map(toSurveyListItem), total, page: current, page_size: size });
  }

  const surveyPublishMatch = /^\/api\/surveys\/([^/]+)\/(publish|close)$/.exec(path);
  if (surveyPublishMatch && method === "POST") {
    const survey = findSurvey(surveyPublishMatch[1]);
    if (!survey) return fail(404, "问卷不存在", 404);
    const action = surveyPublishMatch[2];
    const now = new Date().toISOString();
    if (action === "publish") {
      survey.status = 1;
      survey.published_at = now;
      survey.closed_at = null;
    } else {
      survey.status = 2;
      survey.closed_at = now;
    }
    survey.updated_at = now;
    return ok(toSurveyDetail(survey));
  }

  const surveyReviewMatch = /^\/api\/surveys\/([^/]+)\/submit-review$/.exec(path);
  if (surveyReviewMatch && method === "POST") {
    const survey = findSurvey(surveyReviewMatch[1]);
    if (!survey) return fail(404, "问卷不存在", 404);
    const reviewId = nextMockId("review_");
    const now = new Date().toISOString();
    reviews.unshift({
      review_id: reviewId,
      survey_id: survey.id,
      template_id: null,
      survey_title: survey.title,
      survey_description: survey.description,
      category: null,
      submitter_id: "2",
      submitter_name: "测试用户",
      review_type: "survey",
      status: "pending",
      submit_message: String(body.submit_message ?? "提交问卷审核"),
      review_comment: null,
      reviewer_id: null,
      reviewer_name: null,
      submitted_at: now,
      reviewed_at: null,
      components: survey.components
    });
    survey.review_status = "pending";
    return ok({ review_id: reviewId, status: "pending" });
  }

  const surveyLinkMatch = /^\/api\/surveys\/([^/]+)\/generate-link$/.exec(path);
  if (surveyLinkMatch && method === "POST") {
    const survey = findSurvey(surveyLinkMatch[1]);
    if (!survey) return fail(404, "问卷不存在", 404);
    const deadline = String(body.deadline ?? new Date(Date.now() + 7 * 86_400_000).toISOString());
    return ok({
      survey_id: survey.id,
      link_url: `${window.location.origin}${import.meta.env.BASE_URL}survey/${survey.id}`,
      deadline,
      status: "active"
    });
  }

  const surveyStatsMatch = /^\/api\/admin\/surveys\/([^/]+)\/stats$/.exec(path);
  if (surveyStatsMatch && method === "GET") {
    const survey = findSurvey(surveyStatsMatch[1]);
    if (!survey) return fail(404, "问卷不存在", 404);
    return ok(buildSurveyStats(survey.id));
  }

  const adminResponsesMatch = /^\/api\/admin\/surveys\/([^/]+)\/responses$/.exec(path);
  if (adminResponsesMatch && method === "GET") {
    const survey = findSurvey(adminResponsesMatch[1]);
    if (!survey) return fail(404, "问卷不存在", 404);
    let responses = buildAdminResponses(survey.id);
    if (query.status !== undefined && query.status !== "") {
      const status = toNumber(query.status, 1);
      responses = responses.filter(r => r.status === status);
    }
    const keyword = (query.keyword ?? "").trim().toLowerCase();
    if (keyword) {
      responses = responses.filter(r => includesText(r, keyword));
    }
    const page = toNumber(query.page, 1);
    const pageSize = toNumber(query.page_size, 20);
    const { slice, total, page: current, pageSize: size } = paginate(responses, page, pageSize);
    return ok({ responses: slice, total, page: current, page_size: size });
  }

  const legacyResponsesMatch = /^\/api\/surveys\/([^/]+)\/responses$/.exec(path);
  if (legacyResponsesMatch && method === "GET") {
    const survey = findSurvey(legacyResponsesMatch[1]);
    if (!survey) return fail(404, "问卷不存在", 404);
    const responses = buildAdminResponses(survey.id).map(item => ({
      id: item.id,
      survey_id: survey.id,
      survey_title: survey.title,
      user_id: null,
      anonymous_id: item.anonymous_id,
      status: item.status,
      submitted_at: item.submitted_at,
      created_at: item.created_at
    }));
    const page = toNumber(query.page, 1);
    const pageSize = toNumber(query.page_size, 10);
    const { slice, total, page: current, pageSize: size } = paginate(responses, page, pageSize);
    return ok({ responses: slice, total, page: current, page_size: size });
  }

  const surveyDetailMatch = /^\/api\/surveys\/([^/]+)$/.exec(path);
  if (surveyDetailMatch && method === "GET") {
    const survey = findSurvey(surveyDetailMatch[1]);
    if (!survey) return fail(404, "问卷不存在", 404);
    return ok(toSurveyDetail(survey));
  }

  if (surveyDetailMatch && method === "DELETE") {
    const index = surveys.findIndex(s => s.id === surveyDetailMatch[1]);
    if (index < 0) return fail(404, "问卷不存在", 404);
    surveys.splice(index, 1);
    return ok(null, "问卷已删除");
  }

  // ─── 日志与审计 ──────────────────────────────────────────────
  if (method === "GET" && path === "/api/logs/stats") {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const todayLogs = systemLogs.filter(item => new Date(item.time).getTime() >= startOfToday.getTime());
    const activeUsers = new Set(systemLogs.map(item => item.user).filter(u => u && u !== "-"));
    return ok({
      stats: {
        todayTotal: todayLogs.length,
        warnCount: systemLogs.filter(item => item.level === "warn").length,
        errorCount: systemLogs.filter(item => item.level === "error" || item.level === "fatal").length,
        activeUsers: activeUsers.size
      }
    });
  }

  if (method === "GET" && path === "/api/logs") {
    const level = query.level;
    const source = query.source;
    const keyword = (query.keyword ?? "").trim().toLowerCase();
    const startDate = query.startDate ? new Date(query.startDate).getTime() : undefined;
    const endDate = query.endDate ? new Date(query.endDate).getTime() : undefined;
    const filtered = systemLogs
      .filter(item => {
        if (level && item.level !== level) return false;
        if (source && item.source !== source) return false;
        if (keyword && !includesText(item, keyword)) return false;
        const time = new Date(item.time).getTime();
        if (startDate && time < startDate) return false;
        if (endDate && time > endDate) return false;
        return true;
      })
      .sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());
    const page = toNumber(query.page, 1);
    const pageSize = toNumber(query.pageSize, 12);
    const { slice, total, page: current, pageSize: size, totalPages } = paginate(filtered, page, pageSize);
    return ok({ items: slice, total, page: current, pageSize: size, totalPages });
  }

  if (method === "GET" && path === "/api/audit-logs/stats") {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const todayLogs = auditLogs.filter(item => new Date(item.time).getTime() >= startOfToday.getTime());
    const actionDistribution: Record<string, number> = {};
    for (const item of auditLogs) {
      actionDistribution[item.action] = (actionDistribution[item.action] ?? 0) + 1;
    }
    const activeUsers = new Set(auditLogs.map(item => item.username).filter(Boolean));
    return ok({
      stats: {
        todayTotal: todayLogs.length,
        actionDistribution,
        activeUsers: activeUsers.size
      }
    });
  }

  if (method === "GET" && path === "/api/audit-logs") {
    const action = query.action;
    const resourceType = query.resourceType;
    const userId = query.userId;
    const keyword = (query.keyword ?? "").trim().toLowerCase();
    const startDate = query.startDate ? new Date(query.startDate).getTime() : undefined;
    const endDate = query.endDate ? new Date(query.endDate).getTime() : undefined;
    const filtered = auditLogs
      .filter(item => {
        if (action && item.action !== action) return false;
        if (resourceType && item.resourceType !== resourceType) return false;
        if (userId && item.userId !== userId) return false;
        if (keyword && !includesText(item, keyword)) return false;
        const time = new Date(item.time).getTime();
        if (startDate && time < startDate) return false;
        if (endDate && time > endDate) return false;
        return true;
      })
      .sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());
    const page = toNumber(query.page, 1);
    const pageSize = toNumber(query.pageSize, 12);
    const { slice, total, page: current, pageSize: size, totalPages } = paginate(filtered, page, pageSize);
    return ok({ items: slice, total, page: current, pageSize: size, totalPages });
  }

  // ─── 物料管理 ────────────────────────────────────────────────
  if (method === "GET" && path === "/api/admin/media-assets") {
    const keyword = (query.keyword ?? "").trim().toLowerCase();
    const page = toNumber(query.page, 1);
    const pageSize = toNumber(query.page_size, 20);
    const filtered = mediaAssets
      .filter(item => {
        if (keyword && !includesText(item, keyword)) return false;
        if (query.user_id && item.user_id !== query.user_id) return false;
        if (query.survey_id && item.survey_id !== query.survey_id) return false;
        if (query.review_status && item.review_status !== query.review_status) return false;
        if (query.file_type && item.file_type !== query.file_type) return false;
        if (query.resource_type && item.resource_type !== query.resource_type) return false;
        return true;
      })
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    const { slice, total, page: current, pageSize: size, totalPages } = paginate(filtered, page, pageSize);
    return ok({
      list: slice,
      pagination: { page: current, page_size: size, total, total_pages: totalPages }
    });
  }

  if (method === "POST" && path === "/api/admin/media-assets/batch-delete") {
    const ids = Array.isArray(body.ids) ? body.ids.map(String) : [];
    const succeeded: string[] = [];
    const failed: Array<{ id: string; reason: string; references?: unknown }> = [];
    for (const id of ids) {
      const index = mediaAssets.findIndex(item => item.id === id);
      if (index < 0) {
        failed.push({ id, reason: "not_found" });
        continue;
      }
      const references = getMediaReferences(id);
      if (references.length > 0) {
        failed.push({ id, reason: "referenced", references });
        continue;
      }
      mediaAssets.splice(index, 1);
      succeeded.push(id);
    }
    return ok({ succeeded, failed });
  }

  if (method === "POST" && path === "/api/admin/media-assets/upload") {
    const file = getFormFile(req.config);
    if (!file) return fail(400, "请选择要上传的图片文件", 400);
    if (file.type && !file.type.startsWith("image/")) {
      return fail(415, "仅支持上传图片格式文件", 400);
    }
    const url = await readFileAsDataUrl(file);
    const surveyId = getFormField(req.config, "survey_id");
    const now = new Date().toISOString();
    const created: MockMediaAsset = {
      id: nextMockId("asset_"),
      resource_type: surveyId ? "survey_option_image" : "survey_cover",
      file_url: url,
      file_key: `media/upload/${Date.now()}-${file.name}`,
      file_name: file.name,
      mime_type: file.type || "image/png",
      file_size: file.size,
      file_type: surveyId ? "survey_option_image" : "survey_cover",
      review_status: "pending",
      reviewed_by: null,
      reviewed_at: null,
      review_comment: null,
      user_id: demoAdminUser.id,
      survey_id: surveyId || null,
      created_at: now,
      updated_at: now
    };
    mediaAssets.unshift(created);
    return ok(created, "上传成功");
  }

  const mediaReviewMatch = /^\/api\/admin\/media-assets\/([^/]+)\/review-status$/.exec(path);
  if (mediaReviewMatch && method === "PUT") {
    const asset = mediaAssets.find(item => item.id === mediaReviewMatch[1]);
    if (!asset) return fail(404, "物料不存在", 404);
    const status = String(body.review_status ?? "pending");
    if (!["none", "pending", "approved", "rejected"].includes(status)) {
      return fail(400, "无效的审核状态", 400);
    }
    asset.review_status = status as MockMediaAsset["review_status"];
    asset.review_comment = body.review_comment ? String(body.review_comment) : null;
    asset.reviewed_by = demoAdminUser.username;
    asset.reviewed_at = new Date().toISOString();
    asset.updated_at = asset.reviewed_at;
    return ok(asset);
  }

  const mediaDetailMatch = /^\/api\/admin\/media-assets\/([^/]+)$/.exec(path);
  if (mediaDetailMatch && method === "GET") {
    const asset = mediaAssets.find(item => item.id === mediaDetailMatch[1]);
    if (!asset) return fail(404, "物料不存在", 404);
    return ok({ ...asset, references: getMediaReferences(asset.id) });
  }

  if (mediaDetailMatch && method === "PUT") {
    const asset = mediaAssets.find(item => item.id === mediaDetailMatch[1]);
    if (!asset) return fail(404, "物料不存在", 404);
    if (typeof body.resource_type === "string") asset.resource_type = body.resource_type;
    if (body.survey_id === null) asset.survey_id = null;
    else if (typeof body.survey_id === "string") asset.survey_id = body.survey_id;
    asset.updated_at = new Date().toISOString();
    return ok(asset);
  }

  if (mediaDetailMatch && method === "DELETE") {
    const index = mediaAssets.findIndex(item => item.id === mediaDetailMatch[1]);
    if (index < 0) return fail(404, "物料不存在", 404);
    const references = getMediaReferences(mediaDetailMatch[1]);
    if (references.length > 0) {
      return { code: 4009, msg: "物料仍被引用，无法删除", data: { references } };
    }
    mediaAssets.splice(index, 1);
    return ok(null);
  }

  // ─── 消息中心（用户端接口） ───────────────────────────────────
  if (method === "GET" && path === "/api/messages/unread-count") {
    const byType: Record<string, number> = {
      operation_notify: 0,
      template_like: 0,
      survey_lifecycle: 0,
      user_admin_comm: 0,
      admin_broadcast: 0
    };
    let unreadTotal = 0;
    for (const item of inboxMessages) {
      if (!item.is_read) {
        unreadTotal += 1;
        byType[item.type] = (byType[item.type] ?? 0) + 1;
      }
    }
    return ok({ unread_total: unreadTotal, by_type: byType });
  }

  if (method === "PUT" && path === "/api/messages/read-all") {
    const type = typeof body.type === "string" ? body.type : "";
    let marked = 0;
    for (const item of inboxMessages) {
      if (item.is_read) continue;
      if (type && item.type !== type) continue;
      item.is_read = true;
      item.read_at = new Date().toISOString();
      marked += 1;
    }
    return ok({ marked_count: marked });
  }

  if (method === "POST" && path === "/api/messages/send") {
    const content = String(body.content ?? "").trim();
    if (!content) return fail(400, "消息内容不能为空", 400);
    const now = new Date().toISOString();
    const id = nextMockId("msg_");
    inboxMessages.unshift({
      id,
      type: "user_admin_comm",
      title: "管理员回复",
      content,
      sender: { id: demoAdminUser.id, name: "系统管理员" },
      is_read: true,
      related_resource: null,
      related_resource_id: null,
      created_at: now,
      read_at: now
    });
    return ok({ id, created_at: now });
  }

  if (method === "GET" && path === "/api/messages") {
    const typeFilter = (query.type ?? "").split(",").filter(Boolean);
    const isRead = query.is_read;
    const filtered = inboxMessages
      .filter(item => {
        if (typeFilter.length > 0 && !typeFilter.includes(item.type)) return false;
        if (isRead === "true" && !item.is_read) return false;
        if (isRead === "false" && item.is_read) return false;
        return true;
      })
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    const page = toNumber(query.page, 1);
    const pageSize = toNumber(query.page_size, 20);
    const { slice, total, page: current, pageSize: size, totalPages } = paginate(filtered, page, pageSize);
    return ok({ items: slice, total, page: current, page_size: size, total_pages: totalPages });
  }

  const messageReadMatch = /^\/api\/messages\/([^/]+)\/read$/.exec(path);
  if (messageReadMatch && method === "PUT") {
    const message = inboxMessages.find(item => item.id === messageReadMatch[1]);
    if (!message) return fail(404, "消息不存在", 404);
    message.is_read = true;
    message.read_at = new Date().toISOString();
    return ok({ id: message.id, is_read: true, read_at: message.read_at });
  }

  const messageDeleteMatch = /^\/api\/messages\/([^/]+)$/.exec(path);
  if (messageDeleteMatch && method === "DELETE") {
    const index = inboxMessages.findIndex(item => item.id === messageDeleteMatch[1]);
    if (index < 0) return fail(404, "消息不存在", 404);
    inboxMessages.splice(index, 1);
    return ok({ id: messageDeleteMatch[1], deleted: true });
  }

  // ─── 管理员广播 ──────────────────────────────────────────────
  if (method === "POST" && path === "/api/admin/messages/broadcast") {
    const title = String(body.title ?? "").trim();
    const content = String(body.content ?? "").trim();
    if (!title || !content) return fail(400, "请填写标题和内容", 400);
    const targetRole = body.target_role === "user" || body.target_role === "super_admin" ? body.target_role : "all";
    const estimated = targetRole === "all" ? 128 : targetRole === "user" ? 125 : 3;
    const id = nextMockId("broadcast_");
    broadcasts.unshift({
      id,
      title,
      content,
      target_role: targetRole,
      estimated_recipients: estimated,
      created_at: new Date().toISOString()
    });
    return ok({ id, estimated_recipients: estimated });
  }

  if (method === "GET" && path === "/api/admin/messages/sent") {
    const page = toNumber(query.page, 1);
    const pageSize = toNumber(query.page_size, 20);
    const sorted = [...broadcasts].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    const { slice, total, page: current, pageSize: size } = paginate(sorted, page, pageSize);
    return ok({ items: slice, total, page: current, page_size: size });
  }

  // ─── 埋点监控 ────────────────────────────────────────────────
  if (method === "GET" && path === "/api/admin/analytics/overview") {
    return ok(getAnalyticsOverview());
  }

  if (method === "GET" && path === "/api/admin/analytics/realtime") {
    return ok(getAnalyticsRealtime());
  }

  if (method === "GET" && path === "/api/admin/analytics/errors") {
    return ok(getAnalyticsErrors());
  }

  if (method === "GET" && path === "/api/admin/analytics/trend") {
    const metric = query.metric ?? "pv";
    const range = query.range ?? "24h";
    const granularity = query.granularity ?? "hour";
    return ok(getAnalyticsTrend(metric, range, granularity));
  }

  if (method === "GET" && path === "/api/admin/analytics/performance") {
    const metric = query.metric ?? "lcp";
    const range = query.range ?? "24h";
    return ok(getAnalyticsPerformance(metric, range));
  }

  if (method === "GET" && path === "/api/admin/analytics/funnel") {
    const funnelName = query.funnel_name ?? "survey_creation";
    return ok(getAnalyticsFunnel(funnelName));
  }

  return null;
}

/** 构造 CSV 导出文件（由 adapter 以 Blob 形式返回） */
export function buildExportBlob(surveyId: string): Blob {
  const { csv } = buildSurveyCsv(surveyId);
  // 追加 BOM，避免 Excel 打开中文乱码
  return new Blob([`\ufeff${csv}`], { type: "text/csv;charset=utf-8" });
}

export { type MockMediaAsset };
