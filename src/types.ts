export interface AssrtLang {
  desc?: string;
  langlist?: Record<string, boolean | number | string>;
}

export interface AssrtFile {
  f: string;
  s?: string;
  url?: string;
}

export interface AssrtSub {
  id: number;
  native_name?: string;
  videoname?: string;
  filename?: string;
  url?: string;
  subtype?: string;
  upload_time?: string;
  release_site?: string;
  vote_score?: number;
  lang?: AssrtLang;
  filelist?: AssrtFile[];
}

export interface ParsedMedia {
  query: string;
  titleOnly: string;
  filename: string;
  season: number | null;
  episode: number | null;
}

export interface SubtitleCandidate {
  id: number;
  fileIndex: number;
  fileName: string;
  title: string;
  lang: string;
  format: string;
  release: string;
  vote: number;
  uploadTime: string;
  subtype: string;
  videoname: string;
  fromArchive: boolean;
  archiveOnly: boolean;
  parsed: ParsedMedia;
}

export interface RewrittenUrl {
  url: string;
  headers: Record<string, string>;
  rewritten: boolean;
}

export class AssrtError extends Error {
  readonly status: number | null;
  readonly retryable: boolean;

  constructor(message: string, status: number | null = null, retryable = false) {
    super(message);
    this.name = "AssrtError";
    this.status = status;
    this.retryable = retryable;
  }
}
