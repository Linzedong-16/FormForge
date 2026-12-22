/**
 * 管理后台 standalone 演示模式 —— AI 问卷分析 SSE 模拟流
 *
 * 与真实的 `createAgentAnalysisStream` 保持相同的回调协议
 * （status / tool_call / tool_result / token / done），按时间片逐步回调，
 * 让分析页在无后端环境下也能完整演示流式分析过程。
 */
import type { AgentAnalysisStreamOptions } from "monorepo-sse-client/agent";
import type { AgentAnalysisConclusion } from "monorepo-code-common";
import { buildSurveyStats, surveys } from "./data";

const TOKEN_INTERVAL_MS = 38;

function buildReply(surveyTitle: string, focus: string, total: number, completionRate: number): string {
  const focusHint = focus.trim() ? `重点关注「${focus.trim()}」，` : "";
  return [
    `## 问卷分析结论：${surveyTitle}`,
    "",
    `本次共汇总有效答卷 **${total}** 份，整体完成率 **${completionRate}%**。${focusHint}核心结论如下：`,
    "",
    "1. **整体满意度较高**：选择「非常满意」和「比较满意」的受访者合计占比约 78%，说明当前体验整体获得认可。",
    "2. **主要改进方向集中在激励与成长**：多选题中「薪资福利」「培训学习」「晋升机制」被提及频次最高，建议优先评估激励结构与成长路径。",
    "3. **评分分布偏正向**：整体体验评分集中在 4-5 分，低分样本占比不足 10%，但仍建议关注低分受访者在开放题中的具体反馈。",
    "4. **文本建议共性明显**：开放题高频诉求为「晋升通道透明」「培训与项目时间冲突」「跨部门协作」，可归纳为流程优化类事项跟进。",
    "",
    "**行动建议**：先针对激励与晋升机制开展一次专项沟通，再结合培训排期优化，预计可进一步提升满意度与参与度。",
    "",
    "> 以上结论由本地演示数据模拟生成，仅用于功能演示。"
  ].join("\n");
}

function splitIntoChunks(text: string): string[] {
  const chunks: string[] = [];
  const size = 14;
  for (let i = 0; i < text.length; i += size) {
    chunks.push(text.slice(i, i + size));
  }
  return chunks;
}

export function createStandaloneAgentAnalysisStream(options: AgentAnalysisStreamOptions): { abort(): void } {
  const { survey_id, focus = "", onStatus, onToolCall, onToolResult, onToken, onDone, onClose } = options;
  let aborted = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const schedule = (delayMs: number, task: () => void) => {
    timer = setTimeout(() => {
      if (!aborted) task();
    }, delayMs);
  };

  const survey = surveys.find(item => item.id === survey_id);
  const surveyTitle = survey?.title ?? "问卷";
  const stats = buildSurveyStats(survey_id);
  const reply = buildReply(surveyTitle, focus, stats.valid_responses, stats.completion_rate);
  const chunks = splitIntoChunks(reply);
  const questionCount = survey?.total_questions ?? 4;
  let elapsed = 150;

  schedule(elapsed, () => {
    onStatus?.("正在读取问卷结构...");
    onToolCall?.({
      step: 1,
      name: "get_survey_structure",
      args: { survey_id }
    });
  });

  elapsed += 550;
  schedule(elapsed, () => {
    onToolResult?.({
      step: 1,
      name: "get_survey_structure",
      summary: { title: surveyTitle, question_count: questionCount }
    });
    onStatus?.("正在聚合答卷统计数据...");
    onToolCall?.({
      step: 2,
      name: "get_survey_stats",
      args: { survey_id }
    });
  });

  elapsed += 650;
  schedule(elapsed, () => {
    onToolResult?.({
      step: 2,
      name: "get_survey_stats",
      summary: {
        total_responses: stats.total_responses,
        valid_responses: stats.valid_responses,
        completion_rate: `${stats.completion_rate}%`
      }
    });
    onStatus?.("正在抽样解读文本回答...");
    onToolCall?.({
      step: 3,
      name: "get_text_samples",
      args: { survey_id, limit: 10 }
    });
  });

  elapsed += 600;
  schedule(elapsed, () => {
    const firstQuestion = stats.questions[0];
    onToolResult?.({
      step: 3,
      name: "get_text_samples",
      summary: {
        sampled_questions: stats.questions.filter(q => q.sample_answers?.length).length,
        first_question: firstQuestion?.title ?? ""
      }
    });
    onStatus?.("正在生成分析结论...");
  });

  elapsed += 450;

  const emitToken = (index: number) => {
    if (aborted) return;
    if (index >= chunks.length) {
      elapsed += 180;
      schedule(elapsed, () => {
        onStatus?.("分析完成");
        const conclusion: AgentAnalysisConclusion = {
          session_id: `mock-session-${Date.now()}`,
          reply,
          tool_calls: [],
          steps: 3,
          degraded: false
        };
        onDone?.(conclusion);
        onClose?.();
      });
      return;
    }
    onToken?.(chunks[index] ?? "");
    elapsed += TOKEN_INTERVAL_MS;
    schedule(elapsed, () => emitToken(index + 1));
  };

  schedule(elapsed, () => emitToken(0));

  return {
    abort() {
      aborted = true;
      if (timer) clearTimeout(timer);
    }
  };
}
