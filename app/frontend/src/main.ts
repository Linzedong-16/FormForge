import "./public-path";
import { createApp } from "vue";
import type { App as VueApp } from "vue";
import { createPinia } from "pinia";
import { renderWithQiankun, qiankunWindow } from "vite-plugin-qiankun/es/helper";
import "./style.css";
import "@arco-design/web-vue/dist/arco.css";
// 项目级设计令牌（阴影/圆角）与次要状态容器工具类 —— 必须在 arco.css 之后引入，
// 否则会被 Arco 的默认样式覆盖回去
import "./styles/tokens.css";
import "./styles/state-containers.css";
// Element Plus 全局导入 — 供问卷渲染引擎使用（引擎内 el-* 组件依赖此全局注册）
import ElementPlus from "element-plus";
import "element-plus/dist/index.css";
import ArcoVue from "@arco-design/web-vue";
import ArcoVueIcon from "@arco-design/web-vue/es/icon";
import { Message } from "@arco-design/web-vue";
// vue-i18n — 问卷引擎组件（Cascader / DateTime / Transfer 等）内部使用 useI18n
import { createI18n } from "vue-i18n";
import App from "./App.vue";
import { createAppRouter } from "./router";
import type { AppRouter } from "./router";
import { initUserStore } from "./store";
import { useUserStore } from "./store/modules/user";
import { resolveNavigation } from "./router/guard";

// 导入问卷引擎的 i18n 消息，确保引擎组件渲染时 useI18n() 能获取到文案
import { engineMessages } from "monorepo-survey-engine";
import { initTheme } from "./composables/useTheme";

// i18n 实例：合并引擎翻译消息，保证问卷组件渲染时 useI18n() 能获取到文案
const i18n = createI18n({
  legacy: false,
  locale: "zh-CN",
  fallbackLocale: "zh-CN",
  messages: engineMessages as Parameters<typeof createI18n>[0]["messages"]
});

// qiankun 环境下的当前 Vue 应用实例（支持重复挂载/卸载）
let instance: VueApp<Element> | null = null;

// 导出 router 实例，供组件使用（解决多实例问题）
let appRouter: AppRouter | null = null;

/**
 * 创建并挂载 frontend 子应用
 *
 * @param container  qiankun 提供的挂载容器（独立运行时为 undefined）
 * @param routerBase 路由基路径（qiankun 场景 '/admin'，独立运行 '/'）
 */
function render(container?: Element | null, routerBase = "/") {
  appRouter = createAppRouter(routerBase);
  // 每次挂载创建新的 Pinia 实例，确保 qiankun 沙箱内状态隔离
  const pinia = createPinia();

  instance = createApp(App);
  instance.use(ArcoVue, { componentPrefix: "arco" });
  instance.use(ArcoVueIcon);
  instance.use(ElementPlus);
  instance.use(i18n);
  instance.use(pinia);
  instance.use(appRouter);

  // ── 主题初始化：从 localStorage 恢复/系统偏好回退 ─────────
  initTheme();

  // ── 路由守卫：非登录页校验认证状态 ──────────────────────
  appRouter.beforeEach(async (to, _from, next) => {
    // 等待 user store 恢复 Token
    await initUserStore();
    const userStore = useUserStore();

    const result = resolveNavigation(to, {
      isLoggedIn: userStore.isLoggedIn,
      isSuperAdmin: userStore.isSuperAdmin
    });

    if (result === true) {
      return next();
    }
    if (result === "/" && to.meta?.requiresSuperAdmin) {
      Message.error("无权限访问该页面");
    }
    return next(result);
  });

  // qiankun 场景：挂载到子容器内的 #app；独立运行：直接挂载 '#app'
  const mountTarget = container ? container.querySelector("#app") : "#app";
  instance.mount(mountTarget as string | Element);
}

// 导出 getCurrentRouter 函数供组件使用
export function getCurrentRouter(): AppRouter | null {
  return appRouter;
}

/**
 * 应用启动入口
 *
 * - standalone（静态演示部署）：先注入本地 Mock 适配器，再以 BASE_URL 作为路由基路径独立挂载
 * - qiankun 微前端：注册生命周期，由主应用调用 mount 挂载
 * - 普通独立运行：直接挂载到 #app
 */
function bootstrap() {
  if (import.meta.env.MODE === "standalone") {
    void import("./standalone/setup")
      .then(({ setupStandaloneMock }) => setupStandaloneMock())
      .then(() => {
        render(undefined, import.meta.env.BASE_URL);
      })
      .catch(err => {
        console.error("[frontend] standalone 启动失败:", err);
      });
    return;
  }

  // ── qiankun 生命周期注册 ──────────────────────────────────────
  // renderWithQiankun 将生命周期以 IIFE 方式注册到 window（由 vite-plugin-qiankun 桥接），
  // 解决 qiankun eval() 无法访问 ES Module export 的根本问题
  renderWithQiankun({
    mount(props) {
      console.log("[frontend] mount", props);
      render(props.container as Element | null, (props.routerBase as string) || "/admin");
    },
    bootstrap() {
      console.log("[frontend] bootstrap");
    },
    unmount() {
      console.log("[frontend] unmount");
      instance?.unmount();
      instance = null;
    },
    update() {}
  });

  // 独立运行（非 qiankun 环境）
  if (!qiankunWindow.__POWERED_BY_QIANKUN__) {
    render();
  }
}

bootstrap();
