import { Unzip, UnzipInflate } from "fflate";
import type { CleanerFilters, TweetItem, TweetType } from "../shared/types";
import { isInRange } from "./twitter";

type UnknownRecord = Record<string, unknown>;

const decoder = new TextDecoder();
const ARCHIVE_ENTRY_LIMIT = 64 * 1024 * 1024;
export const MAX_ARCHIVE_MATCHES = 5000;

function asRecord(value: unknown): UnknownRecord {
  return value && typeof value === "object" ? value as UnknownRecord : {};
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function parseArchiveArray(source: string): unknown[] {
  const start = source.indexOf("[");
  const json = start >= 0 ? source.slice(start) : source;
  const parsed = JSON.parse(json) as unknown;
  if (!Array.isArray(parsed)) throw new Error("归档文件格式不正确：未找到数据数组");
  return parsed;
}

function wantedArchiveFile(name: string): boolean {
  return /(^|\/)(account|tweets?(?:-part\d+)?|likes?)\.js$/i.test(name);
}

async function extractWantedFiles(file: File): Promise<Map<string, string>> {
  return new Promise((resolve, reject) => {
    const extracted = new Map<string, string>();
    let pending = 0;
    let inputFinished = false;
    let settled = false;

    const finishIfReady = () => {
      if (!settled && inputFinished && pending === 0) {
        settled = true;
        resolve(extracted);
      }
    };
    const fail = (reason: unknown) => {
      if (settled) return;
      settled = true;
      reject(reason instanceof Error ? reason : new Error("无法读取 ZIP"));
    };

    const unzip = new Unzip((entry) => {
      if (!wantedArchiveFile(entry.name)) return;
      pending += 1;
      const chunks: Uint8Array[] = [];
      let total = 0;
      entry.ondata = (error, data, final) => {
        if (error) {
          fail(error);
          return;
        }
        total += data.length;
        if (total > ARCHIVE_ENTRY_LIMIT) {
          fail(new Error(`${entry.name} 超过 64 MB，请缩小归档或单独导入该 JS 文件`));
          return;
        }
        chunks.push(data);
        if (!final) return;
        const joined = new Uint8Array(total);
        let offset = 0;
        for (const chunk of chunks) {
          joined.set(chunk, offset);
          offset += chunk.length;
        }
        extracted.set(entry.name, decoder.decode(joined));
        pending -= 1;
        finishIfReady();
      };
      entry.start();
    });
    unzip.register(UnzipInflate);

    void (async () => {
      try {
        const reader = file.stream().getReader();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          unzip.push(value);
        }
        unzip.push(new Uint8Array(), true);
        inputFinished = true;
        finishIfReady();
      } catch (error) {
        fail(error);
      }
    })();
  });
}

function verifyArchiveAccount(files: Map<string, string>, profileHandle: string): void {
  const accountSource = [...files.entries()].find(([name]) => /(^|\/)account\.js$/i.test(name))?.[1];
  if (!accountSource) return;
  const first = asRecord(parseArchiveArray(accountSource)[0]);
  const account = asRecord(first.account ?? first);
  const username = text(account.username).replace(/^@/, "").toLocaleLowerCase();
  if (username && username !== profileHandle.toLocaleLowerCase()) {
    throw new Error(`归档属于 @${username}，当前登录账号是 @${profileHandle}，已停止导入`);
  }
}

function dateFromSnowflake(id: string): string {
  try {
    const timestamp = Number((BigInt(id) >> 22n) + 1288834974657n);
    if (Number.isFinite(timestamp)) return new Date(timestamp).toISOString();
  } catch {
    // Old exports can contain malformed or non-Snowflake identifiers.
  }
  return new Date(0).toISOString();
}

function normalizeXUrl(url: string, fallback: string): string {
  if (!url) return fallback;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return fallback;
    if (parsed.hostname === "twitter.com" || parsed.hostname === "www.twitter.com") {
      parsed.hostname = "x.com";
    }
    if (parsed.hostname !== "x.com" && parsed.hostname !== "www.x.com") return fallback;
    return parsed.toString();
  } catch {
    return fallback;
  }
}

function parseTweetEntries(entries: unknown[], profileHandle: string): TweetItem[] {
  const results: TweetItem[] = [];
  for (const entry of entries) {
    const tweet = asRecord(asRecord(entry).tweet ?? entry);
    const id = text(tweet.id_str) || text(tweet.id);
    if (!id) continue;
    const content = text(tweet.full_text) || text(tweet.text) || "（无文字内容）";
    const type: TweetType = text(tweet.in_reply_to_status_id_str) || text(tweet.in_reply_to_user_id_str)
      ? "reply"
      : /^RT\s+@/i.test(content)
        ? "retweet"
        : "tweet";
    const rawDate = text(tweet.created_at);
    const parsedDate = rawDate ? new Date(rawDate) : new Date(dateFromSnowflake(id));
    results.push({
      id,
      date: Number.isNaN(parsedDate.getTime()) ? dateFromSnowflake(id) : parsedDate.toISOString(),
      type,
      content,
      url: `https://x.com/${profileHandle}/status/${id}`,
      status: "pending",
      source: "archive"
    });
  }
  return results;
}

function parseLikeEntries(entries: unknown[]): TweetItem[] {
  const results: TweetItem[] = [];
  for (const entry of entries) {
    const like = asRecord(asRecord(entry).like ?? entry);
    const id = text(like.tweetId) || text(like.tweet_id) || text(like.id_str);
    if (!id) continue;
    const fallback = `https://x.com/i/status/${id}`;
    results.push({
      id,
      date: dateFromSnowflake(id),
      type: "like",
      content: text(like.fullText) || text(like.full_text) || "（无文字内容）",
      url: normalizeXUrl(text(like.expandedUrl) || text(like.expanded_url), fallback),
      status: "pending",
      source: "archive"
    });
  }
  return results;
}

function parseNamedFile(name: string, source: string, profileHandle: string): TweetItem[] {
  const normalized = name.toLocaleLowerCase();
  const entries = parseArchiveArray(source);
  if (/(^|\/)likes?\.js$/.test(normalized)) return parseLikeEntries(entries);
  if (/(^|\/)tweets?(?:-part\d+)?\.js$/.test(normalized)) return parseTweetEntries(entries, profileHandle);
  return [];
}

export async function parseXArchive(
  file: File,
  profileHandle: string,
  filters: CleanerFilters
): Promise<{ scanned: number; matched: TweetItem[] }> {
  const lowerName = file.name.toLocaleLowerCase();
  let items: TweetItem[] = [];

  if (lowerName.endsWith(".zip")) {
    let files: Map<string, string>;
    try {
      files = await extractWantedFiles(file);
    } catch (error) {
      throw error instanceof Error
        ? error
        : new Error("无法读取 ZIP，请确认它是从 X 下载的完整归档");
    }
    verifyArchiveAccount(files, profileHandle);
    for (const [name, source] of files) {
      if (!/(^|\/)(tweets?(?:-part\d+)?|likes?)\.js$/i.test(name)) continue;
      items.push(...parseNamedFile(name, source, profileHandle));
    }
  } else if (/\.(?:js|json)$/i.test(lowerName)) {
    if (file.size > ARCHIVE_ENTRY_LIMIT) {
      throw new Error("归档数据文件超过 64 MB，请先使用更小的分片文件");
    }
    const source = await file.text();
    if (/likes?\.js$/i.test(lowerName)) items = parseLikeEntries(parseArchiveArray(source));
    else items = parseTweetEntries(parseArchiveArray(source), profileHandle);
  } else {
    throw new Error("请选择 X 归档 ZIP、tweets.js 或 like.js");
  }

  if (!items.length) throw new Error("归档中没有找到 tweets.js 或 like.js 数据");
  const deduplicated = [...new Map(items.map((item) => [`${item.type}:${item.id}`, item])).values()];
  const matched = deduplicated.filter((item) => isInRange(item, filters));
  if (matched.length > MAX_ARCHIVE_MATCHES) {
    throw new Error(`匹配 ${matched.length} 条，超过单批 ${MAX_ARCHIVE_MATCHES} 条上限；请缩小日期或关键词范围`);
  }
  return {
    scanned: deduplicated.length,
    matched
  };
}

export function makeExportPayload(kind: "backup" | "result", task: {
  profileHandle: string;
  filters: CleanerFilters;
  tweets: TweetItem[];
  updatedAt: string;
}): string {
  return JSON.stringify({
    format: "tweet-cleaner-export-v1",
    kind,
    exportedAt: new Date().toISOString(),
    account: task.profileHandle,
    filters: task.filters,
    items: task.tweets,
    taskUpdatedAt: task.updatedAt
  }, null, 2);
}
