<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import type {
  CleanerFilters,
  CleanerRequest,
  CleanerResponse,
  CleanerTask,
  ProgressMessage,
  TweetType
} from "../shared/types";

function createEmptyTask(): CleanerTask {
  return {
    version: 1,
    status: "idle",
    profileHandle: "",
    filters: { types: ["reply"], startDate: "", endDate: "" },
    tweets: [],
    scannedCount: 0,
    deletedCount: 0,
    failedCount: 0,
    message: "准备就绪",
    updatedAt: new Date().toISOString()
  };
}

async function getStoredTask(): Promise<CleanerTask> {
  const result = await chrome.storage.local.get("cleanerTask");
  return (result.cleanerTask as CleanerTask | undefined) ?? createEmptyTask();
}

const today = new Date();
const yearAgo = new Date(today);
yearAgo.setFullYear(today.getFullYear() - 1);

const toLocalDate = (date: Date) => {
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
};

const task = ref<CleanerTask>(createEmptyTask());
const selectedTypes = ref<TweetType[]>(["reply"]);
const startDate = ref(toLocalDate(yearAgo));
const endDate = ref(toLocalDate(today));
const connected = ref(false);
const pageHandle = ref("");
const error = ref("");
const showList = ref(false);
const showConfirm = ref(false);
const privacyAccepted = ref(true);

const isScanning = computed(() => task.value.status === "scanning");
const isDeleting = computed(() => task.value.status === "deleting");
const pendingCount = computed(() => task.value.tweets.filter((tweet) => tweet.status === "pending").length);
const progress = computed(() => {
  if (!task.value.tweets.length) return 0;
  return Math.round(((task.value.deletedCount + task.value.failedCount) / task.value.tweets.length) * 100);
});
const typeCounts = computed(() => ({
  reply: task.value.tweets.filter((tweet) => tweet.type === "reply").length,
  tweet: task.value.tweets.filter((tweet) => tweet.type === "tweet").length,
  retweet: task.value.tweets.filter((tweet) => tweet.type === "retweet").length
}));
const pendingTypeCounts = computed(() => ({
  reply: task.value.tweets.filter((tweet) => tweet.type === "reply" && tweet.status === "pending").length,
  tweet: task.value.tweets.filter((tweet) => tweet.type === "tweet" && tweet.status === "pending").length,
  retweet: task.value.tweets.filter((tweet) => tweet.type === "retweet" && tweet.status === "pending").length
}));

const typeOptions: { value: TweetType; label: string; caption: string }[] = [
  { value: "reply", label: "回复", caption: "Reply" },
  { value: "tweet", label: "原创", caption: "Tweet" },
  { value: "retweet", label: "转发", caption: "Retweet" }
];

function toggleType(value: TweetType) {
  selectedTypes.value = selectedTypes.value.includes(value)
    ? selectedTypes.value.filter((type) => type !== value)
    : [...selectedTypes.value, value];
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
  if (!selectedTypes.value.length) {
    error.value = "请至少选择一种删除类型";
    return;
  }
  if (startDate.value && endDate.value && startDate.value > endDate.value) {
    error.value = "开始时间不能晚于结束时间";
    return;
  }

  const filters: CleanerFilters = {
    types: [...selectedTypes.value],
    startDate: startDate.value,
    endDate: endDate.value
  };
  try {
    const response = await sendToPage({ type: "START_SCAN", filters });
    if (!response.ok) throw new Error(response.error ?? "无法开始扫描");
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : "无法开始扫描";
  }
}

async function stopScan() {
  await sendToPage({ type: "STOP_SCAN" });
}

async function startDelete() {
  showConfirm.value = false;
  try {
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
  const [storedTask, privacyState] = await Promise.all([
    getStoredTask(),
    chrome.storage.local.get("privacyAccepted")
  ]);
  task.value = storedTask;
  privacyAccepted.value = privacyState.privacyAccepted === true;
  if (task.value.filters.startDate) startDate.value = task.value.filters.startDate;
  if (task.value.filters.endDate) endDate.value = task.value.filters.endDate;
  if (task.value.filters.types.length) selectedTypes.value = [...task.value.filters.types];
  chrome.storage.onChanged.addListener(onStorageChanged);
  chrome.runtime.onMessage.addListener(onMessage);
  if (privacyAccepted.value) await checkConnection();
});

onBeforeUnmount(() => {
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
        <h1>Tweet Cleaner for X</h1>
        <p>Unofficial · Local-only</p>
      </div>
      <span class="connection" :class="{ online: connected }">
        <i />{{ connected ? `@${pageHandle}` : "未连接" }}
      </span>
    </header>

    <section v-if="!showList" class="content">
      <div v-if="error" class="notice error-notice">{{ error }}</div>
      <div v-else-if="!connected" class="notice">请打开自己的 X 个人主页后再使用插件。</div>

      <div class="field-group">
        <div class="section-heading">
          <label>删除类型</label>
          <span>可多选</span>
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
        <div class="section-heading"><label>时间范围</label><span>包含首尾日期</span></div>
        <div class="date-grid">
          <label><span>开始时间</span><input v-model="startDate" type="date" :disabled="isScanning || isDeleting" /></label>
          <span class="date-arrow">→</span>
          <label><span>结束时间</span><input v-model="endDate" type="date" :disabled="isScanning || isDeleting" /></label>
        </div>
      </div>

      <button v-if="!isScanning" class="primary scan-button" :disabled="!connected || isDeleting" @click="startScan">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m21 21-4.3-4.3m2.3-5.2a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z" /></svg>
        {{ task.tweets.length ? "重新扫描" : "开始扫描" }}
      </button>
      <button v-else class="secondary scan-button" @click="stopScan">停止扫描</button>

      <section v-if="task.status !== 'idle'" class="result-card">
        <div class="result-title">
          <div>
            <span class="eyebrow">{{ isScanning ? "SCANNING" : isDeleting ? "DELETING" : "SCAN RESULT" }}</span>
            <h2>{{ task.message }}</h2>
          </div>
          <div v-if="isScanning" class="spinner" />
          <strong v-else>{{ task.tweets.length }}</strong>
        </div>

        <div v-if="isDeleting || task.status === 'paused' || task.status === 'completed'" class="progress-wrap">
          <div class="progress-meta"><span>删除进度</span><b>{{ progress }}%</b></div>
          <div class="progress"><i :style="{ width: `${progress}%` }" /></div>
          <div class="progress-counts"><span>成功 {{ task.deletedCount }}</span><span>失败 {{ task.failedCount }}</span><span>待处理 {{ pendingCount }}</span></div>
        </div>

        <div v-else class="stats">
          <div><span class="stat-dot reply" /><b>{{ typeCounts.reply }}</b><small>回复</small></div>
          <div><span class="stat-dot tweet" /><b>{{ typeCounts.tweet }}</b><small>原创</small></div>
          <div><span class="stat-dot retweet" /><b>{{ typeCounts.retweet }}</b><small>转发</small></div>
        </div>

        <div class="result-actions">
          <button class="text-button" :disabled="!task.tweets.length" @click="showList = true">查看列表</button>
          <button v-if="task.status === 'deleting'" class="danger-outline" @click="pauseDelete">暂停</button>
          <button v-else-if="task.status === 'paused'" class="primary compact" @click="resumeDelete">继续</button>
          <button
            v-else-if="task.status !== 'completed'"
            class="danger"
            :disabled="!pendingCount || isScanning"
            @click="showConfirm = true"
          >开始删除</button>
          <button v-else class="secondary compact" @click="resetTask">完成</button>
        </div>
        <button v-if="!isDeleting" class="clear-record" @click="resetTask">清除本地任务记录</button>
      </section>

      <div class="privacy"><span>⌁</span><p><b>所有数据仅保存在本地</b><br />账号名和帖子内容不会上传。</p></div>
    </section>

    <section v-else class="list-view">
      <div class="list-header">
        <button class="back" @click="showList = false">←</button>
        <div><h2>待处理列表</h2><p>共 {{ task.tweets.length }} 条内容</p></div>
      </div>
      <div class="tweet-list">
        <article v-for="tweet in task.tweets" :key="tweet.id" class="tweet-row">
          <div class="tweet-meta">
            <span :class="['pill', tweet.type]">{{ tweet.type === 'reply' ? '回复' : tweet.type === 'tweet' ? '原创' : '转发' }}</span>
            <time>{{ new Date(tweet.date).toLocaleString('zh-CN', { dateStyle: 'medium', timeStyle: 'short' }) }}</time>
            <span :class="['status', tweet.status]">{{ tweet.status === 'pending' ? '待处理' : tweet.status === 'deleted' ? '已完成' : '失败' }}</span>
          </div>
          <p>{{ tweet.content }}</p>
          <small v-if="tweet.error">{{ tweet.error }}</small>
        </article>
        <div v-if="!task.tweets.length" class="empty">暂无扫描结果</div>
      </div>
    </section>

    <div v-if="showConfirm" class="modal-backdrop" @click.self="showConfirm = false">
      <section class="modal">
        <div class="warning-icon">!</div>
        <h2>确认删除 {{ pendingCount }} 条内容？</h2>
        <p>该操作无法恢复。插件会每隔 2–5 秒处理一条，你可以随时暂停。</p>
        <div class="modal-summary">
          <span>回复 {{ pendingTypeCounts.reply }}</span><span>原创 {{ pendingTypeCounts.tweet }}</span><span>转发 {{ pendingTypeCounts.retweet }}</span>
        </div>
        <div class="modal-actions">
          <button class="secondary" @click="showConfirm = false">取消</button>
          <button class="danger" @click="startDelete">确认并开始</button>
        </div>
      </section>
    </div>

    <div v-if="!privacyAccepted" class="modal-backdrop consent-backdrop">
      <section class="modal consent-modal">
        <div class="privacy-icon">⌁</div>
        <span class="eyebrow">首次使用说明</span>
        <h2>你的内容只在本地处理</h2>
        <p>扫描时会读取你自己主页上的帖子 ID、日期、类型和文字，用于筛选及展示待删除列表。数据仅保存在本机 Chrome Storage，不会上传或交给第三方。</p>
        <button class="policy-link" @click="openPrivacyPolicy">查看完整隐私政策</button>
        <button class="primary consent-button" @click="acceptPrivacyDisclosure">了解并同意，继续使用</button>
        <small>本扩展是非官方工具，与 X Corp. 无隶属或授权关系。</small>
      </section>
    </div>
  </main>
</template>
