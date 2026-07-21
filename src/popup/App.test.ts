import { createApp, nextTick } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App.vue";

const sentMessages: unknown[] = [];
let mountedApp: ReturnType<typeof createApp> | undefined;
let storedCleanerTask: unknown;
let storedUiLanguage: string | undefined;

beforeEach(() => {
  sentMessages.length = 0;
  storedCleanerTask = undefined;
  storedUiLanguage = undefined;
  document.body.innerHTML = '<div id="app"></div>';
  vi.stubGlobal("chrome", {
    storage: {
      local: {
        get: vi.fn(async (key: string | string[]) => {
          if (Array.isArray(key)) return { privacyAccepted: true, uiLanguage: storedUiLanguage };
          if (key === "privacyAccepted") return { privacyAccepted: true };
          if (key === "cleanerTask" && storedCleanerTask) return { cleanerTask: storedCleanerTask };
          return {};
        }),
        set: vi.fn(async () => undefined),
        remove: vi.fn(async () => undefined)
      },
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() }
    },
    runtime: {
      onMessage: { addListener: vi.fn(), removeListener: vi.fn() },
      getURL: (path: string) => `chrome-extension://test/${path}`
    },
    tabs: {
      query: vi.fn(async () => [{ id: 1, url: "https://x.com/alice" }]),
      sendMessage: vi.fn(async (_tabId: number, message: unknown) => {
        sentMessages.push(message);
        return { ok: true, profileHandle: "alice", workerBusy: false };
      }),
      create: vi.fn(async () => undefined)
    },
    scripting: { executeScript: vi.fn(async () => undefined) }
  });
});

afterEach(() => {
  mountedApp?.unmount();
  mountedApp = undefined;
  vi.unstubAllGlobals();
});

describe("popup keyword filtering", () => {
  it("defaults the date range to one calendar month ago through today", async () => {
    mountedApp = createApp(App);
    mountedApp.mount("#app");
    await new Promise((resolve) => setTimeout(resolve, 0));
    await nextTick();

    const dateInputs = [...document.querySelectorAll<HTMLInputElement>('input[type="date"]')];
    const now = new Date();
    const expectedStart = new Date(now);
    const originalDay = expectedStart.getDate();
    expectedStart.setDate(1);
    expectedStart.setMonth(expectedStart.getMonth() - 1);
    const targetMonthLastDay = new Date(expectedStart.getFullYear(), expectedStart.getMonth() + 1, 0).getDate();
    expectedStart.setDate(Math.min(originalDay, targetMonthLastDay));
    const localDate = (date: Date) => {
      const offset = date.getTimezoneOffset() * 60_000;
      return new Date(date.getTime() - offset).toISOString().slice(0, 10);
    };
    expect(dateInputs[0]?.value).toBe(localDate(expectedStart));
    expect(dateInputs[1]?.value).toBe(localDate(now));
  });

  it("restores English and saves a newly selected language locally", async () => {
    storedUiLanguage = "en";
    mountedApp = createApp(App);
    mountedApp.mount("#app");
    await new Promise((resolve) => setTimeout(resolve, 0));
    await nextTick();

    expect(document.querySelector(".brand-copy h1")?.textContent).toBe("X Post Cleaner");
    const select = document.querySelector<HTMLSelectElement>(".language-switch")!;
    select.value = "vi";
    select.dispatchEvent(new Event("change", { bubbles: true }));
    await nextTick();
    expect(document.querySelector(".brand-copy h1")?.textContent).toBe("Trình dọn bài X");
    expect(chrome.storage.local.set).toHaveBeenCalledWith({ uiLanguage: "vi" });
  });

  it("turns entered text into a keyword and sends it with the scan request", async () => {
    mountedApp = createApp(App);
    mountedApp.mount("#app");
    await new Promise((resolve) => setTimeout(resolve, 0));
    await nextTick();

    const input = document.querySelector<HTMLInputElement>('input[placeholder="输入关键词，按回车添加"]');
    expect(input).not.toBeNull();
    input!.value = "Chrome";
    input!.dispatchEvent(new Event("input", { bubbles: true }));
    input!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    await nextTick();

    expect(document.querySelector(".keyword-chip")?.textContent).toContain("Chrome");
    document.querySelector<HTMLButtonElement>(".scan-button")!.click();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(sentMessages).toContainEqual({
      type: "START_SCAN",
      filters: {
        types: ["reply"],
        startDate: expect.any(String),
        endDate: expect.any(String),
        keywords: ["Chrome"],
        keywordMode: "any",
        excludeKeywords: []
      }
    });
  });

  it("leaves the pre-delete JSON backup option unchecked by default", async () => {
    storedCleanerTask = {
      version: 1,
      status: "scanned",
      profileHandle: "alice",
      filters: {
        types: ["tweet"], startDate: "", endDate: "", keywords: [], keywordMode: "any", excludeKeywords: []
      },
      tweets: [{
        id: "100",
        date: "2026-07-18T01:00:00.000Z",
        type: "tweet",
        content: "test",
        url: "https://x.com/alice/status/100",
        status: "pending"
      }],
      scannedCount: 1,
      deletedCount: 0,
      failedCount: 0,
      message: "扫描完成",
      updatedAt: "2026-07-18T01:00:00.000Z"
    };

    mountedApp = createApp(App);
    mountedApp.mount("#app");
    await new Promise((resolve) => setTimeout(resolve, 0));
    await nextTick();

    const startButton = [...document.querySelectorAll<HTMLButtonElement>("button")]
      .find((button) => button.textContent?.trim() === "开始删除");
    expect(startButton).toBeDefined();
    startButton!.click();
    await nextTick();

    const backupCheckbox = document.querySelector<HTMLInputElement>('.backup-option input[type="checkbox"]');
    expect(backupCheckbox).not.toBeNull();
    expect(backupCheckbox!.checked).toBe(false);
  });
});
