import type { CleanerRequest, CleanerResponse, CleanerTask, ProgressMessage, TweetItem } from "../shared/types";
import { clearTask, createEmptyTask, getTask, mergeTweets, saveTask } from "../utils/storage";
import {
  deleteUsingNativeUi,
  getLoggedInHandle,
  getProfileHandle,
  isInRange,
  locateTweetByScrolling,
  openProfileTimeline,
  parseVisibleTweets,
  randomDeleteDelay,
  requireOwnProfile,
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
      const timelines: boolean[] = [];
      if (filters.types.includes("tweet") || filters.types.includes("retweet")) timelines.push(false);
      if (filters.types.includes("reply")) timelines.push(true);

      for (const repliesTimeline of timelines) {
        if (stopScanning) break;
        task.message = repliesTimeline ? "正在打开回复时间线…" : "正在打开帖子时间线…";
        await saveTask(task);
        await openProfileTimeline(profileHandle, repliesTimeline);
        window.scrollTo({ top: 0, behavior: "smooth" });
        await wait(1200);

        let stableRounds = 0;
        let olderThanStartRounds = 0;
        let lastHeight = 0;

        for (let round = 0; round < 500 && !stopScanning; round += 1) {
          const visible = parseVisibleTweets(profileHandle);
          const before = seen.size;
          for (const tweet of visible) seen.set(tweet.id, tweet);

          const matched = [...seen.values()].filter((tweet) => isInRange(tweet, filters));
          task = {
            ...task,
            status: "scanning",
            tweets: mergeTweets(task.tweets, matched),
            scannedCount: seen.size,
            message: `${repliesTimeline ? "回复" : "帖子"}时间线：已扫描 ${seen.size} 条，符合条件 ${matched.length} 条`
          };
          await saveTask(task);

          const oldest = visible.reduce<number>(
            (minimum, tweet) => Math.min(minimum, Date.parse(tweet.date)),
            Number.POSITIVE_INFINITY
          );
          const startTime = filters.startDate
            ? new Date(`${filters.startDate}T00:00:00`).getTime()
            : Number.NEGATIVE_INFINITY;
          olderThanStartRounds = oldest < startTime ? olderThanStartRounds + 1 : 0;

          const height = document.documentElement.scrollHeight;
          stableRounds = seen.size === before && height === lastHeight ? stableRounds + 1 : 0;
          lastHeight = height;

          if (olderThanStartRounds >= 3 || stableRounds >= 8 || seen.size >= 2500) break;
          window.scrollBy({ top: Math.max(700, window.innerHeight * 0.86), behavior: "smooth" });
          await wait(900);
        }
      }

      if (cancelRequested) return;
      task.status = "scanned";
      task.message = stopScanning
        ? `扫描已停止，保留 ${task.tweets.length} 条结果`
        : `扫描完成，发现 ${task.tweets.length} 条待处理内容`;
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
      const profileHandle = requireOwnProfile();
      if (profileHandle !== task.profileHandle) {
        throw new Error(`请保持在 @${task.profileHandle} 的个人主页进行删除`);
      }

      task.status = "deleting";
      task.message = "正在定位第一条内容…";
      await saveTask(task);

      const queue = [...task.tweets].sort((left, right) => {
        const leftGroup = left.type === "reply" ? 1 : 0;
        const rightGroup = right.type === "reply" ? 1 : 0;
        return leftGroup - rightGroup || Date.parse(right.date) - Date.parse(left.date);
      });
      let currentTimeline: boolean | null = null;

      for (const item of queue) {
        if (cancelRequested) return;
        task = await getTask();
        if (task.status === "paused") return;

        const current = task.tweets.find((tweet) => tweet.id === item.id);
        if (!current || current.status !== "pending") continue;

        const repliesTimeline = current.type === "reply";
        if (currentTimeline !== repliesTimeline) {
          task.message = repliesTimeline ? "正在打开回复时间线…" : "正在打开帖子时间线…";
          await saveTask(task);
          await openProfileTimeline(profileHandle, repliesTimeline);
          window.scrollTo({ top: 0, behavior: "smooth" });
          await wait(1200);
          currentTimeline = repliesTimeline;
        }

        task.currentTweetId = current.id;
        task.message = `正在定位 ${current.type === "retweet" ? "转发" : "推文"} ${current.id}`;
        await saveTask(task);

        const article = await locateTweetByScrolling(
          current.id,
          100,
          async () => cancelRequested || (await getTask()).status === "paused"
        );
        if (!article) {
          if (cancelRequested) return;
          task = await getTask();
          if (task.status === "paused") return;
          const missing = task.tweets.find((tweet) => tweet.id === current.id);
          if (!missing) continue;
          missing.status = "failed";
          missing.error = "时间线中未找到，可能已删除或未完整加载";
          task.failedCount = task.tweets.filter((tweet) => tweet.status === "failed").length;
          task.message = `跳过未找到的内容 ${current.id}`;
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
          task.message = `删除 ${current.id} 失败，已跳过`;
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
}
