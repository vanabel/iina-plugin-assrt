import { DEFAULT_API_HOSTS, IINA_PUBLIC_ASSRT_TOKEN } from "./constants.ts";

export function resolveToken(userToken: string): string {
  const trimmed = (userToken || "").trim();
  if (/^[A-Za-z0-9]{32}$/.test(trimmed)) return trimmed;
  return IINA_PUBLIC_ASSRT_TOKEN;
}

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function asBool(value: unknown, fallback: boolean): boolean {
  if (value === false || value === "false" || value === 0) return false;
  if (value === true || value === "true" || value === 1) return true;
  return fallback;
}

function asInt(value: unknown, fallback: number, min: number, max: number): number {
  const parsed = typeof value === "number" ? value : parseInt(String(value || ""), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

export function getToken(): string {
  return resolveToken(asString(iina.preferences.get("token")));
}

export function usingPersonalToken(): boolean {
  return /^[A-Za-z0-9]{32}$/.test(asString(iina.preferences.get("token")));
}

export function getApiBases(): string[] {
  const custom = asString(iina.preferences.get("api_base")).replace(/\/+$/, "");
  if (custom) return [custom.replace(/^https:\/\//i, "http://")];
  return DEFAULT_API_HOSTS.slice();
}

export function autoloadEnabled(): boolean {
  return asBool(iina.preferences.get("autoload"), true);
}

export function saveBesideVideoEnabled(): boolean {
  return asBool(iina.preferences.get("save_beside_video"), true);
}

export function autosyncEnabled(): boolean {
  return asBool(iina.preferences.get("autosync"), false);
}

export function alassPath(): string {
  return asString(iina.preferences.get("alass_path"));
}

export function noMuxerEnabled(): boolean {
  return asBool(iina.preferences.get("no_muxer"), true);
}

export function maxPages(): number {
  return asInt(iina.preferences.get("max_pages"), 1, 1, 5);
}
