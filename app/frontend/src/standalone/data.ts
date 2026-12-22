/**
 * 管理后台 standalone 演示模式 —— 本地 Mock 数据源
 *
 * 仅在 `--mode standalone` 构建时通过动态导入加载，不影响正常的 qiankun 微前端构建。
 * 数据全部在内存中维护，支持列表筛选、分页以及发布/审核/封禁/上传等交互式演示。
 */

// ══════════════════════════════════════════════════════════════
//  演示账号与通用工具
// ══════════════════════════════════════════════════════════════

export interface DemoAccount {
  id: string;
  email: string;
  username: string;
  role: "super_admin" | "user";
}

export const demoAdminUser: DemoAccount = {
  id: "1",
  email: "admin@example.com",
  username: "系统管理员",
  role: "super_admin"
};

export const demoNormalUser: DemoAccount = {
  id: "2",
  email: "user@example.com",
  username: "测试用户",
  role: "user"
};

/** 演示账号密码表（登录页一键演示登录使用管理员账号） */
export const DEMO_ACCOUNTS: Array<DemoAccount & { password: string }> = [
  { ...demoAdminUser, password: "Admin@123" },
  { ...demoNormalUser, password: "User@123" }
];

export function log(...args: unknown[]): void {
  console.log("%c[Admin Mock]", "color:#10b981;font-weight:bold", ...args);
}

export function nextMockId(prefix = ""): string {
  nextMockIdSeed += 1;
  return `${prefix}${nextMockIdSeed}`;
}
let nextMockIdSeed = 1000;

export function isoMinutesAgo(minutesAgo: number): string {
  return new Date(Date.now() - minutesAgo * 60_000).toISOString();
}

export function isoDaysAgo(daysAgo: number, hourOffset = 0): string {
  return new Date(Date.now() - daysAgo * 86_400_000 + hourOffset * 3_600_000).toISOString();
}

export function dateOnly(daysAgo: number): string {
  const d = new Date(Date.now() - daysAgo * 86_400_000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 稳定伪随机数生成器（同一 seed 每次刷新得到相同演示数据） */
export function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function hashString(value: string): number {
  let hash = 7;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) % 2147483647;
  }
  return hash;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

// ══════════════════════════════════════════════════════════════
//  问卷与组件
// ══════════════════════════════════════════════════════════════

export interface MockComponent {
  id: string;
  survey_id?: string;
  type: string;
  config: Record<string, unknown>;
  order_index: number;
  required: 0 | 1;
  created_at: string;
  updated_at: string;
}

function baseTextConfig(): Record<string, unknown> {
  return {
    position: { currentStatus: 0, status: ["左对齐", "居中"], isShow: true, name: "position-editor" },
    titleSize: { currentStatus: 0, status: ["22", "20", "18"], isShow: true, name: "size-editor" },
    descSize: { currentStatus: 0, status: ["16", "14", "12"], isShow: true, name: "size-editor" },
    titleWeight: { currentStatus: 0, status: ["粗体", "正常"], isShow: true, name: "weight-editor" },
    descWeight: { currentStatus: 1, status: ["粗体", "正常"], isShow: true, name: "weight-editor" },
    titleItalic: { currentStatus: 1, status: ["斜体", "正常"], isShow: true, name: "italic-editor" },
    descItalic: { currentStatus: 1, status: ["斜体", "正常"], isShow: true, name: "italic-editor" },
    titleColor: { status: "#18181b", isShow: true, name: "color-editor" },
    descColor: { status: "#909399", isShow: true, name: "color-editor" }
  };
}

/** 构建一套与问卷渲染引擎兼容的演示组件（含展示型、单选、多选、评分、文本题） */
export function buildDemoComponents(ownerId: string, title: string): MockComponent[] {
  const now = new Date().toISOString();
  const make = (
    suffix: string,
    type: string,
    config: Record<string, unknown>,
    order_index: number,
    required: 0 | 1
  ): MockComponent => ({
    id: `${ownerId}_comp_${suffix}`,
    survey_id: ownerId,
    type,
    config,
    order_index,
    required,
    created_at: now,
    updated_at: now
  });

  return [
    make(
      "01",
      "text_note",
      {
        type: { currentStatus: 0, status: [0, 1], isShow: false, name: "text-type-editor" },
        title: { status: title, isShow: true, name: "title-editor" },
        desc: { status: "", isShow: true, name: "desc-editor" },
        ...baseTextConfig()
      },
      0,
      1
    ),
    make(
      "02",
      "text_note",
      {
        type: { currentStatus: 1, status: [0, 1], isShow: false, name: "text-type-editor" },
        title: { status: "", isShow: true, name: "title-editor" },
        desc: { status: "感谢您抽出时间参与本次调查，您的反馈对我们非常重要！", isShow: true, name: "desc-editor" },
        ...baseTextConfig()
      },
      1,
      0
    ),
    make(
      "03",
      "single_select",
      {
        type: { currentStatus: 2, status: [2, 3, 10, 4], isShow: false, name: "text-type-editor" },
        title: { status: "您对目前工作环境的满意程度？", isShow: true, name: "title-editor" },
        desc: { status: "", isShow: true, name: "desc-editor" },
        options: {
          status: ["非常满意", "比较满意", "一般", "不太满意", "非常不满意"],
          currentStatus: 0,
          isShow: true,
          name: "options-editor"
        },
        ...baseTextConfig()
      },
      2,
      1
    ),
    make(
      "04",
      "multi_select",
      {
        type: { currentStatus: 3, status: [2, 3, 10, 4], isShow: false, name: "text-type-editor" },
        title: { status: "您希望公司在哪些方面做出改善？（可多选）", isShow: true, name: "title-editor" },
        desc: { status: "", isShow: true, name: "desc-editor" },
        options: {
          status: ["薪资福利", "晋升机制", "工作氛围", "培训学习", "弹性工作"],
          currentStatus: 0,
          isShow: true,
          name: "options-editor"
        },
        ...baseTextConfig()
      },
      3,
      1
    ),
    make(
      "05",
      "rate_score",
      {
        type: { currentStatus: 7, status: [7], isShow: false, name: "text-type-editor" },
        title: { status: "请对整体工作体验打分（1-5 分）", isShow: true, name: "title-editor" },
        desc: { status: "1 分最低，5 分最高", isShow: true, name: "desc-editor" },
        ...baseTextConfig()
      },
      4,
      1
    ),
    make(
      "06",
      "text_input",
      {
        type: { currentStatus: 4, status: [4], isShow: false, name: "text-type-editor" },
        title: { status: "请留下您的其他建议或意见", isShow: true, name: "title-editor" },
        desc: { status: "", isShow: true, name: "desc-editor" },
        placeholder: { status: "请在此输入...", isShow: true, name: "text-input-type-editor" },
        ...baseTextConfig()
      },
      5,
      0
    )
  ];
}

export interface MockSurvey {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  status: 0 | 1 | 2;
  page_size: number;
  total_questions: number;
  responses_count: number;
  is_public: 0 | 1;
  review_status: "none" | "pending" | "approved" | "rejected";
  created_at: string;
  updated_at: string;
  published_at: string | null;
  closed_at: string | null;
  access_code: string | null;
  components: MockComponent[];
}

function createSurvey(input: {
  id: string;
  title: string;
  description: string;
  status: 0 | 1 | 2;
  responses_count: number;
  review_status: MockSurvey["review_status"];
  createdAtDaysAgo: number;
  updatedAtDaysAgo: number;
  publishedAtDaysAgo: number | null;
  closedAtDaysAgo?: number | null;
}): MockSurvey {
  const components = buildDemoComponents(input.id, input.title);
  return {
    id: input.id,
    user_id: "2",
    title: input.title,
    description: input.description,
    status: input.status,
    page_size: 10,
    total_questions: components.filter(c => c.type !== "text_note").length,
    responses_count: input.responses_count,
    is_public: input.status === 0 ? 0 : 1,
    review_status: input.review_status,
    created_at: isoDaysAgo(input.createdAtDaysAgo),
    updated_at: isoDaysAgo(input.updatedAtDaysAgo),
    published_at: input.publishedAtDaysAgo === null ? null : isoDaysAgo(input.publishedAtDaysAgo),
    closed_at: input.closedAtDaysAgo == null ? null : isoDaysAgo(input.closedAtDaysAgo),
    access_code: null,
    components
  };
}

/** 全局可变问卷列表（支持发布/关闭/删除演示） */
export const surveys: MockSurvey[] = [
  createSurvey({
    id: "demo_10001",
    title: "2026 年度员工满意度调查",
    description: "感谢您抽出时间参与本次调查，您的反馈对我们至关重要",
    status: 1,
    responses_count: 128,
    review_status: "approved",
    createdAtDaysAgo: 20,
    updatedAtDaysAgo: 2,
    publishedAtDaysAgo: 18
  }),
  createSurvey({
    id: "demo_10002",
    title: "产品用户体验反馈问卷",
    description: "帮助我们改进产品体验，您的意见对我们非常重要",
    status: 1,
    responses_count: 76,
    review_status: "approved",
    createdAtDaysAgo: 12,
    updatedAtDaysAgo: 1,
    publishedAtDaysAgo: 10
  }),
  createSurvey({
    id: "demo_10003",
    title: "新功能需求调研（草稿）",
    description: "收集用户对新功能的需求和优先级",
    status: 0,
    responses_count: 0,
    review_status: "pending",
    createdAtDaysAgo: 3,
    updatedAtDaysAgo: 0,
    publishedAtDaysAgo: null
  }),
  createSurvey({
    id: "demo_10004",
    title: "2025 年度客户满意度回访",
    description: "年度客户回访问卷，用于评估服务满意度",
    status: 2,
    responses_count: 54,
    review_status: "approved",
    createdAtDaysAgo: 62,
    updatedAtDaysAgo: 15,
    publishedAtDaysAgo: 58,
    closedAtDaysAgo: 15
  })
];

/** 列表视图（不含组件详情与访问密码） */
export function toSurveyListItem(s: MockSurvey) {
  return {
    id: s.id,
    user_id: s.user_id,
    title: s.title,
    description: s.description,
    status: s.status,
    page_size: s.page_size,
    total_questions: s.total_questions,
    responses_count: s.responses_count,
    is_public: s.is_public,
    review_status: s.review_status,
    created_at: s.created_at,
    updated_at: s.updated_at,
    published_at: s.published_at,
    closed_at: s.closed_at
  };
}

/** 按 id 查找问卷，缺失时回退到第一份演示问卷 */
function resolveSurvey(id: string | undefined): MockSurvey {
  const found = surveys.find(s => s.id === id) ?? surveys[0];
  if (!found) {
    throw new Error(`演示问卷不存在: ${String(id)}`);
  }
  return found;
}

export function toSurveyDetail(s: MockSurvey) {
  return { ...toSurveyListItem(s), access_code: s.access_code, components: s.components };
}

// ══════════════════════════════════════════════════════════════
//  统计概览与单问卷统计
// ══════════════════════════════════════════════════════════════

export function getStatsOverview() {
  const published = surveys.filter(s => s.status === 1).length;
  const totalResponses = surveys.reduce((sum, s) => sum + s.responses_count, 0);
  const trendSeed = seededRandom(hashString(dateOnly(0)));
  const trend_7_days = Array.from({ length: 7 }, (_, idx) => {
    const daysAgo = 6 - idx;
    const base = [12, 18, 15, 26, 22, 31, 42][idx] ?? 0;
    return {
      date: dateOnly(daysAgo),
      count: base + Math.round(trendSeed() * 4)
    };
  });
  const today = trend_7_days[trend_7_days.length - 1]?.count ?? 0;
  const week = trend_7_days.reduce((sum, item) => sum + item.count, 0);
  return {
    total_surveys: surveys.length,
    published_surveys: published,
    total_responses: totalResponses,
    responses_today: today,
    responses_this_week: week,
    trend_7_days
  };
}

export interface MockOptionDistribution {
  label: string;
  count: number;
  percentage: number;
}

export interface MockQuestionStats {
  component_id: string;
  type: string;
  title: string;
  order_index: number;
  total_answers: number;
  options_distribution?: MockOptionDistribution[];
  average?: number;
  min?: number;
  max?: number;
  sample_answers?: string[];
}

const TEXT_SAMPLES = [
  "整体氛围不错，希望晋升通道能更透明一些。",
  "培训机会挺多，但时间安排有时和项目冲突。",
  "弹性办公体验很好，建议继续保持。",
  "团队协作顺畅，跨部门沟通还可以再加强。",
  "希望增加一些技术分享和内部轮岗的机会。",
  "福利政策比较完善，期待更多健康关怀项目。"
];

function buildQuestionStats(survey: MockSurvey): MockQuestionStats[] {
  const seed = hashString(survey.id);
  const rand = seededRandom(seed + 17);
  const respondents = survey.responses_count > 0 ? survey.responses_count : 24;
  const stats: MockQuestionStats[] = [];
  let order = 0;

  for (const comp of survey.components) {
    if (comp.type === "text_note") continue;
    const config = comp.config as {
      title?: { status?: string };
      options?: { status?: string[] };
    };
    const title = config.title?.status ?? "未命名题目";
    order += 1;

    if (comp.type === "single_select" || comp.type === "multi_select" || comp.type === "option_select") {
      const labels = config.options?.status?.length ? config.options.status : ["选项一", "选项二", "选项三", "选项四"];
      const isMulti = comp.type === "multi_select";
      const distribution: MockOptionDistribution[] = labels.map((label, idx) => {
        let count: number;
        if (isMulti) {
          const ratio = 0.25 + rand() * 0.35 + (idx === 0 ? 0.08 : 0);
          count = Math.round(respondents * ratio);
        } else {
          const weights = labels.map((_item, i) => (i === 0 ? 1.4 : i === 1 ? 1.2 : 0.9 - i * 0.12));
          const totalWeight = weights.reduce((sum, w) => sum + w, 0);
          const weight = weights[idx] ?? 0;
          count = Math.round((respondents * weight) / totalWeight);
        }
        return {
          label,
          count,
          percentage: round1((count / respondents) * 100)
        };
      });
      stats.push({
        component_id: comp.id,
        type: comp.type,
        title,
        order_index: order,
        total_answers: respondents,
        options_distribution: distribution
      });
      continue;
    }

    if (comp.type === "rate_score" || comp.type === "slider") {
      const weights = [0.02, 0.04, 0.1, 0.32, 0.52].map(w => w * (0.85 + rand() * 0.3));
      const totalWeight = weights.reduce((sum, w) => sum + w, 0);
      const distribution: MockOptionDistribution[] = weights.map((w, idx) => {
        const count = Math.max(1, Math.round((respondents * w) / totalWeight));
        return {
          label: `${idx + 1} 分`,
          count,
          percentage: round1((count / respondents) * 100)
        };
      });
      const totalAnswers = distribution.reduce((sum, item) => sum + item.count, 0);
      const average = round1(
        distribution.reduce((sum, item, idx) => sum + item.count * (idx + 1), 0) / Math.max(totalAnswers, 1)
      );
      stats.push({
        component_id: comp.id,
        type: comp.type,
        title,
        order_index: order,
        total_answers: totalAnswers,
        average,
        min: 1,
        max: 5,
        options_distribution: distribution
      });
      continue;
    }

    if (comp.type === "text_input" || comp.type.startsWith("personal-info-")) {
      const sampleCount = 4 + Math.floor(rand() * 3);
      const start = Math.floor(rand() * Math.max(TEXT_SAMPLES.length - sampleCount, 1));
      stats.push({
        component_id: comp.id,
        type: comp.type,
        title,
        order_index: order,
        total_answers: Math.round(respondents * 0.68),
        sample_answers: TEXT_SAMPLES.slice(start, start + sampleCount)
      });
      continue;
    }

    stats.push({
      component_id: comp.id,
      type: comp.type,
      title,
      order_index: order,
      total_answers: Math.round(respondents * 0.8),
      options_distribution: ["选项 A", "选项 B", "选项 C"].map((label, idx) => {
        const count = Math.max(1, Math.round((respondents * (0.5 - idx * 0.12)) / 1));
        return { label, count, percentage: round1((count / respondents) * 100) };
      })
    });
  }

  return stats;
}

export function buildSurveyStats(surveyId: string | undefined) {
  const survey = resolveSurvey(surveyId);
  const seed = hashString(survey.id);
  const rand = seededRandom(seed + 41);
  const total = survey.responses_count > 0 ? survey.responses_count : 24;
  const valid = Math.max(1, Math.round(total * 0.94));
  const daily_trend = Array.from({ length: 7 }, (_, idx) => ({
    date: dateOnly(6 - idx),
    count: Math.max(1, Math.round((total / 14) * (0.6 + rand() * 0.9)))
  }));

  return {
    survey_id: survey.id,
    title: survey.title,
    total_responses: total,
    valid_responses: valid,
    completion_rate: round1((valid / total) * 100),
    daily_trend,
    questions: buildQuestionStats(survey)
  };
}

export interface MockAdminResponseItem {
  id: string;
  anonymous_id: string | null;
  status: 0 | 1;
  submitted_at: string | null;
  created_at: string;
  answers: Array<{
    component_id: string;
    component_type: string;
    component_title: string;
    value?: string;
    values?: string[];
  }>;
}

const ANONYMOUS_NAMES = [
  "匿名用户 A",
  "匿名用户 B",
  "匿名用户 C",
  "匿名用户 D",
  "匿名用户 E",
  "匿名用户 F",
  "匿名用户 G",
  "匿名用户 H"
];

export function buildAdminResponses(surveyId: string | undefined): MockAdminResponseItem[] {
  const survey = resolveSurvey(surveyId);
  const rand = seededRandom(hashString(surveyId ?? survey.id) + 73);
  const questionComponents = survey.components.filter(c => c.type !== "text_note");
  const count = Math.min(Math.max(survey.responses_count, 8), 24);

  return Array.from({ length: count }, (_, idx) => {
    const submitted = idx !== count - 1;
    const createdMinutesAgo = idx * 180 + Math.floor(rand() * 60);
    const answers = questionComponents.map(comp => {
      const config = comp.config as { title?: { status?: string }; options?: { status?: string[] } };
      const title = config.title?.status ?? "未命名题目";
      const options = config.options?.status ?? [];

      if (comp.type === "single_select" || comp.type === "option_select") {
        const value = options[Math.floor(rand() * Math.max(options.length, 1))] ?? "非常满意";
        return { component_id: comp.id, component_type: comp.type, component_title: title, value };
      }
      if (comp.type === "multi_select") {
        const picked = options.filter(() => rand() > 0.5);
        const values = picked.length ? picked : options.slice(0, 1);
        return { component_id: comp.id, component_type: comp.type, component_title: title, values };
      }
      if (comp.type === "rate_score" || comp.type === "slider") {
        return {
          component_id: comp.id,
          component_type: comp.type,
          component_title: title,
          value: String(3 + Math.floor(rand() * 3))
        };
      }
      if (comp.type === "text_input") {
        return {
          component_id: comp.id,
          component_type: comp.type,
          component_title: title,
          value: TEXT_SAMPLES[Math.floor(rand() * TEXT_SAMPLES.length)] ?? ""
        };
      }
      return {
        component_id: comp.id,
        component_type: comp.type,
        component_title: title,
        value: "已作答"
      };
    });

    return {
      id: `resp_${survey.id}_${String(idx + 1).padStart(3, "0")}`,
      anonymous_id: ANONYMOUS_NAMES[idx % ANONYMOUS_NAMES.length] ?? "匿名用户",
      status: (submitted ? 1 : 0) as 0 | 1,
      submitted_at: submitted ? isoMinutesAgo(createdMinutesAgo) : null,
      created_at: isoMinutesAgo(createdMinutesAgo + 5),
      answers
    };
  });
}

export function buildSurveyCsv(surveyId: string | undefined): { filename: string; csv: string } {
  const survey = resolveSurvey(surveyId);
  const responses = buildAdminResponses(survey.id);
  const questionTitles = responses[0]?.answers.map(a => a.component_title) ?? [];
  const escapeCell = (value: string | undefined): string => {
    const text = value ?? "";
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const header = ["提交时间", "匿名标识", "状态", ...questionTitles];
  const rows = responses.map(item => {
    const answerMap = new Map(item.answers.map(a => [a.component_title, a.values?.join("；") ?? a.value ?? ""]));
    return [
      item.submitted_at ? new Date(item.submitted_at).toLocaleString("zh-CN", { hour12: false }) : "",
      item.anonymous_id ?? "",
      item.status === 1 ? "已提交" : "未完成",
      ...questionTitles.map(title => answerMap.get(title) ?? "")
    ];
  });
  const csv = [header, ...rows].map(row => row.map(escapeCell).join(",")).join("\n");
  return { filename: `survey_${survey.id}_responses.csv`, csv };
}

// ══════════════════════════════════════════════════════════════
//  审核记录
// ══════════════════════════════════════════════════════════════

export interface MockReview {
  review_id: string;
  survey_id: string | null;
  template_id: string | null;
  survey_title: string;
  survey_description: string | null;
  category: string | null;
  submitter_id: string;
  submitter_name: string;
  review_type: "survey" | "template";
  status: "none" | "pending" | "approved" | "rejected";
  submit_message: string | null;
  review_comment: string | null;
  reviewer_id: string | null;
  reviewer_name: string | null;
  submitted_at: string;
  reviewed_at: string | null;
  components: MockComponent[];
}

function createReview(
  input: Omit<MockReview, "components" | "reviewer_id" | "reviewer_name" | "reviewed_at">
): MockReview {
  const approvedOrRejected = input.status === "approved" || input.status === "rejected";
  return {
    ...input,
    reviewer_id: approvedOrRejected ? demoAdminUser.id : null,
    reviewer_name: approvedOrRejected ? demoAdminUser.username : null,
    reviewed_at: approvedOrRejected ? isoDaysAgo(1, 2) : null,
    components: buildDemoComponents(input.review_id, input.survey_title)
  };
}

export const reviews: MockReview[] = [
  createReview({
    review_id: "review_2001",
    survey_id: "demo_10003",
    template_id: null,
    survey_title: "新功能需求调研（草稿）",
    survey_description: "收集用户对新功能的需求和优先级",
    category: "market",
    submitter_id: "2",
    submitter_name: "测试用户",
    review_type: "survey",
    status: "pending",
    submit_message: "已完成问卷内容设计，申请上架审核。",
    review_comment: null,
    submitted_at: isoMinutesAgo(95)
  }),
  createReview({
    review_id: "review_2002",
    survey_id: "demo_10001",
    template_id: null,
    survey_title: "2026 年度员工满意度调查",
    survey_description: "感谢您抽出时间参与本次调查，您的反馈对我们至关重要",
    category: "hr",
    submitter_id: "2",
    submitter_name: "测试用户",
    review_type: "survey",
    status: "pending",
    submit_message: "更新了题目文案，重新提交审核。",
    review_comment: null,
    submitted_at: isoMinutesAgo(260)
  }),
  createReview({
    review_id: "review_2003",
    survey_id: null,
    template_id: "template_3001",
    survey_title: "员工满意度调查模板",
    survey_description: "适用于企业内部满意度调研的通用模板",
    category: "hr",
    submitter_id: "2",
    submitter_name: "测试用户",
    review_type: "template",
    status: "pending",
    submit_message: "希望共享为公共模板。",
    review_comment: null,
    submitted_at: isoMinutesAgo(420)
  }),
  createReview({
    review_id: "review_2004",
    survey_id: "demo_10002",
    template_id: null,
    survey_title: "产品用户体验反馈问卷",
    survey_description: "帮助我们改进产品体验，您的意见对我们非常重要",
    category: "customer",
    submitter_id: "2",
    submitter_name: "测试用户",
    review_type: "survey",
    status: "approved",
    submit_message: "新产品体验问卷，请审核。",
    review_comment: "内容完整，符合上架要求。",
    submitted_at: isoDaysAgo(4)
  }),
  createReview({
    review_id: "review_2005",
    survey_id: "demo_10004",
    template_id: null,
    survey_title: "2025 年度客户满意度回访",
    survey_description: "年度客户回访问卷，用于评估服务满意度",
    category: "customer",
    submitter_id: "2",
    submitter_name: "测试用户",
    review_type: "survey",
    status: "approved",
    submit_message: "年度回访问卷。",
    review_comment: "审核通过。",
    submitted_at: isoDaysAgo(6)
  }),
  createReview({
    review_id: "review_2006",
    survey_id: null,
    template_id: "template_3002",
    survey_title: "活动反馈收集模板",
    survey_description: "适用于线下活动结束后的反馈收集",
    category: "event",
    submitter_id: "2",
    submitter_name: "测试用户",
    review_type: "template",
    status: "rejected",
    submit_message: "活动模板共享申请。",
    review_comment: "模板中包含外部链接，请修改后重新提交。",
    submitted_at: isoDaysAgo(8)
  }),
  createReview({
    review_id: "review_1999",
    survey_id: "demo_10001",
    template_id: null,
    survey_title: "旧版满意度调研",
    survey_description: "已下线的历史问卷",
    category: "hr",
    submitter_id: "2",
    submitter_name: "测试用户",
    review_type: "survey",
    status: "approved",
    submit_message: "历史问卷归档审核。",
    review_comment: "通过。",
    submitted_at: isoDaysAgo(16)
  }),
  createReview({
    review_id: "review_1998",
    survey_id: null,
    template_id: "template_3003",
    survey_title: "课程评价模板",
    survey_description: "用于高校课程教学质量评价",
    category: "education",
    submitter_id: "2",
    submitter_name: "测试用户",
    review_type: "template",
    status: "approved",
    submit_message: "教育类模板共享。",
    review_comment: "模板结构清晰，通过审核。",
    submitted_at: isoDaysAgo(21)
  })
];

export function toReviewDetail(review: MockReview) {
  return {
    review_id: review.review_id,
    survey_id: review.survey_id,
    template_id: review.template_id,
    survey_title: review.survey_title,
    survey_description: review.survey_description,
    category: review.category,
    submitter_id: review.submitter_id,
    submitter_name: review.submitter_name,
    review_type: review.review_type,
    status: review.status,
    submit_message: review.submit_message,
    review_comment: review.review_comment,
    reviewer_id: review.reviewer_id,
    reviewer_name: review.reviewer_name,
    submitted_at: review.submitted_at,
    reviewed_at: review.reviewed_at,
    components: review.components.map(c => ({
      id: c.id,
      type: c.type,
      config: c.config,
      order_index: c.order_index,
      required: c.required
    }))
  };
}

export function toReviewListItem(review: MockReview) {
  return {
    review_id: review.review_id,
    survey_id: review.survey_id,
    template_id: review.template_id,
    survey_title: review.survey_title,
    category: review.category,
    submitter_name: review.submitter_name,
    review_type: review.review_type,
    status: review.status,
    submit_message: review.submit_message,
    submitted_at: review.submitted_at
  };
}

// ══════════════════════════════════════════════════════════════
//  用户管理
// ══════════════════════════════════════════════════════════════

export interface MockAdminUser {
  id: string;
  email: string;
  username: string;
  role: string;
  status: number;
  created_at: string;
  last_login_at: string | null;
  isBanned: boolean;
  banRemaining: number | null;
  isDeleted: boolean;
}

export const adminUsers: MockAdminUser[] = [
  {
    id: "1",
    email: "admin@example.com",
    username: "系统管理员",
    role: "super_admin",
    status: 1,
    created_at: isoDaysAgo(60),
    last_login_at: isoMinutesAgo(3),
    isBanned: false,
    banRemaining: null,
    isDeleted: false
  },
  {
    id: "2",
    email: "user@example.com",
    username: "测试用户",
    role: "user",
    status: 1,
    created_at: isoDaysAgo(30),
    last_login_at: isoMinutesAgo(48),
    isBanned: false,
    banRemaining: null,
    isDeleted: false
  },
  {
    id: "3",
    email: "zhangwei@example.com",
    username: "张伟",
    role: "user",
    status: 1,
    created_at: isoDaysAgo(26),
    last_login_at: isoMinutesAgo(180),
    isBanned: false,
    banRemaining: null,
    isDeleted: false
  },
  {
    id: "4",
    email: "lina@example.com",
    username: "李娜",
    role: "user",
    status: 1,
    created_at: isoDaysAgo(22),
    last_login_at: isoMinutesAgo(320),
    isBanned: false,
    banRemaining: null,
    isDeleted: false
  },
  {
    id: "5",
    email: "wangfang@example.com",
    username: "王芳",
    role: "user",
    status: 1,
    created_at: isoDaysAgo(18),
    last_login_at: isoDaysAgo(2, 3),
    isBanned: true,
    banRemaining: 72_000,
    isDeleted: false
  },
  {
    id: "6",
    email: "liuyang@example.com",
    username: "刘洋",
    role: "user",
    status: 1,
    created_at: isoDaysAgo(14),
    last_login_at: isoDaysAgo(1, 5),
    isBanned: false,
    banRemaining: null,
    isDeleted: false
  },
  {
    id: "7",
    email: "chenjing@example.com",
    username: "陈静",
    role: "user",
    status: 0,
    created_at: isoDaysAgo(9),
    last_login_at: null,
    isBanned: false,
    banRemaining: null,
    isDeleted: false
  },
  {
    id: "8",
    email: "zhaolei@example.com",
    username: "赵磊",
    role: "user",
    status: 1,
    created_at: isoDaysAgo(5),
    last_login_at: isoDaysAgo(4, 1),
    isBanned: false,
    banRemaining: null,
    isDeleted: false
  }
];

// ══════════════════════════════════════════════════════════════
//  系统日志与审计日志
// ══════════════════════════════════════════════════════════════

export interface MockLogEntry {
  id: string;
  requestId?: string;
  level: "trace" | "debug" | "info" | "warn" | "error" | "fatal";
  message: string;
  source: string;
  user?: string;
  ip?: string;
  result: "success" | "failure";
  time: string;
}

const LOG_TEMPLATES = [
  { level: "info", source: "auth-service", message: "用户登录成功", result: "success" },
  { level: "info", source: "survey-service", message: "创建问卷 demo_10003", result: "success" },
  { level: "info", source: "survey-service", message: "发布问卷 demo_10002", result: "success" },
  { level: "warn", source: "ai-service", message: "AI 生成请求耗时超过 8s", result: "success" },
  { level: "info", source: "response-service", message: "提交答卷 resp_demo_10001_012", result: "success" },
  { level: "error", source: "response-service", message: "答卷写入超时，已自动重试", result: "failure" },
  { level: "info", source: "gateway", message: "GET /api/admin/stats/overview 200", result: "success" },
  { level: "debug", source: "survey-service", message: "同步问卷结构缓存", result: "success" },
  { level: "warn", source: "gateway", message: "接口 /api/surveys 触发限流（60 次/分钟）", result: "failure" },
  { level: "info", source: "admin-service", message: "更新系统 SMTP 配置", result: "success" },
  { level: "info", source: "admin-service", message: "封禁用户 王芳", result: "success" },
  { level: "error", source: "ai-service", message: "DeepSeek 接口返回 429，已进入退避重试", result: "failure" },
  { level: "info", source: "auth-service", message: "刷新访问令牌", result: "success" },
  { level: "info", source: "review-service", message: "审核通过 review_2004", result: "success" },
  { level: "warn", source: "storage-service", message: "图片上传文件大小接近上限", result: "success" },
  { level: "info", source: "gateway", message: "GET /api/surveys 200", result: "success" }
] as const satisfies ReadonlyArray<Pick<MockLogEntry, "level" | "source" | "message" | "result">>;

function pickLogTemplate(index: number): (typeof LOG_TEMPLATES)[number] {
  const picked = LOG_TEMPLATES[index % LOG_TEMPLATES.length];
  if (!picked) throw new Error("日志模板为空");
  return picked;
}

const LOG_USERS = ["admin@example.com", "user@example.com", "zhangwei@example.com", "lina@example.com", "-"];
const LOG_IPS = ["127.0.0.1", "10.0.4.18", "10.0.4.27", "192.168.1.42", "172.16.0.9"];

export const systemLogs: MockLogEntry[] = Array.from({ length: 48 }, (_, idx) => {
  const template = pickLogTemplate(idx);
  return {
    id: `log_${String(1000 + idx)}`,
    requestId: `req_${String(80000 + idx * 17)}`,
    level: template.level,
    message: template.message,
    source: template.source,
    user: LOG_USERS[idx % LOG_USERS.length] ?? "-",
    ip: LOG_IPS[idx % LOG_IPS.length] ?? "127.0.0.1",
    result: template.result,
    time: isoMinutesAgo(idx * 23 + (idx % 5) * 7)
  };
});

export interface MockAuditLogEntry {
  id: string;
  userId: string | null;
  username: string | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  details: Record<string, unknown> | null;
  ipAddress: string | null;
  userAgent: string | null;
  time: string;
}

const AUDIT_TEMPLATES = [
  { action: "login", resourceType: "auth", resourceId: "1", details: { method: "password" } },
  {
    action: "create_survey",
    resourceType: "survey",
    resourceId: "demo_10003",
    details: { title: "新功能需求调研（草稿）" }
  },
  {
    action: "publish_survey",
    resourceType: "survey",
    resourceId: "demo_10002",
    details: { title: "产品用户体验反馈问卷" }
  },
  { action: "submit_review", resourceType: "review", resourceId: "review_2001", details: { review_type: "survey" } },
  {
    action: "update_survey",
    resourceType: "survey",
    resourceId: "demo_10001",
    details: { fields: ["title", "components"] }
  },
  { action: "update_smtp_config", resourceType: "config", resourceId: "smtp", details: { enabled: true } },
  {
    action: "update_ai_config",
    resourceType: "config",
    resourceId: "ai",
    details: { model: "deepseek-chat", enabled: true }
  },
  { action: "create_user", resourceType: "user", resourceId: "8", details: { username: "赵磊" } },
  {
    action: "ban_user",
    resourceType: "user",
    resourceId: "5",
    details: { duration_minutes: 1440, reason: "异常提交" }
  },
  { action: "unban_user", resourceType: "user", resourceId: "5", details: {} },
  { action: "delete_survey", resourceType: "survey", resourceId: "demo_10005", details: { soft_delete: true } },
  { action: "generate_survey_link", resourceType: "survey", resourceId: "demo_10002", details: { deadline: "+7d" } }
] as const;

function pickAuditTemplate(index: number): (typeof AUDIT_TEMPLATES)[number] {
  const picked = AUDIT_TEMPLATES[index % AUDIT_TEMPLATES.length];
  if (!picked) throw new Error("审计日志模板为空");
  return picked;
}

export const auditLogs: MockAuditLogEntry[] = Array.from({ length: 36 }, (_, idx) => {
  const template = pickAuditTemplate(idx);
  const isAdmin = idx % 4 !== 3;
  return {
    id: `audit_${String(3000 + idx)}`,
    userId: isAdmin ? "1" : "2",
    username: isAdmin ? "系统管理员" : "测试用户",
    action: template.action,
    resourceType: template.resourceType,
    resourceId: template.resourceId,
    details: template.details,
    ipAddress: LOG_IPS[idx % LOG_IPS.length] ?? "127.0.0.1",
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0",
    time: isoMinutesAgo(idx * 31 + (idx % 4) * 9)
  };
});

// ══════════════════════════════════════════════════════════════
//  消息中心
// ══════════════════════════════════════════════════════════════

export interface MockMessage {
  id: string;
  type: "operation_notify" | "template_like" | "survey_lifecycle" | "user_admin_comm" | "admin_broadcast";
  title: string;
  content: string;
  sender: { id: string | null; name: string };
  is_read: boolean;
  related_resource: "survey" | "template" | "review" | null;
  related_resource_id: string | null;
  created_at: string;
  read_at: string | null;
}

export const inboxMessages: MockMessage[] = [
  {
    id: "msg_4001",
    type: "user_admin_comm",
    title: "用户咨询：问卷审核进度",
    content: "管理员您好，我提交的「新功能需求调研（草稿）」大概什么时候可以完成审核？",
    sender: { id: "2", name: "测试用户" },
    is_read: false,
    related_resource: "review",
    related_resource_id: "review_2001",
    created_at: isoMinutesAgo(42),
    read_at: null
  },
  {
    id: "msg_4002",
    type: "survey_lifecycle",
    title: "问卷已发布",
    content: "您的问卷「产品用户体验反馈问卷」已通过审核并发布，可分享链接开始收集答卷。",
    sender: { id: null, name: "系统通知" },
    is_read: false,
    related_resource: "survey",
    related_resource_id: "demo_10002",
    created_at: isoMinutesAgo(150),
    read_at: null
  },
  {
    id: "msg_4003",
    type: "operation_notify",
    title: "AI 接口额度提醒",
    content: "本月 DeepSeek API Token 用量已超过月度额度的 60%，请留意用量变化。",
    sender: { id: null, name: "系统通知" },
    is_read: false,
    related_resource: null,
    related_resource_id: null,
    created_at: isoMinutesAgo(300),
    read_at: null
  },
  {
    id: "msg_4004",
    type: "template_like",
    title: "模板获得点赞",
    content: "您分享的模板「员工满意度调查模板」收到了 5 个新的点赞。",
    sender: { id: "2", name: "测试用户" },
    is_read: true,
    related_resource: "template",
    related_resource_id: "template_3001",
    created_at: isoDaysAgo(2),
    read_at: isoDaysAgo(1, 20)
  },
  {
    id: "msg_4005",
    type: "admin_broadcast",
    title: "平台维护通知",
    content: "平台将于本周六 02:00-04:00 进行例行维护，期间可能短暂无法访问。",
    sender: { id: null, name: "管理员广播" },
    is_read: true,
    related_resource: null,
    related_resource_id: null,
    created_at: isoDaysAgo(3),
    read_at: isoDaysAgo(2, 8)
  },
  {
    id: "msg_4006",
    type: "user_admin_comm",
    title: "用户反馈：模板被驳回原因",
    content: "我的「活动反馈收集模板」被驳回了，请问具体需要修改哪里？",
    sender: { id: "2", name: "测试用户" },
    is_read: true,
    related_resource: "review",
    related_resource_id: "review_2006",
    created_at: isoDaysAgo(4),
    read_at: isoDaysAgo(3, 12)
  },
  {
    id: "msg_4007",
    type: "survey_lifecycle",
    title: "问卷已关闭",
    content: "问卷「2025 年度客户满意度回访」已到达截止时间并自动关闭。",
    sender: { id: null, name: "系统通知" },
    is_read: true,
    related_resource: "survey",
    related_resource_id: "demo_10004",
    created_at: isoDaysAgo(15),
    read_at: isoDaysAgo(14, 9)
  },
  {
    id: "msg_4008",
    type: "operation_notify",
    title: "新用户注册",
    content: "新用户 赵磊（zhaolei@example.com）已注册成功。",
    sender: { id: null, name: "系统通知" },
    is_read: true,
    related_resource: null,
    related_resource_id: null,
    created_at: isoDaysAgo(5),
    read_at: isoDaysAgo(5, 10)
  }
];

export interface MockBroadcast {
  id: string;
  title: string;
  content: string;
  target_role: "all" | "user" | "super_admin";
  estimated_recipients: number;
  created_at: string;
}

export const broadcasts: MockBroadcast[] = [
  {
    id: "broadcast_5001",
    title: "平台维护通知",
    content: "平台将于本周六 02:00-04:00 进行例行维护，期间可能短暂无法访问。",
    target_role: "all",
    estimated_recipients: 128,
    created_at: isoDaysAgo(3)
  },
  {
    id: "broadcast_5002",
    title: "新功能上线：AI 问卷分析",
    content: "AI 问卷分析功能已上线，支持自动聚合答卷数据并生成分析结论，欢迎体验。",
    target_role: "all",
    estimated_recipients: 128,
    created_at: isoDaysAgo(7)
  },
  {
    id: "broadcast_5003",
    title: "管理员安全提醒",
    content: "请定期更换管理后台登录密码，并避免在公共设备上保持登录状态。",
    target_role: "super_admin",
    estimated_recipients: 3,
    created_at: isoDaysAgo(12)
  },
  {
    id: "broadcast_5004",
    title: "问卷审核规范更新",
    content: "自本月起，问卷上架需补充题目说明与隐私声明，请各位管理员留意审核要点。",
    target_role: "user",
    estimated_recipients: 125,
    created_at: isoDaysAgo(18)
  }
];

// ══════════════════════════════════════════════════════════════
//  物料管理
// ══════════════════════════════════════════════════════════════

export interface MockMediaAsset {
  id: string;
  resource_type: string;
  file_url: string;
  file_key: string;
  file_name: string;
  mime_type: string;
  file_size: number;
  file_type: "survey_option_image" | "survey_signature" | "survey_cover" | "user_avatar";
  review_status: "none" | "pending" | "approved" | "rejected";
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_comment: string | null;
  user_id: string;
  survey_id: string | null;
  created_at: string;
  updated_at: string;
}

function placeholderImage(label: string, from: string, to: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${from}"/><stop offset="100%" stop-color="${to}"/></linearGradient></defs><rect width="240" height="160" rx="12" fill="url(#g)"/><text x="120" y="90" font-family="sans-serif" font-size="22" fill="#ffffff" text-anchor="middle">${label}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export const mediaAssets: MockMediaAsset[] = [
  {
    id: "asset_6001",
    resource_type: "survey_cover",
    file_url: placeholderImage("满意度调查", "#6366f1", "#8b5cf6"),
    file_key: "media/cover/satisfaction-2026.png",
    file_name: "satisfaction-2026.png",
    mime_type: "image/png",
    file_size: 184_320,
    file_type: "survey_cover",
    review_status: "approved",
    reviewed_by: "系统管理员",
    reviewed_at: isoDaysAgo(18),
    review_comment: "封面清晰，通过。",
    user_id: "2",
    survey_id: "demo_10001",
    created_at: isoDaysAgo(19),
    updated_at: isoDaysAgo(18)
  },
  {
    id: "asset_6002",
    resource_type: "survey_option_image",
    file_url: placeholderImage("选项图 A", "#0ea5e9", "#22d3ee"),
    file_key: "media/option/a-option.png",
    file_name: "option-a.png",
    mime_type: "image/png",
    file_size: 96_512,
    file_type: "survey_option_image",
    review_status: "pending",
    reviewed_by: null,
    reviewed_at: null,
    review_comment: null,
    user_id: "2",
    survey_id: "demo_10002",
    created_at: isoDaysAgo(2),
    updated_at: isoDaysAgo(2)
  },
  {
    id: "asset_6003",
    resource_type: "user_avatar",
    file_url: placeholderImage("头像", "#f97316", "#f43f5e"),
    file_key: "media/avatar/user-2.png",
    file_name: "user-2-avatar.png",
    mime_type: "image/png",
    file_size: 42_180,
    file_type: "user_avatar",
    review_status: "approved",
    reviewed_by: "系统管理员",
    reviewed_at: isoDaysAgo(10),
    review_comment: null,
    user_id: "2",
    survey_id: null,
    created_at: isoDaysAgo(11),
    updated_at: isoDaysAgo(10)
  },
  {
    id: "asset_6004",
    resource_type: "survey_signature",
    file_url: placeholderImage("电子签名", "#10b981", "#14b8a6"),
    file_key: "media/signature/sign-01.png",
    file_name: "signature-01.png",
    mime_type: "image/png",
    file_size: 28_640,
    file_type: "survey_signature",
    review_status: "none",
    reviewed_by: null,
    reviewed_at: null,
    review_comment: null,
    user_id: "3",
    survey_id: "demo_10001",
    created_at: isoDaysAgo(5),
    updated_at: isoDaysAgo(5)
  },
  {
    id: "asset_6005",
    resource_type: "survey_option_image",
    file_url: placeholderImage("选项图 B", "#eab308", "#f97316"),
    file_key: "media/option/b-option.png",
    file_name: "option-b.png",
    mime_type: "image/jpeg",
    file_size: 132_400,
    file_type: "survey_option_image",
    review_status: "rejected",
    reviewed_by: "系统管理员",
    reviewed_at: isoDaysAgo(4),
    review_comment: "图片包含水印，请替换后重新上传。",
    user_id: "4",
    survey_id: "demo_10002",
    created_at: isoDaysAgo(6),
    updated_at: isoDaysAgo(4)
  },
  {
    id: "asset_6006",
    resource_type: "survey_cover",
    file_url: placeholderImage("用户反馈", "#8b5cf6", "#ec4899"),
    file_key: "media/cover/feedback-cover.png",
    file_name: "feedback-cover.png",
    mime_type: "image/png",
    file_size: 210_944,
    file_type: "survey_cover",
    review_status: "approved",
    reviewed_by: "系统管理员",
    reviewed_at: isoDaysAgo(9),
    review_comment: null,
    user_id: "2",
    survey_id: "demo_10002",
    created_at: isoDaysAgo(10),
    updated_at: isoDaysAgo(9)
  },
  {
    id: "asset_6007",
    resource_type: "survey_option_image",
    file_url: placeholderImage("选项图 C", "#ef4444", "#f97316"),
    file_key: "media/option/c-option.png",
    file_name: "option-c.png",
    mime_type: "image/png",
    file_size: 88_064,
    file_type: "survey_option_image",
    review_status: "pending",
    reviewed_by: null,
    reviewed_at: null,
    review_comment: null,
    user_id: "6",
    survey_id: "demo_10004",
    created_at: isoDaysAgo(1),
    updated_at: isoDaysAgo(1)
  },
  {
    id: "asset_6008",
    resource_type: "user_avatar",
    file_url: placeholderImage("头像 B", "#3b82f6", "#6366f1"),
    file_key: "media/avatar/user-3.png",
    file_name: "user-3-avatar.png",
    mime_type: "image/png",
    file_size: 38_912,
    file_type: "user_avatar",
    review_status: "approved",
    reviewed_by: "系统管理员",
    reviewed_at: isoDaysAgo(20),
    review_comment: null,
    user_id: "3",
    survey_id: null,
    created_at: isoDaysAgo(21),
    updated_at: isoDaysAgo(20)
  }
];

/** 物料引用关系（删除被阻止演示） */
export function getMediaReferences(assetId: string | undefined): Array<Record<string, string>> {
  if (assetId === "asset_6001") {
    const survey = surveys.find(s => s.id === "demo_10001");
    return [
      {
        type: "survey_component",
        survey_id: "demo_10001",
        survey_title: survey?.title ?? "2026 年度员工满意度调查",
        component_id: "demo_10001_comp_03"
      }
    ];
  }
  if (assetId === "asset_6003") {
    return [{ type: "user_avatar", user_id: "2" }];
  }
  if (assetId === "asset_6006") {
    const survey = surveys.find(s => s.id === "demo_10002");
    return [
      {
        type: "survey_component",
        survey_id: "demo_10002",
        survey_title: survey?.title ?? "产品用户体验反馈问卷",
        component_id: "demo_10002_comp_06"
      }
    ];
  }
  return [];
}

// ══════════════════════════════════════════════════════════════
//  系统配置、AI 用量、健康检查
// ══════════════════════════════════════════════════════════════

export const adminConfig: Record<string, Record<string, string>> = {
  smtp: {
    smtp_enabled: "true",
    smtp_host: "smtp.example.com",
    smtp_port: "465",
    smtp_username: "noreply@example.com",
    smtp_password: "••••••••",
    smtp_from_email: "noreply@example.com"
  },
  auth: {
    jwt_access_expires_in: "7200",
    jwt_refresh_expires_in: "604800",
    registration_enabled: "false",
    max_login_attempts: "5"
  },
  ai: {
    ai_model: "deepseek-chat",
    ai_enabled: "true",
    ai_timeout_seconds: "60"
  }
};

export const aiConfigState = {
  configured: true,
  apiKeyMasked: "sk-****8f3a",
  model: "deepseek-chat",
  enabled: true
};

function buildAiUsage() {
  const rand = seededRandom(20260401);
  const daily_usage = Array.from({ length: 14 }, (_, idx) => {
    const date = dateOnly(13 - idx);
    const prompt_tokens = Math.round(160_000 + rand() * 90_000);
    const completion_tokens = Math.round(48_000 + rand() * 36_000);
    const total_tokens = prompt_tokens + completion_tokens;
    return {
      date,
      prompt_tokens,
      completion_tokens,
      total_tokens,
      request_count: Math.round(180 + rand() * 140)
    };
  });
  const total_prompt_tokens = daily_usage.reduce((sum, d) => sum + d.prompt_tokens, 0);
  const total_completion_tokens = daily_usage.reduce((sum, d) => sum + d.completion_tokens, 0);
  const total_requests = daily_usage.reduce((sum, d) => sum + d.request_count, 0);
  const input_cost = Math.round((total_prompt_tokens / 1_000_000) * 2 * 100) / 100;
  const output_cost = Math.round((total_completion_tokens / 1_000_000) * 8 * 100) / 100;

  return {
    balance: {
      is_available: true,
      balance_infos: [
        {
          currency: "CNY",
          total_balance: "48.36",
          granted_balance: "10.00",
          topped_up_balance: "38.36"
        }
      ]
    },
    usage_summary: {
      total_prompt_tokens,
      total_completion_tokens,
      total_tokens: total_prompt_tokens + total_completion_tokens,
      total_requests
    },
    daily_usage,
    estimated_cost: {
      input_cost,
      output_cost,
      total_cost: Math.round((input_cost + output_cost) * 100) / 100,
      currency: "CNY"
    },
    queried_at: new Date().toISOString()
  };
}

export const aiUsage = buildAiUsage();

export function getHealthStatus() {
  return {
    status: "ok" as const,
    uptime: 6 * 86_400 + 7 * 3_600 + 42 * 60,
    checks: {
      postgres: { ok: true, latency_ms: 12 },
      redis: { ok: true, latency_ms: 3 },
      rabbitmq: { ok: true, latency_ms: 8 },
      minio: { ok: true, latency_ms: 15 },
      mongodb: { ok: true, latency_ms: 18 },
      clickhouse: { ok: true, latency_ms: 22 }
    }
  };
}

export interface MockUserProfile {
  userId: string;
  email: string;
  username: string;
  avatarUrl: string | null;
  nickname: string | null;
  occupation: string | null;
  bio: string | null;
  interests: string[];
  boundEmail: string | null;
  emailVerified: boolean;
}

export function getUserProfile(): MockUserProfile {
  return {
    userId: demoAdminUser.id,
    email: demoAdminUser.email,
    username: demoAdminUser.username,
    avatarUrl: null,
    nickname: "系统管理员",
    occupation: "平台管理员",
    bio: "负责平台运营与内容审核",
    interests: ["问卷设计", "数据分析"],
    boundEmail: demoAdminUser.email,
    emailVerified: true
  };
}

// ══════════════════════════════════════════════════════════════
//  埋点监控（概览 / 错误 / 趋势 / 性能 / 漏斗）
// ══════════════════════════════════════════════════════════════

export function getAnalyticsOverview() {
  return {
    pv_today: 4820,
    uv_today: 1360,
    online_users: 86,
    surveys_created_today: 3,
    responses_today: 42,
    errors_today: 7,
    ai_usage_today: 128
  };
}

export function getAnalyticsRealtime() {
  const rand = seededRandom(Math.floor(Date.now() / 30_000));
  return {
    online_users: 78 + Math.floor(rand() * 16),
    recent_pv: 290 + Math.floor(rand() * 80),
    recent_errors: Math.floor(rand() * 3),
    recent_api_avg_ms: 128 + Math.floor(rand() * 40)
  };
}

export function getAnalyticsErrors() {
  return {
    total_count: 63,
    errors: [
      {
        error_group_key: "type_error_cannot_read_property",
        error_type: "TypeError",
        error_message: "Cannot read properties of undefined (reading 'status')",
        count: 18,
        affected_users: 11,
        affected_sessions: 14,
        first_seen: isoDaysAgo(2),
        last_seen: isoMinutesAgo(24)
      },
      {
        error_group_key: "chunk_load_error",
        error_type: "ChunkLoadError",
        error_message: "Loading chunk vendors failed",
        count: 12,
        affected_users: 9,
        affected_sessions: 10,
        first_seen: isoDaysAgo(3),
        last_seen: isoMinutesAgo(55)
      },
      {
        error_group_key: "api_500_surveys",
        error_type: "HttpError",
        error_message: "GET /api/surveys 500 Internal Server Error",
        count: 9,
        affected_users: 6,
        affected_sessions: 7,
        first_seen: isoDaysAgo(1),
        last_seen: isoMinutesAgo(120)
      },
      {
        error_group_key: "network_timeout_ai",
        error_type: "TimeoutError",
        error_message: "POST /api/ai/generate request timeout",
        count: 8,
        affected_users: 5,
        affected_sessions: 6,
        first_seen: isoDaysAgo(2),
        last_seen: isoMinutesAgo(210)
      },
      {
        error_group_key: "unhandled_rejection_sse",
        error_type: "UnhandledRejection",
        error_message: "SSE stream closed unexpectedly",
        count: 7,
        affected_users: 4,
        affected_sessions: 5,
        first_seen: isoDaysAgo(4),
        last_seen: isoMinutesAgo(320)
      },
      {
        error_group_key: "resize_observer_loop",
        error_type: "Error",
        error_message: "ResizeObserver loop completed with undelivered notifications",
        count: 9,
        affected_users: 7,
        affected_sessions: 8,
        first_seen: isoDaysAgo(5),
        last_seen: isoMinutesAgo(420)
      }
    ]
  };
}

const TREND_BASELINE: Record<string, number> = {
  pv: 210,
  uv: 64,
  errors: 2,
  api_requests: 920,
  surveys_created: 2,
  responses: 18,
  ai_usage: 12
};

const RANGE_POINTS: Record<string, number> = {
  "1h": 12,
  "6h": 12,
  "24h": 24,
  "7d": 7,
  "30d": 30,
  "90d": 30
};

function trendLabel(range: string, index: number, total: number): string {
  const back = total - 1 - index;
  if (range === "1h") {
    const d = new Date(Date.now() - back * 5 * 60_000);
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  }
  if (range === "6h") {
    const d = new Date(Date.now() - back * 30 * 60_000);
    return `${String(d.getHours()).padStart(2, "0")}:00`;
  }
  if (range === "24h") {
    const d = new Date(Date.now() - back * 3_600_000);
    return `${String(d.getHours()).padStart(2, "0")}:00`;
  }
  if (range === "7d") return dateOnly(back);
  if (range === "30d") return dateOnly(back * 1);
  return dateOnly(back * 3);
}

export function getAnalyticsTrend(metric: string, range: string, granularity: string) {
  const totalPoints = RANGE_POINTS[range] ?? 24;
  const base = TREND_BASELINE[metric] ?? 100;
  const rand = seededRandom(hashString(`${metric}-${range}`) + 5);
  const scale = range === "1h" ? 0.08 : range === "6h" ? 0.3 : range === "24h" ? 1 : range === "7d" ? 1 : 1;
  const points = Array.from({ length: totalPoints }, (_, idx) => {
    const wave = 0.65 + Math.sin((idx / totalPoints) * Math.PI * 2) * 0.18 + rand() * 0.35;
    return {
      time: trendLabel(range, idx, totalPoints),
      value: Math.max(1, Math.round(base * scale * wave))
    };
  });
  return { metric, granularity, points };
}

const PERF_BASELINE: Record<
  string,
  { p50: number; p75: number; p95: number; p99: number; avg: number; sample_count: number }
> = {
  fcp: { p50: 1120, p75: 1580, p95: 2350, p99: 3200, avg: 1290, sample_count: 1840 },
  lcp: { p50: 2480, p75: 3120, p95: 4350, p99: 5600, avg: 2680, sample_count: 1780 },
  cls: { p50: 0.04, p75: 0.08, p95: 0.16, p99: 0.24, avg: 0.06, sample_count: 1620 },
  inp: { p50: 86, p75: 140, p95: 260, p99: 380, avg: 112, sample_count: 1500 },
  api_duration: { p50: 95, p75: 180, p95: 420, p99: 760, avg: 168, sample_count: 3260 },
  editor_load: { p50: 640, p75: 980, p95: 1680, p99: 2300, avg: 780, sample_count: 430 },
  editor_save: { p50: 210, p75: 360, p95: 680, p99: 1020, avg: 290, sample_count: 390 }
};

const DEFAULT_PERFORMANCE = { p50: 2480, p75: 3120, p95: 4350, p99: 5600, avg: 2680, sample_count: 1780 };

export function getAnalyticsPerformance(metric: string, range: string) {
  const base = PERF_BASELINE[metric] ?? DEFAULT_PERFORMANCE;
  const trend = getAnalyticsTrend("api_requests", range, "hour").points.map((point, idx) => ({
    time: point.time,
    value: Math.max(1, Math.round(base.p50 * (0.82 + ((idx * 37) % 40) / 100)))
  }));
  return { metric, current: base, trend_points: trend };
}

export function getAnalyticsFunnel(funnelName: string) {
  const funnels: Record<string, Array<{ name: string; event_name: string; count: number }>> = {
    survey_creation: [
      { name: "访问工作台", event_name: "page_view_home", count: 1200 },
      { name: "打开编辑器", event_name: "editor_open", count: 860 },
      { name: "编辑问卷", event_name: "editor_save", count: 520 },
      { name: "提交审核", event_name: "review_submit", count: 210 },
      { name: "发布成功", event_name: "survey_publish", count: 168 }
    ],
    survey_response: [
      { name: "浏览问卷", event_name: "survey_view", count: 9800 },
      { name: "打开填答页", event_name: "survey_start", count: 4200 },
      { name: "开始填写", event_name: "survey_fill_start", count: 3100 },
      { name: "提交答卷", event_name: "survey_submit", count: 2480 }
    ],
    ai_usage: [
      { name: "打开 AI 功能", event_name: "ai_panel_open", count: 640 },
      { name: "发起生成请求", event_name: "ai_generate_start", count: 480 },
      { name: "生成成功", event_name: "ai_generate_done", count: 412 },
      { name: "采纳生成结果", event_name: "ai_result_adopt", count: 286 }
    ]
  };
  const fallbackSteps = funnels.survey_creation ?? [];
  const rawSteps = funnels[funnelName] ?? fallbackSteps;
  const totalUsers = rawSteps[0]?.count ?? 0;
  const steps = rawSteps.map((step, idx) => {
    const prev = idx === 0 ? step.count : (rawSteps[idx - 1]?.count ?? step.count);
    return {
      ...step,
      rate: round1((step.count / Math.max(totalUsers, 1)) * 100),
      prev_step_rate: round1((step.count / Math.max(prev, 1)) * 100)
    };
  });
  return { funnel_name: funnelName, total_users: totalUsers, steps };
}
