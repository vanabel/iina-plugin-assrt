import type { RewrittenUrl } from "./types.ts";

const FILE_HOST = /^file\d*\.assrt\.net$/i;

export function forceHttp(url: string): string {
  return url.replace(/^https:\/\//i, "http://");
}

/**
 * assrt serves downloads from fileN.assrt.net. Outside China that hostname
 * often has no A record (CNAME glb.assrt.net). The same files are available
 * on api.assrt.net if the original Host header is preserved.
 */
export function rewriteFileUrl(url: string): RewrittenUrl {
  const match = /^https?:\/\/([^/]+)(\/.*)?$/i.exec(url);
  if (!match) {
    return { url: forceHttp(url), headers: {}, rewritten: false };
  }

  const host = match[1];
  let path = match[2] || "/";
  if (!/%[0-9A-Fa-f]{2}/.test(path)) {
    path = encodeURI(path);
  }

  if (FILE_HOST.test(host)) {
    return {
      url: "http://api.assrt.net" + path,
      headers: { Host: host },
      rewritten: true,
    };
  }

  return { url: forceHttp(url), headers: {}, rewritten: false };
}
