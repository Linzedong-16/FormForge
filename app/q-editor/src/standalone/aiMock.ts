/**
 * Standalone 模式 AI 生成 / 润色模拟流
 *
 * 真实实现通过 SSE（@microsoft/fetch-event-source 的 fetch 请求）直连后端，
 * 而 GitHub Pages 静态演示没有后端，fetch 不会被 axios Mock 适配器拦截，
 * 因此这两个功能在演示环境下会直接请求失败。
 *
 * 该模块提供与 createAIGenerateStream / createAIPolishStream 接口兼容的
 * 纯前端模拟流：按真实 SSE 的事件顺序（token → component → done）异步回调，
 * 支持 abort() 取消，让演示环境下的 AI 面板可以完整走通「生成 → 应用到编辑器」
 * 与「润色 → 应用到编辑器」的交互闭环。
 */
import type {
  AIGenerateStreamOptions,
  AIGenerateResult,
  AIComponentPreview,
  AIPolishStreamOptions,
  AIPolishResult
} from "monorepo-sse-client/ai";
import type { AIComponent } from "monorepo-code-common";
import { log } from "./data";

type StreamController = { abort: () => void };

/** 每个 token 节拍的间隔（毫秒） */
const TOKEN_INTERVAL_MS = 35;
/** token 节拍总数（把整段模拟文本切成固定份数，保证演示时长稳定在 1.5s 左右） */
const TOKEN_TICKS = 45;
/** 模拟流启动前的首包等待（毫秒） */
const FIRST_TICK_DELAY_MS = 250;

const sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

/** 从自然语言描述中提取调研主题（去掉常见动词、量词与"问卷"字样） */
function extractTopic(prompt: string): string {
  const topic = prompt
    .replace(/^(请|帮我|帮忙|麻烦|生成|创建|设计|制作|做)+/, "")
    .replace(/(一份|一个|一张|一套)/g, "")
    .replace(/(关于|有关)/g, "")
    .replace(/(的)?(调查问卷|调研问卷|问卷|表单|调查)/g, "")
    .replace(/[，。！？、,.!?\s"“”'‘’《》【】()（）]/g, "")
    .trim();
  return topic.slice(0, 14) || "问卷调研";
}

/** 把题目数限制在后端 Zod 校验允许的范围内（5~20） */
function clampCount(count: number | undefined): number {
  const value = Math.trunc(count ?? 10);
  if (!Number.isFinite(value)) return 10;
  return Math.min(20, Math.max(5, value));
}

/** 组装单个组件的 config（仅含 AI 允许返回的 status / isShow 字段） */
function buildConfig(title: string, desc: string, options?: string[]): Record<string, unknown> {
  return {
    title: { status: title, isShow: true },
    desc: { status: desc, isShow: desc.length > 0 },
    ...(options ? { options: { status: options, isShow: true } } : {})
  };
}

/** 根据主题生成一组贴近真实问卷的题目模板 */
function buildQuestionPool(topic: string): Array<{
  type: string;
  title: string;
  desc: string;
  options?: string[];
}> {
  return [
    {
      type: "single-select",
      title: `您接触「${topic}」相关产品或服务的时间有多久？`,
      desc: "",
      options: ["不到 1 个月", "1-6 个月", "6-12 个月", "1 年以上"]
    },
    {
      type: "single-select",
      title: `您对「${topic}」的整体满意度如何？`,
      desc: "请根据您的真实体验选择最符合的一项",
      options: ["非常满意", "比较满意", "一般", "不太满意", "非常不满意"]
    },
    {
      type: "rate-score",
      title: `请为「${topic}」的整体体验打分`,
      desc: "1 分为最低，5 分为最高",
      options: ["1 分", "2 分", "3 分", "4 分", "5 分"]
    },
    {
      type: "multi-select",
      title: `您最看重「${topic}」的哪些方面？（可多选）`,
      desc: "",
      options: ["功能实用", "操作便捷", "响应速度", "价格合理", "服务支持", "界面美观"]
    },
    {
      type: "single-select",
      title: `您向他人推荐「${topic}」的意愿如何？`,
      desc: "",
      options: ["非常愿意", "愿意", "一般", "不太愿意", "不愿意"]
    },
    {
      type: "text-input",
      title: `您认为「${topic}」目前最需要改进的地方是什么？`,
      desc: "欢迎写下您的具体建议"
    },
    {
      type: "multi-select",
      title: `您通常通过哪些渠道了解「${topic}」？（可多选）`,
      desc: "",
      options: ["亲友推荐", "社交媒体", "搜索引擎", "线下活动", "官方渠道", "其他"]
    },
    {
      type: "rate-score",
      title: `您对「${topic}」的性价比评价如何？`,
      desc: "1 分为最低，5 分为最高",
      options: ["1 分", "2 分", "3 分", "4 分", "5 分"]
    },
    {
      type: "single-select",
      title: `未来您是否愿意继续使用「${topic}」相关服务？`,
      desc: "",
      options: ["一定会", "可能会", "不确定", "可能不会", "一定不会"]
    },
    {
      type: "text-input",
      title: `请分享一次您对「${topic}」印象深刻的体验`,
      desc: ""
    },
    {
      type: "single-select",
      title: "您的年龄段是？",
      desc: "仅用于统计分析，不会泄露个人信息",
      options: ["18 岁以下", "18-25 岁", "26-35 岁", "36-45 岁", "46 岁及以上"]
    },
    {
      type: "single-select",
      title: "您目前的职业是？",
      desc: "",
      options: ["学生", "企业职员", "自由职业", "管理者", "其他"]
    }
  ];
}

/** 组装模拟 AI 生成的完整问卷数据 */
function buildGeneratedSurvey(
  prompt: string,
  count: number | undefined
): {
  title: string;
  description: string;
  rawComponents: AIComponent[];
} {
  const topic = extractTopic(prompt);
  const title = topic.endsWith("问卷") ? topic : `${topic}调查问卷`;
  const description = `感谢您参与本次「${topic}」调研。本问卷约需 2-3 分钟，所有数据仅用于统计分析，请根据真实感受作答。`;

  const pool = buildQuestionPool(topic);
  const total = clampCount(count);

  // 卷首说明组件：让应用生成的问卷在编辑器/预览页能展示标题与说明
  const rawComponents: AIComponent[] = [
    {
      type: "text-note",
      config: {
        title: { status: title, isShow: true },
        desc: { status: description, isShow: true }
      }
    }
  ];

  for (let i = 0; i < total; i++) {
    const template = pool[i % pool.length]!;
    const round = Math.floor(i / pool.length);
    const questionTitle = round > 0 ? `${template.title}（补充题 ${i + 1}）` : template.title;
    rawComponents.push({
      type: template.type,
      config: buildConfig(questionTitle, template.desc, template.options)
    });
  }

  return { title, description, rawComponents };
}

/** 取组件标题（用于组件预览列表） */
function componentTitle(component: AIComponent): string {
  const title = component.config.title;
  if (title && typeof title === "object") {
    const status = (title as Record<string, unknown>).status;
    if (typeof status === "string") return status;
  }
  return "";
}

/** 把组件数组转换为 SSE done 事件里的摘要列表 */
function toPreviews(components: AIComponent[]): Array<{ type: string; title: string }> {
  return components.map(component => ({ type: component.type, title: componentTitle(component) }));
}

/**
 * 创建模拟 AI 生成流
 *
 * 与 createAIGenerateStream 的 options 结构一致，返回同样的 { abort } 控制器。
 */
export function createStandaloneAIGenerateStream(options: AIGenerateStreamOptions): StreamController {
  let aborted = false;

  const run = async () => {
    log("AI 生成（standalone 模拟）", { prompt: options.prompt, count: options.count });

    await sleep(FIRST_TICK_DELAY_MS);
    if (aborted) return;

    const { title, description, rawComponents } = buildGeneratedSurvey(options.prompt, options.count);
    const previews: AIComponentPreview[] = rawComponents.map((component, index) => ({
      index,
      type: component.type,
      title: componentTitle(component)
    }));

    // 模拟模型原始输出的 JSON 文本，按节拍流式吐出
    const rawText = JSON.stringify({ title, description, components: rawComponents }, null, 2);
    const chunkSize = Math.max(12, Math.ceil(rawText.length / TOKEN_TICKS));
    let emittedCount = 0;

    for (let pos = 0; pos < rawText.length; pos += chunkSize) {
      if (aborted) return;
      options.onToken?.(rawText.slice(pos, pos + chunkSize));

      // 按文本进度同步吐出已解析的组件事件（与真实后端增量解析一致）
      const progress = Math.min(1, (pos + chunkSize) / rawText.length);
      const targetCount = Math.floor(progress * previews.length);
      while (emittedCount < targetCount) {
        const preview = previews[emittedCount];
        if (preview) options.onComponent?.(preview);
        emittedCount++;
      }

      await sleep(TOKEN_INTERVAL_MS);
    }

    if (aborted) return;

    // 兜底补齐剩余组件事件
    while (emittedCount < previews.length) {
      const preview = previews[emittedCount];
      if (preview) options.onComponent?.(preview);
      emittedCount++;
    }

    const result: AIGenerateResult = {
      title,
      description,
      components: previews,
      _rawComponents: rawComponents.map(c => ({ type: c.type, config: c.config })),
      warnings: []
    };

    options.onDone?.(result);
    options.onClose?.();
  };

  run().catch(err => {
    if (aborted) return;
    console.error("[Standalone Mock] AI 生成模拟流异常", err);
    options.onError?.("AI 服务暂时不可用");
  });

  return {
    abort() {
      aborted = true;
    }
  };
}

// ══════════════════════════════════════════════════════════════
//  AI 问卷润色模拟
// ══════════════════════════════════════════════════════════════

const ALL_ASPECTS = ["order", "wording", "options", "structure", "length"] as const;

/** 未选择任何维度时按"全部维度"处理（与后端一致） */
function resolveActiveAspects(aspects: string[] | undefined): Set<string> {
  if (!aspects || aspects.length === 0) return new Set(ALL_ASPECTS);
  return new Set(aspects);
}

/** 深拷贝组件，避免模拟润色时直接改到编辑器原始状态对象 */
function cloneComponent(component: AIComponent): AIComponent {
  let config: Record<string, unknown> = {};
  try {
    config = JSON.parse(JSON.stringify(component.config ?? {})) as Record<string, unknown>;
  } catch {
    config = { ...component.config };
  }
  return { type: component.type, config };
}

function getComponentTitle(component: AIComponent): string {
  const title = component.config.title;
  if (title && typeof title === "object" && !Array.isArray(title)) {
    const status = (title as Record<string, unknown>).status;
    if (typeof status === "string") return status.trim();
  }
  if (typeof title === "string") return title.trim();
  return "";
}

function setComponentTitle(component: AIComponent, title: string): void {
  const current = component.config.title;
  if (current && typeof current === "object" && !Array.isArray(current)) {
    (current as Record<string, unknown>).status = title;
    (current as Record<string, unknown>).isShow = true;
  } else {
    component.config.title = { status: title, isShow: true };
  }
}

function setComponentDesc(component: AIComponent, desc: string): void {
  const current = component.config.desc;
  if (current && typeof current === "object" && !Array.isArray(current)) {
    (current as Record<string, unknown>).status = desc;
    (current as Record<string, unknown>).isShow = desc.length > 0;
  } else {
    component.config.desc = { status: desc, isShow: desc.length > 0 };
  }
}

/** 读取字符串数组形式的选项；非字符串数组（图片题、滑块等）返回 null */
function getStringOptions(component: AIComponent): string[] | null {
  const options = component.config.options;
  if (!options || typeof options !== "object" || Array.isArray(options)) return null;
  const status = (options as Record<string, unknown>).status;
  if (!Array.isArray(status) || !status.every(item => typeof item === "string")) return null;
  return status as string[];
}

function setStringOptions(component: AIComponent, options: string[]): void {
  const current = component.config.options;
  if (current && typeof current === "object" && !Array.isArray(current)) {
    (current as Record<string, unknown>).status = options;
    (current as Record<string, unknown>).isShow = true;
  } else {
    component.config.options = { status: options, isShow: true };
  }
}

/** 需要以问号结尾的提问型组件 */
function isQuestionType(type: string): boolean {
  return [
    "single-select",
    "multi-select",
    "option-select",
    "single-pic-select",
    "multi-pic-select",
    "rate-score",
    "slider",
    "date-time",
    "cascader",
    "transfer",
    "matrix-single"
  ].includes(type);
}

/** 普通选择题类型（选项为字符串数组，可补充"其他"项） */
function isChoiceType(type: string): boolean {
  return ["single-select", "multi-select", "option-select"].includes(type);
}

/** 题目在"由易到难"顺序中的分组权重 */
function orderWeight(type: string): number {
  if (type === "text-note") return 0;
  if (isChoiceType(type)) return 1;
  if (type === "text-input") return 3;
  return 2;
}

/** 组装模拟润色结果 */
function buildPolishedSurvey(options: AIPolishStreamOptions): {
  title: string;
  description: string;
  rawComponents: AIComponent[];
  changes: string[];
} {
  const source = options.surveyContent;
  const active = resolveActiveAspects(options.aspects);
  const rawComponents = (source.components ?? []).map(cloneComponent);
  const changes: string[] = [];

  let title = (source.title ?? "").trim();
  let description = (source.description ?? "").trim();

  // ── 措辞优化：规范空白、问句补全问号 ──────────────────────────
  if (active.has("wording")) {
    let count = 0;
    for (const component of rawComponents) {
      const current = getComponentTitle(component);
      if (!current) continue;

      let next = current.replace(/\s+/g, " ").trim();
      if (isQuestionType(component.type)) {
        if (!/[？?]$/.test(next)) {
          next = `${next.replace(/[。.!！，,；;：:]+$/, "")}？`;
        } else if (next.endsWith("?")) {
          next = `${next.slice(0, -1)}？`;
        }
      }
      if (next !== current) {
        setComponentTitle(component, next);
        count++;
      }
    }
    if (count > 0) changes.push(`优化了 ${count} 道题目的措辞，使问题表达更清晰、语气更自然`);
  }

  // ── 选项完善：去重、去空白，选择题补充"其他"项 ────────────────
  if (active.has("options")) {
    let count = 0;
    for (const component of rawComponents) {
      const options = getStringOptions(component);
      if (!options) continue;

      const cleaned = Array.from(new Set(options.map(option => option.trim()).filter(option => option.length > 0)));
      if (cleaned.length < 2) {
        cleaned.push("其他");
      } else if (isChoiceType(component.type) && cleaned.length < 10 && !cleaned.includes("其他")) {
        cleaned.push("其他");
      }

      if (cleaned.length !== options.length || cleaned.some((option, index) => option !== options[index])) {
        setStringOptions(component, cleaned);
        count++;
      }
    }
    if (count > 0) changes.push(`完善了 ${count} 道选择题的选项，去除重复项并补充兜底选项`);
  }

  // ── 结构优化：确保卷首有标题与说明组件 ────────────────────────
  if (active.has("structure")) {
    const first = rawComponents[0];
    if (first && first.type === "text-note") {
      const firstDesc = first.config.desc;
      const firstDescStatus =
        firstDesc && typeof firstDesc === "object" && !Array.isArray(firstDesc)
          ? (firstDesc as Record<string, unknown>).status
          : undefined;
      if (typeof firstDescStatus !== "string" || firstDescStatus.trim().length === 0) {
        const nextDesc = description || "感谢您参与本次调研，您的反馈对我们非常重要。";
        setComponentDesc(first, nextDesc);
        description = nextDesc;
        changes.push("完善了卷首说明，明确调研目的与作答提示");
      }
    } else {
      const fallbackDesc = description || "感谢您参与本次调研，您的反馈对我们非常重要。";
      description = fallbackDesc;
      rawComponents.unshift({
        type: "text-note",
        config: {
          title: { status: title || "调研问卷", isShow: true },
          desc: { status: fallbackDesc, isShow: true }
        }
      });
      changes.push("补充了卷首标题与说明组件，整体结构更完整");
    }
  }

  // ── 长度调整：题目偏少时补充一道开放题 ────────────────────────
  if (active.has("length")) {
    const questionCount = rawComponents.filter(component => component.type !== "text-note").length;
    const hasOpenInput = rawComponents.some(
      component => component.type === "text-input" && /建议|意见|其他/.test(getComponentTitle(component))
    );
    if (questionCount < 10 && !hasOpenInput) {
      rawComponents.push({
        type: "text-input",
        config: buildConfig("您还有其他建议或意见吗？", "欢迎补充任何想法，帮助我们持续改进。")
      });
      changes.push("补充了 1 道开放式问题，便于收集更具体的反馈");
    }
  }

  // ── 题目排序：说明 → 选择题 → 量表题 → 开放题 ──────────────────
  if (active.has("order")) {
    const indexed = rawComponents.map((component, index) => ({ component, index }));
    const sorted = [...indexed].sort((a, b) => {
      const diff = orderWeight(a.component.type) - orderWeight(b.component.type);
      return diff !== 0 ? diff : a.index - b.index;
    });
    const reordered = sorted.some((item, index) => item.index !== index);
    if (reordered) {
      rawComponents.splice(0, rawComponents.length, ...sorted.map(item => item.component));
      changes.push("调整了题目顺序，按由易到难编排，更符合作答节奏");
    }
  }

  // 优先从卷首说明组件兜底标题 / 描述
  if (!title || !description) {
    const first = rawComponents[0];
    if (first && first.type === "text-note") {
      if (!title) title = getComponentTitle(first) || "润色后的问卷";
      if (!description) {
        const desc = first.config.desc;
        if (desc && typeof desc === "object" && !Array.isArray(desc)) {
          const status = (desc as Record<string, unknown>).status;
          if (typeof status === "string") description = status.trim();
        }
      }
    }
  }
  if (!title) title = "润色后的问卷";
  if (!description) description = "感谢您的参与，您的反馈对我们非常重要。";

  // 保证至少有一条变更说明，便于面板展示
  if (changes.length === 0) {
    changes.push(`已按指令「${options.instructions.trim().slice(0, 30)}」完成检查，当前问卷表达规范、结构完整`);
  }

  return { title, description, rawComponents, changes };
}

/**
 * 创建模拟 AI 润色流
 *
 * 与 createAIPolishStream 的 options 结构一致；润色只产生 token + done 事件。
 */
export function createStandaloneAIPolishStream(options: AIPolishStreamOptions): StreamController {
  let aborted = false;

  const run = async () => {
    log("AI 润色（standalone 模拟）", {
      instructions: options.instructions,
      aspects: options.aspects,
      componentCount: options.surveyContent.components?.length ?? 0
    });

    await sleep(FIRST_TICK_DELAY_MS);
    if (aborted) return;

    const { title, description, rawComponents, changes } = buildPolishedSurvey(options);

    const rawText = JSON.stringify(
      {
        title,
        description,
        components: rawComponents,
        changes
      },
      null,
      2
    );
    const chunkSize = Math.max(12, Math.ceil(rawText.length / TOKEN_TICKS));

    for (let pos = 0; pos < rawText.length; pos += chunkSize) {
      if (aborted) return;
      options.onToken?.(rawText.slice(pos, pos + chunkSize));
      await sleep(TOKEN_INTERVAL_MS);
    }

    if (aborted) return;

    const result: AIPolishResult = {
      title,
      description,
      components: toPreviews(rawComponents),
      _rawComponents: rawComponents.map(component => ({ type: component.type, config: component.config })),
      changes,
      warnings: []
    };

    options.onDone?.(result);
    options.onClose?.();
  };

  run().catch(err => {
    if (aborted) return;
    console.error("[Standalone Mock] AI 润色模拟流异常", err);
    options.onError?.("AI 服务暂时不可用");
  });

  return {
    abort() {
      aborted = true;
    }
  };
}
