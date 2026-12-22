/**
 * 管理后台 standalone 演示模式 —— Axios Mock 适配器
 *
 * 替换 axios 默认 HTTP 适配器，拦截 `/api/*` 请求并交给 handlers 处理。
 * 模拟 120~320ms 网络延迟，并保持与真实后端一致的响应结构。
 */
import { AxiosError, type AxiosAdapter, type AxiosResponse, type InternalAxiosRequestConfig } from "axios";
import { buildExportBlob, handleRequest } from "./handlers";
import { log } from "./data";

function delay(): Promise<void> {
  const wait = 120 + Math.random() * 200;
  return new Promise(resolve => setTimeout(resolve, wait));
}

function parseQuery(config: InternalAxiosRequestConfig, search: string): Record<string, string> {
  const query: Record<string, string> = {};
  const params = config.params as Record<string, unknown> | undefined;
  if (params && typeof params === "object") {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null && value !== "") {
        query[key] = String(value);
      }
    }
  }
  if (search) {
    const searchParams = new URLSearchParams(search);
    searchParams.forEach((value, key) => {
      query[key] = value;
    });
  }
  return query;
}

function parseBody(data: unknown): Record<string, unknown> {
  if (typeof data === "string") {
    try {
      const parsed: unknown = JSON.parse(data);
      return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  if (data && typeof data === "object" && !(typeof FormData !== "undefined" && data instanceof FormData)) {
    return data as Record<string, unknown>;
  }
  return {};
}

export const standaloneMockAdapter: AxiosAdapter = async (config: InternalAxiosRequestConfig) => {
  const rawUrl = (config.baseURL ?? "") + (config.url ?? "");
  const method = (config.method ?? "get").toUpperCase();

  if (!rawUrl.startsWith("/api")) {
    log("非 API 请求跳过", `${method} ${rawUrl}`);
    return {
      data: null,
      status: 200,
      statusText: "OK (standalone skipped)",
      headers: {},
      config
    } as AxiosResponse;
  }

  await delay();

  const [pathnamePart, search = ""] = rawUrl.split("?");
  const pathname = pathnamePart ?? "";
  const query = parseQuery(config, search);

  // CSV 导出：serverClient 设置了 responseType: "blob"，直接返回 Blob 文件流
  if (config.responseType === "blob") {
    const surveyIdMatch = /^\/api\/admin\/surveys\/([^/]+)\/responses\/export$/.exec(pathname);
    const surveyId = surveyIdMatch?.[1];
    const blob = surveyId ? buildExportBlob(surveyId) : new Blob([], { type: "text/csv;charset=utf-8" });
    return {
      data: blob,
      status: 200,
      statusText: "OK",
      headers: { "content-type": "text/csv;charset=utf-8" },
      config
    } as AxiosResponse;
  }

  const result = await handleRequest({
    method,
    path: pathname,
    query,
    body: parseBody(config.data),
    config
  });

  if (!result) {
    const message = `Mock 路由未配置: ${method} ${pathname}`;
    console.warn(`[Admin Mock] ${message}`);
    return Promise.reject(
      new AxiosError(message, "ERR_MOCK_NOT_FOUND", config, null, {
        data: { code: 404, msg: "Mock 路由未配置", data: null },
        status: 404,
        statusText: "Not Found (standalone mock)",
        headers: {},
        config
      } as AxiosResponse)
    );
  }

  const status = result.status ?? 200;
  const payload = { code: result.code, msg: result.msg, data: result.data };
  const response: AxiosResponse = {
    data: payload,
    status,
    statusText: status >= 400 ? "Error (standalone mock)" : "OK",
    headers: {},
    config
  };

  if (status >= 400) {
    // 与真实适配器一致：非 2xx 响应以 AxiosError reject，交由响应拦截器统一处理
    return Promise.reject(new AxiosError(result.msg || "请求失败", String(status), config, null, response));
  }

  return response;
};
