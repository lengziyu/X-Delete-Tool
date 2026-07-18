import { zipSync, strToU8 } from "fflate";
import { describe, expect, it } from "vitest";
import type { CleanerFilters } from "../shared/types";
import { makeExportPayload, parseXArchive } from "./archive";

const filters: CleanerFilters = {
  types: ["tweet", "reply", "retweet", "like"],
  startDate: "",
  endDate: "",
  keywords: [],
  keywordMode: "any",
  excludeKeywords: []
};

describe("X archive import", () => {
  it("parses and classifies tweets.js locally", async () => {
    const source = `window.YTD.tweets.part0 = ${JSON.stringify([
      { tweet: { id_str: "100", created_at: "Sat Jul 18 01:00:00 +0000 2026", full_text: "Original" } },
      { tweet: { id_str: "101", created_at: "Sat Jul 18 02:00:00 +0000 2026", full_text: "A reply", in_reply_to_status_id_str: "90" } },
      { tweet: { id_str: "102", created_at: "Sat Jul 18 03:00:00 +0000 2026", full_text: "RT @bob: repost" } }
    ])}`;
    const result = await parseXArchive(new File([source], "tweets.js"), "alice", filters);
    expect(result.scanned).toBe(3);
    expect(result.matched.map((item) => item.type)).toEqual(["tweet", "reply", "retweet"]);
    expect(result.matched.every((item) => item.source === "archive")).toBe(true);
  });

  it("finds like.js inside an archive ZIP and applies the whitelist", async () => {
    const timestamp = Date.UTC(2026, 6, 18);
    const id = (((BigInt(timestamp) - 1288834974657n) << 22n) + 7n).toString();
    const source = `window.YTD.like.part0 = ${JSON.stringify([
      { like: { tweetId: id, fullText: "Keep this favorite", expandedUrl: `https://twitter.com/bob/status/${id}` } }
    ])}`;
    const account = `window.YTD.account.part0 = ${JSON.stringify([{ account: { username: "alice" } }])}`;
    const archive = zipSync({ "data/account.js": strToU8(account), "data/like.js": strToU8(source) });
    const file = new File([archive], "x-archive.zip");
    const result = await parseXArchive(file, "alice", { ...filters, excludeKeywords: ["favorite"] });
    expect(result.scanned).toBe(1);
    expect(result.matched).toHaveLength(0);

    const included = await parseXArchive(file, "alice", filters);
    expect(included.matched[0].url).toBe(`https://x.com/bob/status/${id}`);
  });

  it("rejects an archive that belongs to another account", async () => {
    const account = `window.YTD.account.part0 = ${JSON.stringify([{ account: { username: "bob" } }])}`;
    const tweets = `window.YTD.tweets.part0 = ${JSON.stringify([
      { tweet: { id_str: "100", created_at: "Sat Jul 18 01:00:00 +0000 2026", full_text: "Wrong account" } }
    ])}`;
    const archive = zipSync({ "data/account.js": strToU8(account), "data/tweets.js": strToU8(tweets) });
    await expect(parseXArchive(new File([archive], "x-archive.zip"), "alice", filters)).rejects.toThrow(/@bob/);
  });

  it("exports an explicit local backup format", () => {
    const payload = JSON.parse(makeExportPayload("backup", {
      profileHandle: "alice",
      filters,
      tweets: [],
      updatedAt: "2026-07-18T00:00:00.000Z"
    }));
    expect(payload).toMatchObject({ format: "tweet-cleaner-export-v1", kind: "backup", account: "alice" });
  });
});
