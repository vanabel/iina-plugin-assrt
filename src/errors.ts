import { RATE_LIMIT_STATUS } from "./constants.ts";
import { AssrtError } from "./types.ts";

const STATUS_MESSAGES: Record<number, string> = {
  1: "用户不存在",
  101: "关键词太短（需大于 3 个字符）",
  20000: "请求缺少参数",
  20001: "Token 无效，请在插件设置中重新填写",
  20400: "API 终结点不存在",
  20900: "字幕不存在",
  30000: "服务器错误",
  30001: "数据库不可用",
  30002: "搜索引擎不可用",
  30300: "API 暂时不可用",
  [RATE_LIMIT_STATUS]: "配额超限（新账号约 5 次/分钟，请等一分钟再搜）",
};

const RETRYABLE_STATUS = new Set([
  30000, 30001, 30002, 30300, RATE_LIMIT_STATUS,
]);

export function messageForStatus(status: number, errmsg?: string): string {
  return STATUS_MESSAGES[status] || errmsg || `错误码 ${status}`;
}

export function errorForStatus(status: number, errmsg?: string): AssrtError {
  return new AssrtError(
    messageForStatus(status, errmsg),
    status,
    RETRYABLE_STATUS.has(status),
  );
}

export function isRateLimited(error: unknown): boolean {
  return error instanceof AssrtError && error.status === RATE_LIMIT_STATUS;
}
