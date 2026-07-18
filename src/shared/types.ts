export type TweetType = "reply" | "tweet" | "retweet" | "like";
export type TimelineKind = "posts" | "replies" | "likes";
export type TaskStatus =
  | "idle"
  | "scanning"
  | "scanned"
  | "deleting"
  | "paused"
  | "completed"
  | "error";

export interface TweetItem {
  id: string;
  date: string;
  type: TweetType;
  content: string;
  url: string;
  status: "pending" | "deleted" | "failed";
  source?: "timeline" | "archive";
  error?: string;
}

export interface CleanerFilters {
  types: TweetType[];
  startDate: string;
  endDate: string;
  keywords: string[];
  keywordMode: "any" | "all";
  excludeKeywords?: string[];
}

export interface CleanerTask {
  version: 1;
  status: TaskStatus;
  profileHandle: string;
  filters: CleanerFilters;
  tweets: TweetItem[];
  scannedCount: number;
  deletedCount: number;
  failedCount: number;
  currentTweetId?: string;
  message: string;
  updatedAt: string;
}

export type CleanerRequest =
  | { type: "PING" }
  | { type: "START_SCAN"; filters: CleanerFilters }
  | { type: "STOP_SCAN" }
  | { type: "START_DELETE" }
  | { type: "PAUSE_DELETE" }
  | { type: "RESUME_DELETE" }
  | { type: "CLEAR_TASK" };

export interface CleanerResponse {
  ok: boolean;
  error?: string;
  profileHandle?: string;
  workerBusy?: boolean;
}

export interface ProgressMessage {
  type: "TASK_UPDATED";
  task: CleanerTask;
}
