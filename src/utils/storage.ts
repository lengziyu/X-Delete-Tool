import type { CleanerFilters, CleanerTask, TweetItem } from "../shared/types";

const TASK_KEY = "cleanerTask";

export function createEmptyTask(filters?: CleanerFilters): CleanerTask {
  return {
    version: 1,
    status: "idle",
    profileHandle: "",
    filters: filters ?? {
      types: ["reply"], startDate: "", endDate: "", keywords: [], keywordMode: "any", excludeKeywords: []
    },
    tweets: [],
    scannedCount: 0,
    deletedCount: 0,
    failedCount: 0,
    message: "准备就绪",
    updatedAt: new Date().toISOString()
  };
}

export async function getTask(): Promise<CleanerTask> {
  const result = await chrome.storage.local.get(TASK_KEY);
  const task = result[TASK_KEY] as CleanerTask | undefined;
  if (!task) return createEmptyTask();
  return {
    ...task,
    filters: {
      ...task.filters,
      keywords: task.filters.keywords ?? [],
      keywordMode: task.filters.keywordMode ?? "any",
      excludeKeywords: task.filters.excludeKeywords ?? []
    }
  };
}

export async function saveTask(task: CleanerTask): Promise<void> {
  task.updatedAt = new Date().toISOString();
  await chrome.storage.local.set({ [TASK_KEY]: task });
  try {
    await chrome.runtime.sendMessage({ type: "TASK_UPDATED", task });
  } catch {
    // Popup is normally closed while long-running page work continues.
  }
}

export async function clearTask(): Promise<void> {
  await chrome.storage.local.remove(TASK_KEY);
}

export function mergeTweets(existing: TweetItem[], incoming: TweetItem[]): TweetItem[] {
  const items = new Map(existing.map((tweet) => [tweet.id, tweet]));
  for (const tweet of incoming) {
    const previous = items.get(tweet.id);
    items.set(tweet.id, previous ? { ...tweet, status: previous.status, error: previous.error } : tweet);
  }
  return [...items.values()].sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
}
