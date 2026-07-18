import { beforeEach, describe, expect, it } from "vitest";
import { mergeTweets } from "./storage";
import {
  getLoggedInHandle,
  getProfileHandle,
  isInRange,
  parseVisibleTweets,
  randomDeleteDelay,
  requireOwnProfile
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
          <div>Replying to @bob</div>
          <a href="/alice/status/101"><time datetime="2026-07-17T01:00:00.000Z"></time></a>
          <div data-testid="tweetText">Reply</div>
        </article>
        <article data-testid="tweet">
          <div data-testid="socialContext">Alice reposted</div>
          <a href="/bob/status/102"><time datetime="2026-07-16T01:00:00.000Z"></time></a>
          <div data-testid="tweetText">Repost</div>
        </article>
      `
    );

    const tweets = parseVisibleTweets("alice");
    expect(tweets.map((tweet) => tweet.type)).toEqual(["tweet", "reply", "retweet"]);
    expect(tweets.map((tweet) => tweet.id)).toEqual(["100", "101", "102"]);
  });

  it("uses inclusive date bounds and selected types", () => {
    const tweet = {
      id: "100",
      date: "2026-07-18T01:00:00.000Z",
      type: "tweet" as const,
      content: "test",
      url: "https://x.com/alice/status/100",
      status: "pending" as const
    };
    expect(isInRange(tweet, { types: ["tweet"], startDate: "2026-07-18", endDate: "2026-07-18" })).toBe(true);
    expect(isInRange(tweet, { types: ["reply"], startDate: "2026-07-18", endDate: "2026-07-18" })).toBe(false);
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
