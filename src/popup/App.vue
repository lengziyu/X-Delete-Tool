<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import type {
  CleanerFilters,
  CleanerRequest,
  CleanerResponse,
  CleanerTask,
  ProgressMessage,
  TweetType
} from "../shared/types";
import { translate, translateRuntimeText, type UiLanguage } from "../shared/i18n";
import { makeExportPayload, parseXArchive } from "../utils/archive";

function createEmptyTask(): CleanerTask {
  return {
    version: 1,
    status: "idle",
    profileHandle: "",
    filters: {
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

function createStorePreviewTask(): CleanerTask {
  return {
    version: 1,
    status: "scanned",
    profileHandle: "demo_account",
    filters: {
      types: ["reply", "tweet", "retweet", "like"],
      startDate: "2024-01-01",
      endDate: "2026-07-18",
      keywords: ["旧活动", "测试"],
      keywordMode: "any",
      excludeKeywords: ["置顶", "作品集"]
    },
    tweets: [
      { id: "101", date: "2026-07-15T08:30:00.000Z", type: "reply", content: "旧活动回复示例", url: "https://x.com/demo_account/status/101", status: "pending" },
      { id: "102", date: "2026-06-23T14:10:00.000Z", type: "tweet", content: "测试内容示例", url: "https://x.com/demo_account/status/102", status: "pending" },
      { id: "103", date: "2025-12-04T09:40:00.000Z", type: "retweet", content: "转发内容示例", url: "https://x.com/demo_account/status/103", status: "pending" },
      { id: "104", date: "2025-04-18T17:20:00.000Z", type: "like", content: "喜欢内容示例", url: "https://x.com/demo_account/status/104", status: "pending" }
    ],
    scannedCount: 128,
    deletedCount: 0,
    failedCount: 0,
    message: "扫描完成：读取 128 条，匹配 4 条",
    updatedAt: "2026-07-18T00:00:00.000Z"
  };
}

async function getStoredTask(): Promise<CleanerTask> {
  const result = await chrome.storage.local.get("cleanerTask");
  const task = result.cleanerTask as CleanerTask | undefined;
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

const today = new Date();
const monthAgo = new Date(today);
const originalDay = monthAgo.getDate();
monthAgo.setDate(1);
monthAgo.setMonth(monthAgo.getMonth() - 1);
const targetMonthLastDay = new Date(monthAgo.getFullYear(), monthAgo.getMonth() + 1, 0).getDate();
monthAgo.setDate(Math.min(originalDay, targetMonthLastDay));

const toLocalDate = (date: Date) => {
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
};

const task = ref<CleanerTask>(createEmptyTask());
const selectedTypes = ref<TweetType[]>(["reply"]);
const startDate = ref(toLocalDate(monthAgo));
const endDate = ref(toLocalDate(today));
const uiLanguage = ref<UiLanguage>("zh-CN");
const keywords = ref<string[]>([]);
const keywordDraft = ref("");
const keywordMode = ref<"any" | "all">("any");
const excludeKeywords = ref<string[]>([]);
const excludeKeywordDraft = ref("");
const importingArchive = ref(false);
const connected = ref(false);
const pageHandle = ref("");
const error = ref("");
const showList = ref(false);
const showConfirm = ref(false);
const exportBackupBeforeDelete = ref(false);
const privacyAccepted = ref(true);

const t = (key: string, variables: Record<string, string | number> = {}) =>
  translate(uiLanguage.value, key, variables);
const runtimeText = (value?: string) => translateRuntimeText(value ?? "", uiLanguage.value);
const dateLocale = computed(() => uiLanguage.value === "en" ? "en-US" : uiLanguage.value === "vi" ? "vi-VN" : "zh-CN");

const isScanning = computed(() => task.value.status === "scanning");
const isDeleting = computed(() => task.value.status === "deleting");
const pendingCount = computed(() => task.value.tweets.filter((tweet) => tweet.status === "pending").length);
const latestFailure = computed(() => task.value.tweets.find((tweet) => tweet.status === "failed" && tweet.error));
const progress = computed(() => {
  if (!task.value.tweets.length) return 0;
  return Math.round(((task.value.deletedCount + task.value.failedCount) / task.value.tweets.length) * 100);
});
const typeCounts = computed(() => ({
  reply: task.value.tweets.filter((tweet) => tweet.type === "reply").length,
  tweet: task.value.tweets.filter((tweet) => tweet.type === "tweet").length,
  retweet: task.value.tweets.filter((tweet) => tweet.type === "retweet").length,
  like: task.value.tweets.filter((tweet) => tweet.type === "like").length
}));
const pendingTypeCounts = computed(() => ({
  reply: task.value.tweets.filter((tweet) => tweet.type === "reply" && tweet.status === "pending").length,
  tweet: task.value.tweets.filter((tweet) => tweet.type === "tweet" && tweet.status === "pending").length,
  retweet: task.value.tweets.filter((tweet) => tweet.type === "retweet" && tweet.status === "pending").length,
  like: task.value.tweets.filter((tweet) => tweet.type === "like" && tweet.status === "pending").length
}));

const typeOptions = computed<{ value: TweetType; label: string; caption: string }[]>(() => [
  { value: "reply", label: t("reply"), caption: "Reply" },
  { value: "tweet", label: t("tweet"), caption: "Post" },
  { value: "retweet", label: t("retweet"), caption: "Repost" },
  { value: "like", label: t("like"), caption: "Like" }
]);

async function saveLanguage() {
  await chrome.storage.local.set({ uiLanguage: uiLanguage.value });
}

function toggleType(value: TweetType) {
  selectedTypes.value = selectedTypes.value.includes(value)
    ? selectedTypes.value.filter((type) => type !== value)
    : [...selectedTypes.value, value];
}

function commitKeywords(raw = keywordDraft.value) {
  const additions = raw
    .split(/[,，\n]/)
    .map((keyword) => keyword.trim())
    .filter(Boolean);
  for (const keyword of additions) {
    if (!keywords.value.some((existing) => existing.toLocaleLowerCase() === keyword.toLocaleLowerCase())) {
      keywords.value.push(keyword);
    }
  }
  keywordDraft.value = "";
}

function removeKeyword(keyword: string) {
  keywords.value = keywords.value.filter((item) => item !== keyword);
}

function handleKeywordKeydown(event: KeyboardEvent) {
  if (event.isComposing) return;
  if (event.key === "Enter" || event.key === "," || event.key === "，") {
    event.preventDefault();
    commitKeywords();
  } else if (event.key === "Backspace" && !keywordDraft.value && keywords.value.length) {
    keywords.value.pop();
  }
}

function commitExcludeKeywords(raw = excludeKeywordDraft.value) {
  const additions = raw
    .split(/[,，\n]/)
    .map((keyword) => keyword.trim())
    .filter(Boolean);
  for (const keyword of additions) {
    if (!excludeKeywords.value.some((existing) => existing.toLocaleLowerCase() === keyword.toLocaleLowerCase())) {
      excludeKeywords.value.push(keyword);
    }
  }
  excludeKeywordDraft.value = "";
}

function removeExcludeKeyword(keyword: string) {
  excludeKeywords.value = excludeKeywords.value.filter((item) => item !== keyword);
}

function handleExcludeKeydown(event: KeyboardEvent) {
  if (event.isComposing) return;
  if (event.key === "Enter" || event.key === "," || event.key === "，") {
    event.preventDefault();
    commitExcludeKeywords();
  } else if (event.key === "Backspace" && !excludeKeywordDraft.value && excludeKeywords.value.length) {
    excludeKeywords.value.pop();
  }
}

function collectFilters(): CleanerFilters {
  commitKeywords();
  commitExcludeKeywords();
  return {
    types: [...selectedTypes.value],
    startDate: startDate.value,
    endDate: endDate.value,
    keywords: [...keywords.value],
    keywordMode: keywordMode.value,
    excludeKeywords: [...excludeKeywords.value]
  };
}

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function sendToPage(request: CleanerRequest): Promise<CleanerResponse> {
  const tab = await activeTab();
  if (!tab?.id || !tab.url?.startsWith("https://x.com/")) {
    throw new Error("请先打开自己的 X 个人主页");
  }

  try {
    return await chrome.tabs.sendMessage(tab.id, request);
  } catch {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] });
    return await chrome.tabs.sendMessage(tab.id, request);
  }
}

async function checkConnection() {
  try {
    const response = await sendToPage({ type: "PING" });
    connected.value = response.ok;
    pageHandle.value = response.profileHandle ?? "";
    error.value = response.error ?? "";
    if (response.ok && response.workerBusy === false && task.value.status === "scanning") {
      await sendToPage({ type: "START_SCAN", filters: task.value.filters });
    } else if (response.ok && response.workerBusy === false && task.value.status === "deleting") {
      task.value.status = "paused";
      task.value.message = "页面刷新使任务暂停，点击继续即可恢复";
      task.value.updatedAt = new Date().toISOString();
      await chrome.storage.local.set({ cleanerTask: task.value });
    }
  } catch (reason) {
    connected.value = false;
    error.value = reason instanceof Error ? reason.message : "无法连接当前页面";
  }
}

async function acceptPrivacyDisclosure() {
  await chrome.storage.local.set({ privacyAccepted: true });
  privacyAccepted.value = true;
  await checkConnection();
}

async function openPrivacyPolicy() {
  await chrome.tabs.create({ url: chrome.runtime.getURL("privacy.html") });
}

async function startScan() {
  error.value = "";
  const filters = collectFilters();
  if (!selectedTypes.value.length) {
    error.value = "请至少选择一种删除类型";
    return;
  }
  if (startDate.value && endDate.value && startDate.value > endDate.value) {
    error.value = "开始时间不能晚于结束时间";
    return;
  }

  try {
    const response = await sendToPage({ type: "START_SCAN", filters });
    if (!response.ok) throw new Error(response.error ?? "无法开始扫描");
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : "无法开始扫描";
  }
}

async function importArchive(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  error.value = "";
  if (!connected.value || !pageHandle.value) {
    error.value = "请先打开自己的 X 个人主页，用于确认归档所属账号";
    input.value = "";
    return;
  }
  const filters = collectFilters();
  if (!filters.types.length) {
    error.value = "请至少选择一种删除类型";
    input.value = "";
    return;
  }
  if (filters.startDate && filters.endDate && filters.startDate > filters.endDate) {
    error.value = "开始时间不能晚于结束时间";
    input.value = "";
    return;
  }

  importingArchive.value = true;
  try {
    const result = await parseXArchive(file, pageHandle.value, filters);
    task.value = {
      ...createEmptyTask(),
      status: "scanned",
      profileHandle: pageHandle.value,
      filters,
      tweets: result.matched,
      scannedCount: result.scanned,
      message: `归档读取 ${result.scanned} 条，匹配 ${result.matched.length} 条`,
      updatedAt: new Date().toISOString()
    };
    await chrome.storage.local.set({ cleanerTask: task.value });
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : "无法读取 X 归档";
  } finally {
    importingArchive.value = false;
    input.value = "";
  }
}

function downloadTaskExport(kind: "backup" | "result") {
  const payload = makeExportPayload(kind, task.value);
  const blob = new Blob([payload], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const date = new Date().toISOString().replace(/[:.]/g, "-");
  link.href = url;
  link.download = `tweet-cleaner-${kind}-${task.value.profileHandle || "account"}-${date}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function stopScan() {
  await sendToPage({ type: "STOP_SCAN" });
}

async function startDelete() {
  showConfirm.value = false;
  try {
    if (exportBackupBeforeDelete.value) downloadTaskExport("backup");
    await sendToPage({ type: "START_DELETE" });
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : "无法开始删除";
  }
}

async function pauseDelete() {
  await sendToPage({ type: "PAUSE_DELETE" });
}

async function resumeDelete() {
  try {
    await sendToPage({ type: "RESUME_DELETE" });
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : "无法继续任务";
  }
}

async function resetTask() {
  try {
    await sendToPage({ type: "CLEAR_TASK" });
  } catch {
    await chrome.storage.local.remove("cleanerTask");
  }
  task.value = createEmptyTask();
  startDate.value = toLocalDate(monthAgo);
  endDate.value = toLocalDate(today);
  showList.value = false;
}

const onStorageChanged = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
  if (area === "local" && changes.cleanerTask?.newValue) {
    task.value = changes.cleanerTask.newValue as CleanerTask;
  }
};

const onMessage = (message: ProgressMessage) => {
  if (message.type === "TASK_UPDATED") task.value = message.task;
};

onMounted(async () => {
  const storePreview = import.meta.env.DEV
    ? new URLSearchParams(location.search).get("store-preview")
    : null;
  if (storePreview) {
    const previewTask = createStorePreviewTask();
    connected.value = true;
    pageHandle.value = previewTask.profileHandle;
    privacyAccepted.value = true;
    selectedTypes.value = [...previewTask.filters.types];
    startDate.value = previewTask.filters.startDate;
    endDate.value = previewTask.filters.endDate;
    keywords.value = [...previewTask.filters.keywords];
    excludeKeywords.value = [...(previewTask.filters.excludeKeywords ?? [])];
    if (storePreview !== "filters") task.value = previewTask;
    if (storePreview === "confirm") showConfirm.value = true;
    if (storePreview === "results") {
      await nextTick();
      const shell = document.querySelector<HTMLElement>(".shell");
      shell?.classList.add("store-preview-result");
      shell?.scrollTo({ top: 425 });
    }
    return;
  }
  if (!globalThis.chrome?.storage?.local) {
    connected.value = false;
    error.value = "开发预览模式：完整功能请加载构建后的 Chrome 扩展";
    return;
  }
  const [storedTask, localState] = await Promise.all([
    getStoredTask(),
    chrome.storage.local.get(["privacyAccepted", "uiLanguage"])
  ]);
  task.value = storedTask;
  privacyAccepted.value = localState.privacyAccepted === true;
  if (["zh-CN", "en", "vi"].includes(localState.uiLanguage as string)) {
    uiLanguage.value = localState.uiLanguage as UiLanguage;
  }
  if (task.value.filters.startDate) startDate.value = task.value.filters.startDate;
  if (task.value.filters.endDate) endDate.value = task.value.filters.endDate;
  if (task.value.filters.types.length) selectedTypes.value = [...task.value.filters.types];
  keywords.value = [...(task.value.filters.keywords ?? [])];
  keywordMode.value = task.value.filters.keywordMode ?? "any";
  excludeKeywords.value = [...(task.value.filters.excludeKeywords ?? [])];
  chrome.storage.onChanged.addListener(onStorageChanged);
  chrome.runtime.onMessage.addListener(onMessage);
  if (privacyAccepted.value) await checkConnection();
});

onBeforeUnmount(() => {
  if (!globalThis.chrome?.storage?.onChanged) return;
  chrome.storage.onChanged.removeListener(onStorageChanged);
  chrome.runtime.onMessage.removeListener(onMessage);
});
</script>

<template>
  <main class="shell">
    <header class="topbar">
      <div class="brand-mark" aria-hidden="true">
        <svg viewBox="0 0 32 32"><path d="M9 9h14M9 15h10M9 21h7" /><path d="m20 22 5-5 2 2-5 5-3 1 1-3Z" /></svg>
      </div>
      <div class="brand-copy">
        <h1>{{ t("appName") }}</h1>
        <p>{{ t("subtitle") }}</p>
      </div>
      <select v-model="uiLanguage" class="language-switch" :aria-label="t('language')" @change="saveLanguage">
        <option value="zh-CN">中</option>
        <option value="en">EN</option>
        <option value="vi">VI</option>
      </select>
      <span class="connection" :class="{ online: connected }">
        <i />{{ connected ? `@${pageHandle}` : t("disconnected") }}
      </span>
    </header>

    <section v-if="!showList" class="content">
      <div v-if="error" class="notice error-notice">{{ runtimeText(error) }}</div>
      <div v-else-if="!connected" class="notice">{{ t("openProfile") }}</div>

      <div class="field-group">
        <div class="section-heading">
          <label>{{ t("deleteType") }}</label>
          <span>{{ t("multiSelect") }}</span>
        </div>
        <div class="type-grid">
          <button
            v-for="option in typeOptions"
            :key="option.value"
            class="type-card"
            :class="{ selected: selectedTypes.includes(option.value) }"
            :disabled="isScanning || isDeleting"
            @click="toggleType(option.value)"
          >
            <span class="check">✓</span>
            <span><b>{{ option.label }}</b><small>{{ option.caption }}</small></span>
          </button>
        </div>
      </div>

      <div class="field-group">
        <div class="section-heading">
          <label>{{ t("keywordFilter") }}</label>
          <div class="match-mode" role="group" :aria-label="t('keywordMatchMode')">
            <button :class="{ active: keywordMode === 'any' }" :disabled="isScanning || isDeleting" @click="keywordMode = 'any'">{{ t("any") }}</button>
            <button :class="{ active: keywordMode === 'all' }" :disabled="isScanning || isDeleting" @click="keywordMode = 'all'">{{ t("all") }}</button>
          </div>
        </div>
        <div class="keyword-box" :class="{ disabled: isScanning || isDeleting }">
          <span v-for="keyword in keywords" :key="keyword" class="keyword-chip">
            {{ keyword }}<button :disabled="isScanning || isDeleting" :aria-label="t('removeKeyword', { keyword })" @click="removeKeyword(keyword)">×</button>
          </span>
          <input
            v-model="keywordDraft"
            :disabled="isScanning || isDeleting"
            :placeholder="t('keywordPlaceholder')"
            @keydown="handleKeywordKeydown"
            @blur="commitKeywords()"
          />
        </div>
        <p class="keyword-help">{{ t("keywordHelp") }}</p>
      </div>

      <div class="field-group compact-field">
        <div class="section-heading"><label>{{ t("whitelist") }}</label><span>{{ t("hitSkip") }}</span></div>
        <div class="keyword-box exclude-box" :class="{ disabled: isScanning || isDeleting }">
          <span v-for="keyword in excludeKeywords" :key="keyword" class="keyword-chip exclude-chip">
            {{ keyword }}<button :disabled="isScanning || isDeleting" :aria-label="t('removeWhitelist', { keyword })" @click="removeExcludeKeyword(keyword)">×</button>
          </span>
          <input
            v-model="excludeKeywordDraft"
            :disabled="isScanning || isDeleting"
            :placeholder="t('whitelistPlaceholder')"
            @keydown="handleExcludeKeydown"
            @blur="commitExcludeKeywords()"
          />
        </div>
        <p class="keyword-help">{{ t("whitelistHelp") }}</p>
      </div>

      <div class="field-group">
        <div class="section-heading"><label>{{ t("dateRange") }}</label><span>{{ t("inclusiveDates") }}</span></div>
        <div class="date-grid">
          <label><span>{{ t("startDate") }}</span><input v-model="startDate" type="date" :disabled="isScanning || isDeleting" /></label>
          <span class="date-arrow">→</span>
          <label><span>{{ t("endDate") }}</span><input v-model="endDate" type="date" :disabled="isScanning || isDeleting" /></label>
        </div>
      </div>

      <div class="archive-card">
        <div><b>{{ t("archiveTitle") }}</b><small>{{ t("archiveHelp") }}</small></div>
        <label class="archive-button" :class="{ disabled: isScanning || isDeleting || importingArchive }">
          {{ importingArchive ? t("reading") : t("chooseFile") }}
          <input type="file" accept=".zip,.js,.json,application/zip" :disabled="isScanning || isDeleting || importingArchive" @change="importArchive" />
        </label>
      </div>

      <button v-if="!isScanning" class="primary scan-button" :disabled="!connected || isDeleting" @click="startScan">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m21 21-4.3-4.3m2.3-5.2a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z" /></svg>
        {{ task.tweets.length ? t("rescan") : t("startScan") }}
      </button>
      <button v-else class="secondary scan-button" @click="stopScan">{{ t("stopScan") }}</button>

      <section v-if="task.status !== 'idle'" class="result-card">
        <div class="result-title">
          <div>
            <span class="eyebrow">{{ isScanning ? t("scanning") : isDeleting ? t("deleting") : t("scanResult") }}</span>
            <h2>{{ runtimeText(task.message) }}</h2>
          </div>
          <div v-if="isScanning" class="spinner" />
          <strong v-else>{{ task.tweets.length }}</strong>
        </div>
        <p v-if="task.filters.startDate || task.filters.endDate" class="filter-summary">
          {{ t("effectiveDate") }}：{{ task.filters.startDate || t("unlimited") }} ～ {{ task.filters.endDate || t("unlimited") }}
        </p>

        <div v-if="isDeleting || task.status === 'paused' || task.status === 'completed'" class="progress-wrap">
          <div class="progress-meta"><span>{{ t("deleteProgress") }}</span><b>{{ progress }}%</b></div>
          <div class="progress"><i :style="{ width: `${progress}%` }" /></div>
          <div class="progress-counts"><span>{{ t("success") }} {{ task.deletedCount }}</span><span>{{ t("failed") }} {{ task.failedCount }}</span><span>{{ t("pending") }} {{ pendingCount }}</span></div>
        </div>
        <p v-if="latestFailure" class="failure-summary">{{ t("recentFailure") }}：{{ runtimeText(latestFailure.error) }}</p>

        <div v-else class="stats">
          <div><span class="stat-dot reply" /><b>{{ typeCounts.reply }}</b><small>{{ t("reply") }}</small></div>
          <div><span class="stat-dot tweet" /><b>{{ typeCounts.tweet }}</b><small>{{ t("tweet") }}</small></div>
          <div><span class="stat-dot retweet" /><b>{{ typeCounts.retweet }}</b><small>{{ t("retweet") }}</small></div>
          <div><span class="stat-dot like" /><b>{{ typeCounts.like }}</b><small>{{ t("like") }}</small></div>
        </div>

        <div class="result-actions">
          <button class="text-button" :disabled="!task.tweets.length" @click="showList = true">{{ t("viewList") }}</button>
          <button class="text-button export-button" :disabled="!task.tweets.length" @click="downloadTaskExport('result')">{{ t("exportRecord") }}</button>
          <button v-if="task.status === 'deleting'" class="danger-outline" @click="pauseDelete">{{ t("pause") }}</button>
          <button v-else-if="task.status === 'paused'" class="primary compact" @click="resumeDelete">{{ t("resume") }}</button>
          <button
            v-else-if="task.status !== 'completed'"
            class="danger"
            :disabled="!pendingCount || isScanning"
            @click="showConfirm = true"
          >{{ t("startDelete") }}</button>
          <button v-else class="secondary compact" @click="resetTask">{{ t("done") }}</button>
        </div>
        <button v-if="!isDeleting" class="clear-record" @click="resetTask">{{ t("clearTask") }}</button>
      </section>

      <div class="privacy"><span>⌁</span><p><b>{{ t("localOnlyTitle") }}</b><br />{{ t("localOnlyHelp") }}</p></div>
    </section>

    <section v-else class="list-view">
      <div class="list-header">
        <button class="back" @click="showList = false">←</button>
        <div><h2>{{ t("pendingList") }}</h2><p>{{ t("totalItems", { count: task.tweets.length }) }}</p></div>
      </div>
      <div class="tweet-list">
        <article v-for="tweet in task.tweets" :key="tweet.id" class="tweet-row">
          <div class="tweet-meta">
            <span :class="['pill', tweet.type]">{{ t(tweet.type) }}</span>
            <span v-if="tweet.source === 'archive'" class="source-pill">{{ t("archive") }}</span>
            <time>{{ new Date(tweet.date).toLocaleString(dateLocale, { dateStyle: 'medium', timeStyle: 'short' }) }}</time>
            <span :class="['status', tweet.status]">{{ tweet.status === 'pending' ? t("pending") : tweet.status === 'deleted' ? t("completed") : t("failed") }}</span>
          </div>
          <p>{{ tweet.content }}</p>
          <small v-if="tweet.error">{{ runtimeText(tweet.error) }}</small>
        </article>
        <div v-if="!task.tweets.length" class="empty">{{ t("emptyResult") }}</div>
      </div>
    </section>

    <div v-if="showConfirm" class="modal-backdrop" @click.self="showConfirm = false">
      <section class="modal">
        <div class="warning-icon">!</div>
        <h2>{{ t("confirmDelete", { count: pendingCount }) }}</h2>
        <p>{{ t("deleteRisk") }}</p>
        <label class="backup-option">
          <input v-model="exportBackupBeforeDelete" type="checkbox" />
          <span><b>{{ t("exportBackup") }}</b><small>{{ t("backupHelp") }}</small></span>
        </label>
        <div class="modal-summary">
          <span>{{ t("reply") }} {{ pendingTypeCounts.reply }}</span><span>{{ t("tweet") }} {{ pendingTypeCounts.tweet }}</span><span>{{ t("retweet") }} {{ pendingTypeCounts.retweet }}</span><span>{{ t("like") }} {{ pendingTypeCounts.like }}</span>
        </div>
        <div class="modal-actions">
          <button class="secondary" @click="showConfirm = false">{{ t("cancel") }}</button>
          <button class="danger" @click="startDelete">{{ t("confirmStart") }}</button>
        </div>
      </section>
    </div>

    <div v-if="!privacyAccepted" class="modal-backdrop consent-backdrop">
      <section class="modal consent-modal">
        <select v-model="uiLanguage" class="consent-language" :aria-label="t('language')" @change="saveLanguage">
          <option value="zh-CN">中文</option>
          <option value="en">English</option>
          <option value="vi">Tiếng Việt</option>
        </select>
        <div class="privacy-icon">⌁</div>
        <span class="eyebrow">{{ t("firstUse") }}</span>
        <h2>{{ t("consentTitle") }}</h2>
        <p>{{ t("consentText") }}</p>
        <button class="policy-link" @click="openPrivacyPolicy">{{ t("privacyPolicy") }}</button>
        <button class="primary consent-button" @click="acceptPrivacyDisclosure">{{ t("consentButton") }}</button>
        <small>{{ t("unofficial") }}</small>
      </section>
    </div>
  </main>
</template>
