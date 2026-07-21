import type { CleanerRequest, CleanerResponse, CleanerTask, ProgressMessage, TimelineKind, TweetItem } from "../shared/types";
import { clearTask, createEmptyTask, getTask, mergeTweets, saveTask } from "../utils/storage";
import {
  deleteUsingNativeUi,
  getLoggedInHandle,
  getScanTimelinePlan,
  getProfileHandle,
  isInRange,
  locateTweetByScrolling,
  openProfileTimeline,
  parseVisibleTweets,
  randomDeleteDelay,
  reconcileRepliesTimeline,
  requireOwnProfile,
  shouldUseDirectStatusPage,
  wait
} from "../utils/twitter";

declare global {
  interface Window {
    __xTweetCleanerLoaded?: boolean;
  }
}

if (!window.__xTweetCleanerLoaded) {
  window.__xTweetCleanerLoaded = true;

  let stopScanning = false;
  let workerBusy = false;
  let cancelRequested = false;

  async function runScan(filters: CleanerTask["filters"]): Promise<void> {
    if (workerBusy) return;
    workerBusy = true;
    stopScanning = false;
    cancelRequested = false;

    try {
      const profileHandle = requireOwnProfile();

      const previous = await getTask();
      const canResume =
        previous.profileHandle === profileHandle &&
        JSON.stringify(previous.filters) === JSON.stringify(filters) &&
        previous.status === "scanning";

      let task: CleanerTask = {
        ...createEmptyTask(filters),
        status: "scanning",
        profileHandle,
        tweets: canResume ? previous.tweets : [],
        scannedCount: canResume ? previous.scannedCount : 0,
        message: "正在准备 X 时间线…"
      };
      await saveTask(task);

      const seen = new Map<string, TweetItem>();
      const mainTimelineIds = new Set<string>();
      const replyTimelineTweets = new Map<string, TweetItem>();
      const scanPlan = getScanTimelinePlan(filters.types);

      for (const timeline of scanPlan.timelines) {
        if (stopScanning) break;
        const timelineLabel = timeline === "replies" ? "回复" : timeline === "likes" ? "喜欢" : "帖子";
        task.message = `正在打开${timelineLabel}时间线…`;
        await saveTask(task);
        await openProfileTimeline(profileHandle, timeline);
        window.scrollTo({ top: 0, behavior: "smooth" });
        await wait(1200);

        let stableRounds = 0;
        let olderThanStartRounds = 0;
        let lastHeight = 0;
        const timelineSeenIds = new Set<string>();

        for (let round = 0; round < 500 && !stopScanning; round += 1) {
          const parsed = parseVisibleTweets(profileHandle, timeline);
          if (timeline === "posts") {
            for (const tweet of parsed) mainTimelineIds.add(tweet.id);
          }
          if (timeline === "replies" && scanPlan.reconcileRepliesAfterPosts) {
            for (const tweet of parsed) replyTimelineTweets.set(tweet.id, tweet);
          }
          const visible = timeline === "replies" && mainTimelineIds.size > 0
            ? reconcileRepliesTimeline(parsed, mainTimelineIds)
            : parsed;
          const beforeTimelineCount = timelineSeenIds.size;
          const newlyOnTimeline = visible.filter((tweet) => !timelineSeenIds.has(tweet.id));
          const newlyVisible = visible.filter((tweet) => !seen.has(tweet.id));
          for (const tweet of visible) {
            timelineSeenIds.add(tweet.id);
            if (!seen.has(tweet.id)) seen.set(tweet.id, tweet);
          }

          // In a reply-only run, posts are read solely as a reference set. They
          // can never enter the deletion queue, even if X labels them oddly.
          const matchable = scanPlan.reconcileRepliesAfterPosts && timeline === "posts"
            ? []
            : scanPlan.reconcileRepliesAfterPosts
              ? visible
              : [...seen.values()];
          const matched = matchable.filter((tweet) => isInRange(tweet, filters));
          task = {
            ...task,
            status: "scanning",
            tweets: mergeTweets(task.tweets, matched),
            scannedCount: seen.size,
            message: `${timelineLabel}时间线：已扫描 ${seen.size} 条，符合条件 ${matched.length} 条`
          };
          await saveTask(task);

          const oldestNew = newlyOnTimeline.reduce<number>(
            (minimum, tweet) => Math.min(minimum, Date.parse(tweet.date)),
            Number.POSITIVE_INFINITY
          );
          const startTime = filters.startDate
            ? new Date(`${filters.startDate}T00:00:00`).getTime()
            : Number.NEGATIVE_INFINITY;
          if (newlyOnTimeline.length > 0) {
            olderThanStartRounds = oldestNew < startTime ? olderThanStartRounds + 1 : 0;
          }

          const height = document.documentElement.scrollHeight;
          stableRounds = timelineSeenIds.size === beforeTimelineCount && height === lastHeight ? stableRounds + 1 : 0;
          lastHeight = height;

          if (olderThanStartRounds >= 3 || stableRounds >= 8 || timelineSeenIds.size >= 5000) break;
          window.scrollBy({ top: Math.max(700, window.innerHeight * 0.86), behavior: "smooth" });
          await wait(900);
        }
      }

      if (scanPlan.reconcileRepliesAfterPosts) {
        const reconciledReplies = reconcileRepliesTimeline([...replyTimelineTweets.values()], mainTimelineIds);
        const matchedReplies = reconciledReplies.filter((tweet) => isInRange(tweet, filters));
        task = {
          ...task,
          tweets: mergeTweets(task.tweets, matchedReplies),
          message: `回复时间线：已核对 ${replyTimelineTweets.size} 条，符合条件 ${matchedReplies.length} 条`
        };
        await saveTask(task);
      }

      if (scanPlan.restoreTimeline && !stopScanning && !cancelRequested) {
        task.message = "正在返回回复时间线…";
        await saveTask(task);
        await openProfileTimeline(profileHandle, scanPlan.restoreTimeline);
        window.scrollTo({ top: 0, behavior: "smooth" });
        await wait(500);
      }

      if (cancelRequested) return;
      // Re-apply every active filter before presenting the final list. This
      // prevents partial/resumed scan state from retaining stale date results.
      task.tweets = task.tweets.filter((tweet) => isInRange(tweet, filters));
      task.status = "scanned";
      task.message = stopScanning
        ? `扫描已停止：读取 ${task.scannedCount} 条，匹配 ${task.tweets.length} 条`
        : `扫描完成：读取 ${task.scannedCount} 条，匹配 ${task.tweets.length} 条`;
      await saveTask(task);
    } catch (error) {
      if (cancelRequested) return;
      const task = await getTask();
      task.status = "error";
      task.message = error instanceof Error ? error.message : "扫描失败";
      await saveTask(task);
    } finally {
      if (cancelRequested) await clearTask();
      workerBusy = false;
    }
  }

  async function interruptibleDelay(milliseconds: number): Promise<boolean> {
    let remaining = milliseconds;
    while (remaining > 0) {
      await wait(Math.min(250, remaining));
      remaining -= 250;
      const task = await getTask();
      if (cancelRequested || task.status === "paused") return false;
    }
    return true;
  }

  async function runDelete(): Promise<void> {
    if (workerBusy) return;
    workerBusy = true;
    cancelRequested = false;

    try {
      let task = await getTask();
      let loggedInHandle = getLoggedInHandle();
      for (let attempt = 0; !loggedInHandle && attempt < 20; attempt += 1) {
        await wait(250);
        loggedInHandle = getLoggedInHandle();
      }
      if (!loggedInHandle || loggedInHandle !== task.profileHandle) {
        throw new Error(`请保持登录 @${task.profileHandle} 后继续删除`);
      }
      const profileHandle = task.profileHandle;

      const pendingOutsideFilters = task.tweets.filter(
        (tweet) => tweet.status === "pending" && !isInRange(tweet, task.filters)
      );
      if (pendingOutsideFilters.length) {
        const excludedIds = new Set(pendingOutsideFilters.map((tweet) => tweet.id));
        task.tweets = task.tweets.filter(
          (tweet) => tweet.status !== "pending" || !excludedIds.has(tweet.id)
        );
        task.message = `删除前已排除 ${pendingOutsideFilters.length} 条不符合当前筛选条件的内容`;
        await saveTask(task);
      }

      task.status = "deleting";
      task.message = "正在定位第一条内容…";
      await saveTask(task);

      const queue = [...task.tweets].sort((left, right) => {
        const leftGroup = left.type === "reply" ? 1 : 0;
        const rightGroup = right.type === "reply" ? 1 : 0;
        return leftGroup - rightGroup || Date.parse(right.date) - Date.parse(left.date);
      });
      let currentTimeline: TimelineKind | null = null;

      for (const item of queue) {
        if (cancelRequested) return;
        task = await getTask();
        if (task.status === "paused") return;

        const current = task.tweets.find((tweet) => tweet.id === item.id);
        if (!current || current.status !== "pending") continue;

        const useDirectStatusPage = shouldUseDirectStatusPage(current.type, current.source);
        const onCurrentStatusPage = location.pathname.includes(`/status/${current.id}`);
        if (useDirectStatusPage && !onCurrentStatusPage) {
          if (task.currentTweetId === current.id) {
            current.status = "failed";
            current.error = "无法打开该内容的固定链接，可能已删除或不可访问";
            task.failedCount = task.tweets.filter((tweet) => tweet.status === "failed").length;
            task.message = `跳过 ${current.id}：${current.error}`;
            task.currentTweetId = undefined;
            await saveTask(task);
            continue;
          }
          task.currentTweetId = current.id;
          task.message = `正在打开${current.type === "reply" ? "回复" : current.source === "archive" ? "归档内容" : "帖子"} ${current.id}…`;
          await saveTask(task);
          location.assign(current.url);
          return;
        }

        const targetTimeline: TimelineKind = current.type === "reply"
          ? "replies"
          : current.type === "like"
            ? "likes"
            : "posts";
        if (!useDirectStatusPage && currentTimeline !== targetTimeline) {
          const timelineLabel = targetTimeline === "replies" ? "回复" : targetTimeline === "likes" ? "喜欢" : "帖子";
          task.message = `正在打开${timelineLabel}时间线…`;
          await saveTask(task);
          await openProfileTimeline(profileHandle, targetTimeline);
          window.scrollTo({ top: 0, behavior: "smooth" });
          await wait(1200);
          currentTimeline = targetTimeline;
        }

        task.currentTweetId = current.id;
        task.message = `正在定位 ${current.type === "retweet" ? "转发" : "推文"} ${current.id}`;
        await saveTask(task);

        let article = await locateTweetByScrolling(
          current.id,
          useDirectStatusPage ? 8 : 100,
          async () => cancelRequested || (await getTask()).status === "paused"
        );
        if (!article && current.source === "archive" && (current.type === "retweet" || current.type === "like")) {
          const actionTestId = current.type === "retweet" ? "unretweet" : "unlike";
          article = [...document.querySelectorAll<HTMLElement>('article[data-testid="tweet"]')].find(
            (candidate) => candidate.querySelector(`[data-testid="${actionTestId}"]`)
          ) ?? null;
        }
        if (!article) {
          if (cancelRequested) return;
          task = await getTask();
          if (task.status === "paused") return;
          const missing = task.tweets.find((tweet) => tweet.id === current.id);
          if (!missing) continue;
          missing.status = "failed";
          missing.error = useDirectStatusPage
            ? "内容页面中未找到该帖子，可能已删除或未完整加载"
            : "时间线中未找到，可能已删除或未完整加载";
          task.failedCount = task.tweets.filter((tweet) => tweet.status === "failed").length;
          task.message = `跳过 ${current.id}：${missing.error}`;
          // A failed lookup usually leaves the virtualized timeline at its
          // bottom. Reset before the next item so one miss cannot cascade into
          // every remaining item being reported as missing.
          window.scrollTo({ top: 0, behavior: "auto" });
          await wait(1000);
          await saveTask(task);
          continue;
        }

        try {
          await deleteUsingNativeUi(article, current.type);
          if (cancelRequested) return;
          current.status = "deleted";
          current.error = undefined;
          task.deletedCount = task.tweets.filter((tweet) => tweet.status === "deleted").length;
          task.failedCount = task.tweets.filter((tweet) => tweet.status === "failed").length;
          task.message = `已处理 ${task.deletedCount} / ${task.tweets.length}`;
          await saveTask(task);
        } catch (error) {
          current.status = "failed";
          current.error = error instanceof Error ? error.message : "删除失败";
          task.failedCount = task.tweets.filter((tweet) => tweet.status === "failed").length;
          task.message = `删除 ${current.id} 失败：${current.error}`;
          document.body.click();
          await saveTask(task);
        }

        const hasMore = task.tweets.some((tweet) => tweet.status === "pending");
        if (hasMore) {
          const delay = randomDeleteDelay();
          task.message = `安全等待 ${(delay / 1000).toFixed(1)} 秒…`;
          await saveTask(task);
          if (!(await interruptibleDelay(delay))) return;
        }
      }

      task = await getTask();
      task.currentTweetId = undefined;
      task.status = "completed";
      task.message = task.failedCount
        ? `处理完成：成功 ${task.deletedCount} 条，失败 ${task.failedCount} 条`
        : `处理完成：成功 ${task.deletedCount} 条`;
      await saveTask(task);
    } catch (error) {
      if (cancelRequested) return;
      const task = await getTask();
      task.status = "error";
      task.message = error instanceof Error ? error.message : "删除任务失败";
      await saveTask(task);
    } finally {
      if (cancelRequested) await clearTask();
      workerBusy = false;
    }
  }

  chrome.runtime.onMessage.addListener(
    (request: CleanerRequest | ProgressMessage, _sender, sendResponse: (response: CleanerResponse) => void) => {
      if (request.type === "TASK_UPDATED") return;

      if (request.type === "PING") {
        const profileHandle = getProfileHandle();
        const loggedInHandle = getLoggedInHandle();
        const ownsProfile = Boolean(profileHandle && loggedInHandle && profileHandle === loggedInHandle);
        sendResponse({
          ok: ownsProfile,
          profileHandle: profileHandle ?? undefined,
          workerBusy,
          error: !profileHandle
            ? "当前页面不是 X 个人主页"
            : !loggedInHandle
              ? "无法确认当前登录账号，请刷新 X 页面"
              : profileHandle !== loggedInHandle
                ? `请打开当前登录账号 @${loggedInHandle} 的个人主页`
                : undefined
        });
        return;
      }

      if (request.type === "START_SCAN") {
        void runScan(request.filters);
        sendResponse({ ok: true, profileHandle: getProfileHandle() ?? undefined });
        return;
      }

      if (request.type === "STOP_SCAN") {
        stopScanning = true;
        sendResponse({ ok: true });
        return;
      }

      if (request.type === "START_DELETE" || request.type === "RESUME_DELETE") {
        void runDelete();
        sendResponse({ ok: true });
        return;
      }

      if (request.type === "PAUSE_DELETE") {
        void getTask().then(async (task) => {
          task.status = "paused";
          task.message = "任务已暂停，可随时继续";
          await saveTask(task);
        });
        sendResponse({ ok: true });
        return;
      }

      if (request.type === "CLEAR_TASK") {
        cancelRequested = true;
        stopScanning = true;
        void clearTask();
        sendResponse({ ok: true });
      }
    }
  );

  // Archive cleanup navigates directly to each status. Continue an explicitly started
  // task after X loads the next page; no deletion starts unless the stored task says so.
  void getTask().then(async (task) => {
    if (task.status !== "deleting") return;
    await wait(1000);
    void runDelete();
  });
}
