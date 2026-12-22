/**
 * Standalone 模式文件上传 Mock 处理器
 *
 * GitHub Pages 静态演示没有任何后端 / 对象存储可用，因此三个上传接口
 * 统一改为把用户选中的文件读成 Data URL 直接返回：
 *   - 图片、签名可直接在页面内预览（浏览器原生支持 data: URL）
 *   - Data URL 随问卷配置写入本地 IndexedDB，刷新页面后仍可显示
 *
 * 覆盖接口（与 src/api/upload.ts 中常量一一对应）：
 *   - POST /api/q-editor/upload             旧版通用图片上传 → { imageUrl }
 *   - POST /api/q-editor/survey-file/upload 问卷文件上传     → SurveyFileUploadResponse
 *   - POST /api/q-editor/signature/upload   签名图片上传     → SignatureUploadResponse
 */
import type { AxiosRequestConfig } from "axios";
import { uid, ok, fail, log } from "./data";

type ReqBody = Record<string, unknown>;

/** 取请求体中的 FormData（multipart/form-data 上传请求） */
function getFormData(config: AxiosRequestConfig): FormData | null {
  const data = config.data;
  if (typeof FormData !== "undefined" && data instanceof FormData) return data;
  return null;
}

/** 读取表单中的文件字段（File 与 Blob 都兼容） */
function extractFile(form: FormData, field: string): File | Blob | null {
  const value = form.get(field);
  if (typeof Blob !== "undefined" && value instanceof Blob) return value;
  return null;
}

/** Blob → Data URL */
function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => reject(reader.error ?? new Error("FileReader error"));
    reader.readAsDataURL(blob);
  });
}

/**
 * 处理上传类 Mock 请求
 *
 * @returns 命中上传接口时返回响应包体；否则返回 null 交回主路由表处理
 */
export async function handleUploadRequest(
  config: AxiosRequestConfig,
  url: string,
  method: string
): Promise<ReqBody | null> {
  if (method !== "post") return null;

  const isLegacyUpload = url === "/api/q-editor/upload";
  const isSurveyFileUpload = url === "/api/q-editor/survey-file/upload";
  const isSignatureUpload = url === "/api/q-editor/signature/upload";
  if (!isLegacyUpload && !isSurveyFileUpload && !isSignatureUpload) return null;

  log(`POST ${url}（standalone — 本地文件转 Data URL）`);

  const form = getFormData(config);
  if (!form) return fail(400, "缺少上传表单数据");

  // 旧接口字段名为 image，新接口为 file
  const file = isLegacyUpload ? (extractFile(form, "image") ?? extractFile(form, "file")) : extractFile(form, "file");
  if (!file) return fail(400, "未找到上传文件");

  let dataUrl: string;
  try {
    dataUrl = await blobToDataUrl(file);
  } catch {
    return fail(500, "文件读取失败（演示模式）");
  }
  if (!dataUrl) return fail(500, "文件为空或读取失败（演示模式）");

  if (isLegacyUpload) {
    return ok({ imageUrl: dataUrl }, "图片上传成功（演示模式）");
  }

  const fileId = uid();
  if (isSignatureUpload) {
    return ok({ file_id: fileId, file_url: dataUrl }, "签名上传成功（演示模式）");
  }

  const fileName = file instanceof File && file.name ? file.name : "upload.png";
  return ok(
    {
      file_id: fileId,
      file_url: dataUrl,
      file_name: fileName,
      mime_type: file.type || "application/octet-stream",
      file_size: file.size
    },
    "文件上传成功（演示模式）"
  );
}
