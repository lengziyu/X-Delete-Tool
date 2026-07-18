import type { ProgressMessage } from "../shared/types";

chrome.runtime.onInstalled.addListener(() => {
  console.info("X 帖子清理器已安装。所有数据均保存在 chrome.storage.local。");
});

chrome.runtime.onMessage.addListener((message: ProgressMessage | { type?: string }, sender) => {
  if (message.type === "TASK_UPDATED" && "task" in message && sender.tab) {
    chrome.action.setBadgeBackgroundColor({ color: "#16a34a" });
    const task = message.task;
    const badgeText =
      task.status === "scanning"
        ? "…"
        : task.status === "deleting"
          ? String(task.deletedCount)
          : task.status === "paused"
            ? "Ⅱ"
            : task.status === "completed"
              ? "✓"
              : "";
    chrome.action.setBadgeText({ text: badgeText, tabId: sender.tab.id });
  }
});
