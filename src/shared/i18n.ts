export type UiLanguage = "zh-CN" | "en" | "vi";

type Variables = Record<string, string | number>;

const messages: Record<UiLanguage, Record<string, string>> = {
  "zh-CN": {
    language: "界面语言",
    appName: "X 帖子清理器",
    subtitle: "非官方 · 仅本地运行",
    disconnected: "未连接",
    openProfile: "请打开自己的 X 个人主页后再使用插件。",
    deleteType: "删除类型",
    multiSelect: "可多选",
    reply: "回复",
    tweet: "原创",
    retweet: "转发",
    like: "喜欢",
    keywordFilter: "关键词筛选",
    keywordMatchMode: "关键词匹配方式",
    any: "任意",
    all: "全部",
    keywordPlaceholder: "输入关键词，按回车添加",
    removeKeyword: "移除关键词 {keyword}",
    keywordHelp: "留空则不过滤；“任意”匹配其中一个，“全部”需同时包含。",
    whitelist: "保留白名单",
    hitSkip: "命中则跳过",
    whitelistPlaceholder: "输入要保留的关键词",
    removeWhitelist: "移除白名单 {keyword}",
    whitelistHelp: "包含任一白名单词的内容不会进入待删除列表。",
    dateRange: "时间范围",
    inclusiveDates: "包含首尾日期",
    startDate: "开始时间",
    endDate: "结束时间",
    archiveTitle: "导入 X 数据归档",
    archiveHelp: "本地读取 ZIP / tweets.js / like.js；喜欢按原帖发布时间筛选",
    reading: "读取中…",
    chooseFile: "选择文件",
    rescan: "重新扫描",
    startScan: "开始扫描",
    stopScan: "停止扫描",
    scanning: "扫描中",
    deleting: "删除中",
    scanResult: "扫描结果",
    effectiveDate: "生效日期",
    unlimited: "不限",
    deleteProgress: "删除进度",
    success: "成功",
    failed: "失败",
    pending: "待处理",
    recentFailure: "最近失败",
    viewList: "查看列表",
    exportRecord: "导出记录",
    pause: "暂停",
    resume: "继续",
    startDelete: "开始删除",
    done: "完成",
    clearTask: "清除本地任务记录",
    localOnlyTitle: "所有数据仅在本地处理",
    localOnlyHelp: "账号名、帖子内容和导入归档不会上传。",
    pendingList: "待处理列表",
    totalItems: "共 {count} 条内容",
    archive: "归档",
    completed: "已完成",
    emptyResult: "暂无扫描结果",
    confirmDelete: "确认删除 {count} 条内容？",
    deleteRisk: "该操作无法恢复。插件会每隔 2–5 秒处理一条；X 仍可能限制高频自动操作，限速不代表无风控风险。",
    exportBackup: "删除前导出 JSON 备份",
    backupHelp: "可用于事后核对原文，不能自动恢复帖子",
    cancel: "取消",
    confirmStart: "确认并开始",
    firstUse: "首次使用说明",
    consentTitle: "你的内容只在本地处理",
    consentText: "扫描或导入归档时会读取帖子 ID、日期、类型和文字，用于筛选及展示待删除列表。数据仅保存在本机 Chrome Storage，不会上传或交给第三方。",
    privacyPolicy: "查看完整隐私政策",
    consentButton: "了解并同意，继续使用",
    unofficial: "本扩展是非官方工具，与 X Corp. 无隶属或授权关系。",
    ready: "准备就绪"
  },
  en: {
    language: "Interface language",
    appName: "X Post Cleaner",
    subtitle: "Unofficial · Local only",
    disconnected: "Disconnected",
    openProfile: "Open your own X profile before using this extension.",
    deleteType: "Content type",
    multiSelect: "Select multiple",
    reply: "Replies",
    tweet: "Posts",
    retweet: "Reposts",
    like: "Likes",
    keywordFilter: "Keyword filter",
    keywordMatchMode: "Keyword match mode",
    any: "Any",
    all: "All",
    keywordPlaceholder: "Enter a keyword and press Enter",
    removeKeyword: "Remove keyword {keyword}",
    keywordHelp: "Leave blank to skip filtering. “Any” matches one keyword; “All” requires every keyword.",
    whitelist: "Keep list",
    hitSkip: "Skip matches",
    whitelistPlaceholder: "Enter a keyword to keep",
    removeWhitelist: "Remove keep keyword {keyword}",
    whitelistHelp: "Content containing any keep-list keyword will not be added for deletion.",
    dateRange: "Date range",
    inclusiveDates: "Start and end included",
    startDate: "Start date",
    endDate: "End date",
    archiveTitle: "Import X data archive",
    archiveHelp: "Reads ZIP / tweets.js / like.js locally; likes use the original post date",
    reading: "Reading…",
    chooseFile: "Choose file",
    rescan: "Scan again",
    startScan: "Start scan",
    stopScan: "Stop scan",
    scanning: "Scanning",
    deleting: "Deleting",
    scanResult: "Scan result",
    effectiveDate: "Active dates",
    unlimited: "No limit",
    deleteProgress: "Deletion progress",
    success: "Succeeded",
    failed: "Failed",
    pending: "Pending",
    recentFailure: "Latest failure",
    viewList: "View list",
    exportRecord: "Export log",
    pause: "Pause",
    resume: "Resume",
    startDelete: "Start deletion",
    done: "Done",
    clearTask: "Clear local task history",
    localOnlyTitle: "All data is processed locally",
    localOnlyHelp: "Your handle, post content and imported archive are never uploaded.",
    pendingList: "Pending items",
    totalItems: "{count} items",
    archive: "Archive",
    completed: "Completed",
    emptyResult: "No scan results",
    confirmDelete: "Delete {count} items?",
    deleteRisk: "This cannot be undone. The extension processes one item every 2–5 seconds. X may still restrict frequent automated actions; rate limiting does not remove account-control risk.",
    exportBackup: "Export a JSON backup first",
    backupHelp: "Useful for reviewing the original text later, but it cannot restore posts automatically",
    cancel: "Cancel",
    confirmStart: "Confirm and start",
    firstUse: "First-use notice",
    consentTitle: "Your content stays on this device",
    consentText: "Scanning or importing an archive reads post IDs, dates, types and text to filter and display pending items. Data is stored only in local Chrome Storage and is never uploaded or shared with third parties.",
    privacyPolicy: "View the full privacy policy",
    consentButton: "I understand and agree",
    unofficial: "This unofficial extension is not affiliated with or authorized by X Corp.",
    ready: "Ready"
  },
  vi: {
    language: "Ngôn ngữ giao diện",
    appName: "Trình dọn bài X",
    subtitle: "Không chính thức · Chỉ cục bộ",
    disconnected: "Chưa kết nối",
    openProfile: "Hãy mở trang hồ sơ X của chính bạn trước khi sử dụng tiện ích.",
    deleteType: "Loại nội dung",
    multiSelect: "Có thể chọn nhiều",
    reply: "Trả lời",
    tweet: "Bài đăng",
    retweet: "Đăng lại",
    like: "Đã thích",
    keywordFilter: "Lọc từ khóa",
    keywordMatchMode: "Cách khớp từ khóa",
    any: "Bất kỳ",
    all: "Tất cả",
    keywordPlaceholder: "Nhập từ khóa rồi nhấn Enter",
    removeKeyword: "Xóa từ khóa {keyword}",
    keywordHelp: "Để trống nếu không lọc. “Bất kỳ” khớp một từ; “Tất cả” yêu cầu đủ mọi từ.",
    whitelist: "Danh sách giữ lại",
    hitSkip: "Khớp sẽ bỏ qua",
    whitelistPlaceholder: "Nhập từ khóa cần giữ",
    removeWhitelist: "Xóa từ khóa giữ lại {keyword}",
    whitelistHelp: "Nội dung chứa bất kỳ từ khóa giữ lại nào sẽ không được đưa vào danh sách xóa.",
    dateRange: "Khoảng thời gian",
    inclusiveDates: "Bao gồm ngày đầu và cuối",
    startDate: "Ngày bắt đầu",
    endDate: "Ngày kết thúc",
    archiveTitle: "Nhập kho dữ liệu X",
    archiveHelp: "Đọc ZIP / tweets.js / like.js tại máy; lượt thích dùng ngày đăng bài gốc",
    reading: "Đang đọc…",
    chooseFile: "Chọn tệp",
    rescan: "Quét lại",
    startScan: "Bắt đầu quét",
    stopScan: "Dừng quét",
    scanning: "Đang quét",
    deleting: "Đang xóa",
    scanResult: "Kết quả quét",
    effectiveDate: "Ngày áp dụng",
    unlimited: "Không giới hạn",
    deleteProgress: "Tiến độ xóa",
    success: "Thành công",
    failed: "Thất bại",
    pending: "Đang chờ",
    recentFailure: "Lỗi gần nhất",
    viewList: "Xem danh sách",
    exportRecord: "Xuất nhật ký",
    pause: "Tạm dừng",
    resume: "Tiếp tục",
    startDelete: "Bắt đầu xóa",
    done: "Hoàn tất",
    clearTask: "Xóa lịch sử tác vụ cục bộ",
    localOnlyTitle: "Mọi dữ liệu chỉ được xử lý cục bộ",
    localOnlyHelp: "Tên tài khoản, nội dung bài và kho dữ liệu nhập vào không bao giờ được tải lên.",
    pendingList: "Danh sách chờ xử lý",
    totalItems: "Tổng cộng {count} mục",
    archive: "Kho dữ liệu",
    completed: "Đã hoàn tất",
    emptyResult: "Chưa có kết quả quét",
    confirmDelete: "Xóa {count} mục?",
    deleteRisk: "Thao tác này không thể hoàn tác. Tiện ích xử lý một mục mỗi 2–5 giây. X vẫn có thể giới hạn thao tác tự động thường xuyên; giới hạn tốc độ không loại bỏ rủi ro kiểm soát tài khoản.",
    exportBackup: "Xuất bản sao lưu JSON trước khi xóa",
    backupHelp: "Dùng để đối chiếu nội dung sau này, nhưng không thể tự động khôi phục bài đăng",
    cancel: "Hủy",
    confirmStart: "Xác nhận và bắt đầu",
    firstUse: "Thông báo lần đầu",
    consentTitle: "Nội dung của bạn chỉ ở trên thiết bị này",
    consentText: "Khi quét hoặc nhập kho dữ liệu, tiện ích đọc ID, ngày, loại và nội dung bài để lọc và hiển thị các mục chờ xóa. Dữ liệu chỉ được lưu trong Chrome Storage cục bộ, không được tải lên hay chia sẻ với bên thứ ba.",
    privacyPolicy: "Xem chính sách quyền riêng tư đầy đủ",
    consentButton: "Tôi hiểu và đồng ý",
    unofficial: "Tiện ích không chính thức này không liên kết hoặc được X Corp. ủy quyền.",
    ready: "Sẵn sàng"
  }
};

export function translate(language: UiLanguage, key: string, variables: Variables = {}) {
  const template = messages[language][key] ?? messages["zh-CN"][key] ?? key;
  return template.replace(/\{(\w+)\}/g, (_, name: string) => String(variables[name] ?? `{${name}}`));
}

const exactRuntimeMessages: Record<string, { en: string; vi: string }> = {
  "准备就绪": { en: "Ready", vi: "Sẵn sàng" },
  "扫描已停止": { en: "Scan stopped", vi: "Đã dừng quét" },
  "正在准备 X 时间线…": { en: "Preparing the X timeline…", vi: "Đang chuẩn bị dòng thời gian X…" },
  "正在返回回复时间线…": { en: "Returning to the replies timeline…", vi: "Đang quay lại dòng thời gian trả lời…" },
  "正在定位第一条内容…": { en: "Locating the first item…", vi: "Đang tìm mục đầu tiên…" },
  "扫描失败": { en: "Scan failed", vi: "Quét thất bại" },
  "删除任务失败": { en: "Deletion task failed", vi: "Tác vụ xóa thất bại" },
  "删除失败": { en: "Deletion failed", vi: "Xóa thất bại" },
  "任务已暂停": { en: "Task paused", vi: "Tác vụ đã tạm dừng" },
  "页面刷新使任务暂停，点击继续即可恢复": {
    en: "The page refresh paused the task. Click Resume to continue.",
    vi: "Trang đã tải lại nên tác vụ bị tạm dừng. Nhấn Tiếp tục để tiếp tục."
  },
  "请先打开自己的 X 个人主页": {
    en: "Open your own X profile first.",
    vi: "Hãy mở trang hồ sơ X của chính bạn trước."
  },
  "无法连接当前页面": {
    en: "Could not connect to the current page.",
    vi: "Không thể kết nối với trang hiện tại."
  },
  "请至少选择一种删除类型": {
    en: "Select at least one content type.",
    vi: "Hãy chọn ít nhất một loại nội dung."
  },
  "开始时间不能晚于结束时间": {
    en: "The start date cannot be later than the end date.",
    vi: "Ngày bắt đầu không được muộn hơn ngày kết thúc."
  },
  "无法开始扫描": { en: "Could not start the scan.", vi: "Không thể bắt đầu quét." },
  "无法开始删除": { en: "Could not start deletion.", vi: "Không thể bắt đầu xóa." },
  "无法继续任务": { en: "Could not resume the task.", vi: "Không thể tiếp tục tác vụ." },
  "无法读取 X 归档": { en: "Could not read the X archive.", vi: "Không thể đọc kho dữ liệu X." },
  "开发预览模式：完整功能请加载构建后的 Chrome 扩展": {
    en: "Development preview: load the built Chrome extension to use all features.",
    vi: "Bản xem trước phát triển: hãy tải tiện ích Chrome đã dựng để dùng đầy đủ tính năng."
  }
};

export function translateRuntimeText(text: string, language: UiLanguage) {
  if (!text || language === "zh-CN") return text;
  const exact = exactRuntimeMessages[text];
  if (exact) return exact[language];

  const itemCount = text.match(/^扫描完成：读取 (\d+) 条，匹配 (\d+) 条$/);
  if (itemCount) {
    return language === "en"
      ? `Scan complete: read ${itemCount[1]}, matched ${itemCount[2]}`
      : `Quét xong: đã đọc ${itemCount[1]}, khớp ${itemCount[2]}`;
  }
  const stoppedCount = text.match(/^扫描已停止：读取 (\d+) 条，匹配 (\d+) 条$/);
  if (stoppedCount) {
    return language === "en"
      ? `Scan stopped: read ${stoppedCount[1]}, matched ${stoppedCount[2]}`
      : `Đã dừng quét: đã đọc ${stoppedCount[1]}, khớp ${stoppedCount[2]}`;
  }
  const archiveCount = text.match(/^归档读取 (\d+) 条，匹配 (\d+) 条$/);
  if (archiveCount) {
    return language === "en"
      ? `Archive: read ${archiveCount[1]}, matched ${archiveCount[2]}`
      : `Kho dữ liệu: đã đọc ${archiveCount[1]}, khớp ${archiveCount[2]}`;
  }
  const openingTimeline = text.match(/^正在打开(回复|喜欢|帖子)时间线…$/);
  if (openingTimeline) {
    const labels = language === "en"
      ? { 回复: "replies", 喜欢: "likes", 帖子: "posts" }
      : { 回复: "trả lời", 喜欢: "đã thích", 帖子: "bài đăng" };
    return language === "en"
      ? `Opening the ${labels[openingTimeline[1] as keyof typeof labels]} timeline…`
      : `Đang mở dòng thời gian ${labels[openingTimeline[1] as keyof typeof labels]}…`;
  }
  const timelineProgress = text.match(/^(回复|喜欢|帖子)时间线：已扫描 (\d+) 条，符合条件 (\d+) 条$/);
  if (timelineProgress) {
    const labels = language === "en"
      ? { 回复: "Replies", 喜欢: "Likes", 帖子: "Posts" }
      : { 回复: "Trả lời", 喜欢: "Đã thích", 帖子: "Bài đăng" };
    return language === "en"
      ? `${labels[timelineProgress[1] as keyof typeof labels]} timeline: scanned ${timelineProgress[2]}, matched ${timelineProgress[3]}`
      : `Dòng thời gian ${labels[timelineProgress[1] as keyof typeof labels]}: đã quét ${timelineProgress[2]}, khớp ${timelineProgress[3]}`;
  }
  const replyCheck = text.match(/^回复时间线：已核对 (\d+) 条，符合条件 (\d+) 条$/);
  if (replyCheck) {
    return language === "en"
      ? `Replies timeline: checked ${replyCheck[1]}, matched ${replyCheck[2]}`
      : `Dòng thời gian trả lời: đã kiểm tra ${replyCheck[1]}, khớp ${replyCheck[2]}`;
  }
  const filteredBeforeDelete = text.match(/^删除前已排除 (\d+) 条不符合当前筛选条件的内容$/);
  if (filteredBeforeDelete) {
    return language === "en"
      ? `Excluded ${filteredBeforeDelete[1]} items that no longer match before deletion`
      : `Đã loại ${filteredBeforeDelete[1]} mục không còn khớp trước khi xóa`;
  }
  const openingItem = text.match(/^正在打开(回复|归档内容|帖子) (\d+)…$/);
  if (openingItem) {
    const label = language === "en"
      ? ({ 回复: "reply", 归档内容: "archive item", 帖子: "post" } as const)[openingItem[1] as "回复" | "归档内容" | "帖子"]
      : ({ 回复: "trả lời", 归档内容: "mục lưu trữ", 帖子: "bài đăng" } as const)[openingItem[1] as "回复" | "归档内容" | "帖子"];
    return language === "en" ? `Opening ${label} ${openingItem[2]}…` : `Đang mở ${label} ${openingItem[2]}…`;
  }
  const locatingItem = text.match(/^正在定位 (转发|推文) (\d+)$/);
  if (locatingItem) {
    const label = language === "en"
      ? (locatingItem[1] === "转发" ? "repost" : "post")
      : (locatingItem[1] === "转发" ? "bài đăng lại" : "bài đăng");
    return language === "en" ? `Locating ${label} ${locatingItem[2]}` : `Đang tìm ${label} ${locatingItem[2]}`;
  }
  const progressCount = text.match(/^已处理 (\d+) \/ (\d+) 条$/);
  if (progressCount) {
    return language === "en"
      ? `Processed ${progressCount[1]} / ${progressCount[2]}`
      : `Đã xử lý ${progressCount[1]} / ${progressCount[2]}`;
  }
  const completedCount = text.match(/^处理完成：成功 (\d+) 条，失败 (\d+) 条$/);
  if (completedCount) {
    return language === "en"
      ? `Complete: ${completedCount[1]} succeeded, ${completedCount[2]} failed`
      : `Hoàn tất: ${completedCount[1]} thành công, ${completedCount[2]} thất bại`;
  }
  const successOnly = text.match(/^处理完成：成功 (\d+) 条$/);
  if (successOnly) {
    return language === "en"
      ? `Complete: ${successOnly[1]} succeeded`
      : `Hoàn tất: ${successOnly[1]} thành công`;
  }
  const waiting = text.match(/^安全等待 (\d+) 秒…$/);
  if (waiting) {
    return language === "en" ? `Waiting ${waiting[1]} seconds…` : `Đang chờ an toàn ${waiting[1]} giây…`;
  }
  return text;
}
