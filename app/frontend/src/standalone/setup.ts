/**
 * 管理后台 standalone 演示模式 —— 初始化入口
 *
 * 为 authClient / serverClient 注入 Mock 适配器，并在从工作台跳转过来时
 * 复用同一浏览器会话中的登录态（q-editor 的 tokens 与用户信息）。
 */
import type { AxiosInstance } from "axios";
import { standaloneMockAdapter } from "./adapter";
import { log } from "./data";
import { syncStandaloneSession } from "./session";

function injectMockAdapter(instance: AxiosInstance, name: string) {
  instance.interceptors.request.use(config => {
    const fullUrl = (config.baseURL ?? "") + (config.url ?? "");
    if (fullUrl.startsWith("/api")) {
      config.adapter = standaloneMockAdapter;
    }
    return config;
  });
  log(`${name} 已注入 standalone mock 适配器`);
}

/**
 * 复用问卷工作台（q-editor）的演示登录态，并把后台登录态同步回工作台。
 *
 * 两边存储键不同（见 ./session.ts 模块说明），启动时做一次对齐，
 * 实现"工作台登录后进入后台免登录"以及"后台登录后返回工作台仍保持登录"。
 */

export async function setupStandaloneMock(): Promise<void> {
  console.log(
    "%c[Admin Mock] %c🎯 管理后台静态演示模式已激活 — 所有 API 请求将使用本地 Mock 数据",
    "color:#10b981;font-weight:bold;font-size:14px",
    "color:inherit"
  );

  syncStandaloneSession();

  const [authModule, serverModule] = await Promise.all([
    import("../api/clients/auth"),
    import("../api/clients/server")
  ]);

  injectMockAdapter(authModule.default, "authClient");
  injectMockAdapter(serverModule.default, "serverClient");

  log("Standalone Mock 系统初始化完成 ✅");
}
