import type { CleanerFilters, TimelineKind, TweetItem, TweetType } from "../shared/types";

const RESERVED_ROUTES = new Set([
  "home", "explore", "notifications", "messages", "i", "search", "settings", "compose", "jobs"
]);

const wait = (milliseconds: number) => new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

export function getProfileHandle(): string | null {
  const parts = location.pathname.split("/").filter(Boolean);
  const handle = parts[0]?.toLowerCase();
  if (parts.length > 1 && parts[1] !== "with_replies") return null;
  return handle && !RESERVED_ROUTES.has(handle) ? handle : null;
}

export function getLoggedInHandle(): string | null {
  const profileLink = document.querySelector<HTMLAnchorElement>('a[data-testid="AppTabBar_Profile_Link"]');
  const linkHandle = profileLink?.pathname.split("/").filter(Boolean)[0];
  if (linkHandle && !RESERVED_ROUTES.has(linkHandle.toLowerCase())) return linkHandle.toLowerCase();

  const accountButton = document.querySelector<HTMLElement>('[data-testid="SideNav_AccountSwitcher_Button"]');
  const textHandle = accountButton?.innerText.match(/@([a-zA-Z0-9_]{1,15})\b/)?.[1];
  return textHandle?.toLowerCase() ?? null;
}

export function requireOwnProfile(): string {
  const profileHandle = getProfileHandle();
  if (!profileHandle) throw new Error("请先打开自己的 X 个人主页（例如 x.com/yourname）");
  const loggedInHandle = getLoggedInHandle();
  if (!loggedInHandle) throw new Error("无法确认当前登录账号，请刷新 X 个人主页后重试");
  if (loggedInHandle !== profileHandle) {
    throw new Error(`为防止误操作，请打开当前登录账号 @${loggedInHandle} 的个人主页`);
  }
  return profileHandle;
}

export async function openProfileTimeline(profileHandle: string, timeline: TimelineKind): Promise<void> {
  const targetPath = timeline === "replies"
    ? `/${profileHandle}/with_replies`
    : timeline === "likes"
      ? `/${profileHandle}/likes`
      : `/${profileHandle}`;
  const currentPath = location.pathname.replace(/\/$/, "").toLowerCase();
  if (currentPath === targetPath.toLowerCase()) return;

  const targetLink = [...document.querySelectorAll<HTMLAnchorElement>("a[href]")].find(
    (link) => link.pathname.replace(/\/$/, "").toLowerCase() === targetPath.toLowerCase()
  );
  if (!targetLink) {
    const label = timeline === "replies" ? "回复" : timeline === "likes" ? "喜欢" : "帖子";
    throw new Error(`未找到 X 的“${label}”时间线入口`);
  }
  targetLink.click();

  for (let attempt = 0; attempt < 30; attempt += 1) {
    await wait(150);
    if (location.pathname.replace(/\/$/, "").toLowerCase() === targetPath.toLowerCase()) {
      await wait(1200);
      return;
    }
  }
  throw new Error("X 时间线切换超时，请刷新个人主页后重试");
}

export function getScanTimelinePlan(types: readonly TweetType[]): {
  timelines: TimelineKind[];
  restoreTimeline?: TimelineKind;
  reconcileRepliesAfterPosts: boolean;
} {
  const replyOnly = types.length === 1 && types[0] === "reply";
  if (replyOnly) {
    // Start where the user is working: the replies tab. The posts timeline is
    // read later only to distinguish unlabelled thread replies from originals.
    return {
      timelines: ["replies", "posts"],
      restoreTimeline: "replies",
      reconcileRepliesAfterPosts: true
    };
  }

  const timelines: TimelineKind[] = [];
  if (types.includes("tweet") || types.includes("retweet") || types.includes("reply")) timelines.push("posts");
  if (types.includes("reply")) timelines.push("replies");
  if (types.includes("like")) timelines.push("likes");
  return { timelines, reconcileRepliesAfterPosts: false };
}

export function shouldUseDirectStatusPage(_type: TweetType, source?: TweetItem["source"]): boolean {
  // Timeline scans stay on their matching X tab. Only archive imports need to
  // open a fixed status URL because their content may not be loaded in a tab.
  return source === "archive";
}

function getTweetIdentity(article: HTMLElement): { id: string; url: string; author: string } | null {
  const links = [...article.querySelectorAll<HTMLAnchorElement>('a[href*="/status/"]')];
  for (const link of links) {
    const match = link.pathname.match(/^\/([^/]+)\/status\/(\d+)/);
    if (match) {
      return { id: match[2], url: `${location.origin}${match[0]}`, author: match[1].toLowerCase() };
    }
  }
  return null;
}

function classifyTweet(article: HTMLElement, profileHandle: string, author: string): TweetType | null {
  const socialContext = article.querySelector<HTMLElement>('[data-testid="socialContext"]')?.innerText ?? "";
  const ariaText = [...article.querySelectorAll<HTMLElement>("[aria-label]")]
    .map((element) => element.getAttribute("aria-label") ?? "")
    .join(" ");
  const text = `${article.innerText} ${ariaText}`;
  const reposted = /reposted|retweeted|转发了|轉發了|已转帖|已轉帖|a reposté|hat repostet|repostou/i.test(socialContext);
  if (reposted) {
    return "retweet";
  }
  // Ignore promoted/recommended posts and quoted-status links that do not belong to this profile.
  if (author !== profileHandle) return null;
  if (
    /Replying to|回复(?:给|給|对象|對象)?\s*@|正在回复|正在回覆|回覆(?:給)?\s*@|En réponse à|Antwort an|Respondiendo a|Em resposta a|In risposta a|返信先\s*:?\s*@|답글|Membalas|Yanıt olarak/i.test(text)
  ) return "reply";
  return "tweet";
}

export function parseVisibleTweets(profileHandle: string, timeline: TimelineKind = "posts"): TweetItem[] {
  const parsed: TweetItem[] = [];
  const articles = document.querySelectorAll<HTMLElement>('article[data-testid="tweet"]');
  for (const article of articles) {
    const identity = getTweetIdentity(article);
    const datetime = article.querySelector<HTMLTimeElement>("time[datetime]")?.dateTime;
    if (!identity || !datetime) continue;
    const type = timeline === "likes" ? "like" : classifyTweet(article, profileHandle, identity.author);
    if (!type) continue;
    const content = article.querySelector<HTMLElement>('[data-testid="tweetText"]')?.innerText.trim() ?? "";
    parsed.push({
      id: identity.id,
      date: new Date(datetime).toISOString(),
      type,
      content: content || "（无文字内容）",
      url: identity.url,
      status: "pending",
      source: "timeline"
    });
  }
  return parsed;
}

export function reconcileRepliesTimeline(tweets: TweetItem[], mainTimelineIds: ReadonlySet<string>): TweetItem[] {
  return tweets.map((tweet) =>
    tweet.type === "tweet" && !mainTimelineIds.has(tweet.id)
      ? { ...tweet, type: "reply" }
      : tweet
  );
}

function localDateKey(value: string): string | null {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function isInRange(tweet: TweetItem, filters: CleanerFilters): boolean {
  const tweetDate = localDateKey(tweet.date);
  const dateMatches = Boolean(
    tweetDate &&
    (!filters.startDate || tweetDate >= filters.startDate) &&
    (!filters.endDate || tweetDate <= filters.endDate)
  );
  const keywords = (filters.keywords ?? []).map((keyword) => keyword.trim().toLocaleLowerCase()).filter(Boolean);
  const content = tweet.content.toLocaleLowerCase();
  const excluded = (filters.excludeKeywords ?? [])
    .map((keyword) => keyword.trim().toLocaleLowerCase())
    .filter(Boolean)
    .some((keyword) => content.includes(keyword));
  const keywordMatches =
    keywords.length === 0 ||
    (filters.keywordMode === "all"
      ? keywords.every((keyword) => content.includes(keyword))
      : keywords.some((keyword) => content.includes(keyword)));
  return filters.types.includes(tweet.type) && dateMatches && keywordMatches && !excluded;
}

export function findTweetArticle(tweetId: string): HTMLElement | null {
  for (const article of document.querySelectorAll<HTMLElement>('article[data-testid="tweet"]')) {
    if (article.querySelector(`a[href*="/status/${tweetId}"]`)) return article;
  }
  return null;
}

async function waitForElement<T extends Element>(selector: string, timeout = 5000): Promise<T | null> {
  const existing = document.querySelector<T>(selector);
  if (existing) return existing;
  return new Promise((resolve) => {
    const observer = new MutationObserver(() => {
      const element = document.querySelector<T>(selector);
      if (element) {
        observer.disconnect();
        clearTimeout(timer);
        resolve(element);
      }
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
    const timer = window.setTimeout(() => {
      observer.disconnect();
      resolve(null);
    }, timeout);
  });
}

function findMenuItem(pattern: RegExp): HTMLElement | null {
  const menuItems = document.querySelectorAll<HTMLElement>('[role="menuitem"]');
  return [...menuItems].find((item) => pattern.test(item.innerText.trim())) ?? null;
}

export async function deleteUsingNativeUi(article: HTMLElement, type: TweetType): Promise<void> {
  article.scrollIntoView({ block: "center", behavior: "smooth" });
  await wait(500);

  if (type === "like") {
    const unlike = article.querySelector<HTMLElement>('[data-testid="unlike"]');
    if (!unlike) throw new Error("未找到取消喜欢按钮");
    unlike.click();
    await wait(700);
    return;
  }

  if (type === "retweet") {
    const unretweet = article.querySelector<HTMLElement>('[data-testid="unretweet"]');
    if (!unretweet) throw new Error("未找到取消转发按钮");
    unretweet.click();
    await waitForElement<HTMLElement>('[role="menuitem"]');
    const undo = findMenuItem(/Undo repost|Undo Retweet|取消转发|撤销转发/i);
    if (!undo) throw new Error("未找到取消转发菜单");
    undo.click();
    await wait(900);
    return;
  }

  const caret = article.querySelector<HTMLElement>('[data-testid="caret"]');
  if (!caret) throw new Error("未找到推文操作菜单");
  caret.click();
  await waitForElement<HTMLElement>('[role="menuitem"]');
  const deleteItem = findMenuItem(/^Delete$|^删除$|删除帖子|Delete post/i);
  if (!deleteItem) {
    document.body.click();
    throw new Error("该推文没有可用的删除操作");
  }
  deleteItem.click();
  const confirm = await waitForElement<HTMLElement>('[data-testid="confirmationSheetConfirm"]');
  if (!confirm) throw new Error("未出现 X 删除确认窗口");
  confirm.click();
  await wait(1000);
}

export async function locateTweetByScrolling(
  tweetId: string,
  maxSteps = 100,
  shouldStop?: () => Promise<boolean>
): Promise<HTMLElement | null> {
  for (let step = 0; step < maxSteps; step += 1) {
    if (shouldStop && (await shouldStop())) return null;
    const article = findTweetArticle(tweetId);
    if (article) return article;
    const previousY = window.scrollY;
    window.scrollBy({ top: Math.max(600, window.innerHeight * 0.82), behavior: "smooth" });
    await wait(850);
    if (window.scrollY === previousY) {
      await wait(1200);
      if (window.scrollY === previousY) return null;
    }
  }
  return null;
}

export function randomDeleteDelay(): number {
  return 2000 + Math.floor(Math.random() * 3001);
}

export { wait };
