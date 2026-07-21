import { beforeEach, describe, expect, it } from "vitest";
import { mergeTweets } from "./storage";
import {
  getLoggedInHandle,
  getProfileHandle,
  getScanTimelinePlan,
  isInRange,
  parseVisibleTweets,
  randomDeleteDelay,
  reconcileRepliesTimeline,
  requireOwnProfile,
  shouldUseDirectStatusPage
} from "./twitter";

beforeEach(() => {
  history.replaceState({}, "", "/alice");
  document.body.innerHTML = '<a data-testid="AppTabBar_Profile_Link" href="/alice">Profile</a>';
});

describe("account safety", () => {
  it("accepts only the logged-in user's profile", () => {
    expect(getProfileHandle()).toBe("alice");
    expect(getLoggedInHandle()).toBe("alice");
    expect(requireOwnProfile()).toBe("alice");

    history.replaceState({}, "", "/bob");
    expect(() => requireOwnProfile()).toThrow(/@alice/);
  });

  it("rejects status pages and reserved X routes", () => {
    history.replaceState({}, "", "/alice/status/123");
    expect(getProfileHandle()).toBeNull();
    history.replaceState({}, "", "/home");
    expect(getProfileHandle()).toBeNull();
  });
});

describe("tweet parsing and filtering", () => {
  it("keeps a reply-only scan on replies first and restores that tab after comparison", () => {
    expect(getScanTimelinePlan(["reply"])).toEqual({
      timelines: ["replies", "posts"],
      restoreTimeline: "replies",
      reconcileRepliesAfterPosts: true
    });
    expect(getScanTimelinePlan(["reply", "tweet"])).toEqual({
      timelines: ["posts", "replies"],
      reconcileRepliesAfterPosts: false
    });
  });

  it("keeps timeline results on their tabs and opens only archive items directly", () => {
    expect(shouldUseDirectStatusPage("reply", "timeline")).toBe(false);
    expect(shouldUseDirectStatusPage("tweet", "timeline")).toBe(false);
    expect(shouldUseDirectStatusPage("retweet", "timeline")).toBe(false);
    expect(shouldUseDirectStatusPage("like", "timeline")).toBe(false);
    expect(shouldUseDirectStatusPage("retweet", "archive")).toBe(true);
  });

  it("classifies original posts, replies and reposts without treating a pinned post as a repost", () => {
    document.body.insertAdjacentHTML(
      "beforeend",
      `
        <article data-testid="tweet">
          <div data-testid="socialContext">Pinned</div>
          <a href="/alice/status/100"><time datetime="2026-07-18T01:00:00.000Z"></time></a>
          <div data-testid="tweetText">Original</div>
        </article>
        <article data-testid="tweet">
          <div>回复给 @bob</div>
          <a href="/alice/status/101"><time datetime="2026-07-17T01:00:00.000Z"></time></a>
          <div data-testid="tweetText">Reply</div>
        </article>
        <article data-testid="tweet">
          <div data-testid="socialContext">Alice reposted</div>
          <a href="/bob/status/102"><time datetime="2026-07-16T01:00:00.000Z"></time></a>
          <div data-testid="tweetText">Repost</div>
        </article>
        <article data-testid="tweet">
          <a href="/advertiser/status/103"><time datetime="2026-07-15T01:00:00.000Z"></time></a>
          <div data-testid="tweetText">Promoted or recommended post</div>
        </article>
      `
    );

    const tweets = parseVisibleTweets("alice");
    expect(tweets.map((tweet) => tweet.type)).toEqual(["tweet", "reply", "retweet"]);
    expect(tweets.map((tweet) => tweet.id)).toEqual(["100", "101", "102"]);
  });

  it("uses inclusive local calendar-date bounds and selected types", () => {
    const tweet = {
      id: "100",
      date: new Date(2026, 6, 18, 0, 0, 0).toISOString(),
      type: "tweet" as const,
      content: "test",
      url: "https://x.com/alice/status/100",
      status: "pending" as const
    };
    const baseFilters = {
      startDate: "2026-07-18", endDate: "2026-07-18", keywords: [], keywordMode: "any" as const
    };
    expect(isInRange(tweet, { ...baseFilters, types: ["tweet"] })).toBe(true);
    expect(isInRange(tweet, { ...baseFilters, types: ["reply"] })).toBe(false);
    expect(isInRange(
      { ...tweet, date: new Date(2026, 6, 17, 23, 59, 59).toISOString() },
      { ...baseFilters, types: ["tweet"] }
    )).toBe(false);
    expect(isInRange(
      { ...tweet, date: new Date(2026, 6, 19, 0, 0, 0).toISOString() },
      { ...baseFilters, types: ["tweet"] }
    )).toBe(false);
  });

  it("supports case-insensitive any/all keyword matching", () => {
    const tweet = {
      id: "100",
      date: "2026-07-18T01:00:00.000Z",
      type: "tweet" as const,
      content: "Vue Chrome Extension",
      url: "https://x.com/alice/status/100",
      status: "pending" as const
    };
    const baseFilters = { types: ["tweet" as const], startDate: "", endDate: "" };
    expect(isInRange(tweet, { ...baseFilters, keywords: ["vue", "missing"], keywordMode: "any" })).toBe(true);
    expect(isInRange(tweet, { ...baseFilters, keywords: ["vue", "chrome"], keywordMode: "all" })).toBe(true);
    expect(isInRange(tweet, { ...baseFilters, keywords: ["vue", "missing"], keywordMode: "all" })).toBe(false);
    expect(isInRange(tweet, {
      ...baseFilters,
      keywords: ["vue"],
      keywordMode: "any",
      excludeKeywords: ["CHROME"]
    })).toBe(false);
  });

  it("reads posts from the likes timeline regardless of author", () => {
    document.body.insertAdjacentHTML(
      "beforeend",
      `<article data-testid="tweet">
        <a href="/bob/status/202"><time datetime="2026-07-18T01:00:00.000Z"></time></a>
        <div data-testid="tweetText">Liked post</div>
        <button data-testid="unlike"></button>
      </article>`
    );
    expect(parseVisibleTweets("alice", "likes")).toEqual([
      expect.objectContaining({ id: "202", type: "like", content: "Liked post", source: "timeline" })
    ]);
  });

  it("detects thread replies by comparing the posts and replies timelines", () => {
    const baseTweet = {
      id: "100", date: "2026-07-18T01:00:00.000Z", type: "tweet" as const,
      content: "Original", url: "https://x.com/alice/status/100", status: "pending" as const
    };
    const unmarkedReply = {
      id: "101", date: "2026-07-18T02:00:00.000Z", type: "tweet" as const,
      content: "HI", url: "https://x.com/alice/status/101", status: "pending" as const
    };
    const reconciled = reconcileRepliesTimeline([baseTweet, unmarkedReply], new Set(["100"]));
    expect(reconciled.map((tweet) => tweet.type)).toEqual(["tweet", "reply"]);
    expect(isInRange(reconciled[1], {
      types: ["reply"], startDate: "", endDate: "", keywords: ["Hi"], keywordMode: "any"
    })).toBe(true);
  });

  it("deduplicates scan results and preserves deletion state", () => {
    const existing = [{
      id: "100", date: "2026-07-18T01:00:00.000Z", type: "tweet" as const,
      content: "old", url: "https://x.com/alice/status/100", status: "deleted" as const
    }];
    const incoming = [{ ...existing[0], content: "updated", status: "pending" as const }];
    expect(mergeTweets(existing, incoming)).toEqual([{ ...incoming[0], status: "deleted", error: undefined }]);
  });

  it("keeps the safety delay within 2–5 seconds", () => {
    for (let index = 0; index < 1000; index += 1) {
      expect(randomDeleteDelay()).toBeGreaterThanOrEqual(2000);
      expect(randomDeleteDelay()).toBeLessThanOrEqual(5000);
    }
  });
});
