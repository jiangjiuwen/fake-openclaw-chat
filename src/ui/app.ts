import React, { useEffect, useMemo, useRef, useState } from "react";
import { i18n, I18nController, isSupportedLocale } from "../i18n/index.ts";
import {
  handleChannelConfigReload as handleChannelConfigReloadInternal,
  handleChannelConfigSave as handleChannelConfigSaveInternal,
  handleNostrProfileCancel as handleNostrProfileCancelInternal,
  handleNostrProfileEdit as handleNostrProfileEditInternal,
  handleNostrProfileFieldChange as handleNostrProfileFieldChangeInternal,
  handleNostrProfileImport as handleNostrProfileImportInternal,
  handleNostrProfileSave as handleNostrProfileSaveInternal,
  handleNostrProfileToggleAdvanced as handleNostrProfileToggleAdvancedInternal,
  handleWhatsAppLogout as handleWhatsAppLogoutInternal,
  handleWhatsAppStart as handleWhatsAppStartInternal,
  handleWhatsAppWait as handleWhatsAppWaitInternal,
} from "./app-channels.ts";
import {
  handleAbortChat as handleAbortChatInternal,
  handleSendChat as handleSendChatInternal,
  removeQueuedMessage as removeQueuedMessageInternal,
} from "./app-chat.ts";
import { DEFAULT_CRON_FORM, DEFAULT_LOG_LEVEL_FILTERS } from "./app-defaults.ts";
import type { EventLogEntry } from "./app-events.ts";
import { connectGateway as connectGatewayInternal } from "./app-gateway.ts";
import {
  handleConnected,
  handleDisconnected,
  handleFirstUpdated,
  handleUpdated,
} from "./app-lifecycle.ts";
import { AppShell } from "./app-render.tsx";
import {
  exportLogs as exportLogsInternal,
  handleChatScroll as handleChatScrollInternal,
  handleLogsScroll as handleLogsScrollInternal,
  resetChatScroll as resetChatScrollInternal,
  scheduleChatScroll as scheduleChatScrollInternal,
} from "./app-scroll.ts";
import {
  applySettings as applySettingsInternal,
  loadCron as loadCronInternal,
  loadOverview as loadOverviewInternal,
  setTab as setTabInternal,
  onPopState as onPopStateInternal,
} from "./app-settings.ts";
import {
  resetToolStream as resetToolStreamInternal,
  type ToolStreamEntry,
  type CompactionStatus,
  type FallbackStatus,
} from "./app-tool-stream.ts";
import type { AppViewState } from "./app-view-state.ts";
import { normalizeAssistantIdentity } from "./assistant-identity.ts";
import { loadAssistantIdentity as loadAssistantIdentityInternal } from "./controllers/assistant-identity.ts";
import {
  applyConfig,
  loadConfig,
  loadConfigSchema,
  runUpdate,
  saveConfig,
  updateConfigFormValue,
} from "./controllers/config.ts";
import {
  addCronJob,
  loadCronRuns,
  removeCronJob,
  runCronJob,
  toggleCronJob,
} from "./controllers/cron.ts";
import { callDebugMethod, loadDebug } from "./controllers/debug.ts";
import type { DevicePairingList } from "./controllers/devices.ts";
import type { ExecApprovalRequest } from "./controllers/exec-approval.ts";
import type { ExecApprovalsFile, ExecApprovalsSnapshot } from "./controllers/exec-approvals.ts";
import { loadLogs } from "./controllers/logs.ts";
import { loadNodes } from "./controllers/nodes.ts";
import { loadPresence } from "./controllers/presence.ts";
import { loadSessions, patchSession } from "./controllers/sessions.ts";
import {
  installSkill,
  loadSkills,
  saveSkillApiKey,
  updateSkillEdit,
  updateSkillEnabled,
  type SkillMessage,
} from "./controllers/skills.ts";
import { cloneConfigObject, setPathValue, serializeConfigForm } from "./controllers/config/form-utils.ts";
import type { GatewayBrowserClient, GatewayHelloOk } from "./gateway.ts";
import type { Tab } from "./navigation.ts";
import { loadSettings, type UiSettings } from "./storage.ts";
import type {
  AgentsListResult,
  AgentsFilesListResult,
  AgentIdentityResult,
  ConfigSnapshot,
  ConfigUiHints,
  CronJob,
  CronRunLogEntry,
  CronStatus,
  HealthSnapshot,
  LogEntry,
  LogLevel,
  PresenceEntry,
  ChannelsStatusSnapshot,
  SessionsListResult,
  SkillStatusReport,
  StatusSummary,
  NostrProfile,
  NostrProfileFormState,
} from "./types.ts";
import { type ChatAttachment, type ChatQueueItem, type CronFormState } from "./ui-types.ts";
import { generateUUID } from "./uuid.ts";

declare global {
  interface Window {
    __OPENCLAW_CONTROL_UI_BASE_PATH__?: string;
  }
}

const bootAssistantIdentity = normalizeAssistantIdentity({});

function parsePath(path: string): Array<string | number> {
  const trimmed = path.trim();
  if (!trimmed) {
    return [];
  }
  const result: Array<string | number> = [];
  const matcher = /([^[.\]]+)|\[(\d+)\]/g;
  let match: RegExpExecArray | null = matcher.exec(trimmed);
  while (match) {
    if (match[1]) {
      result.push(match[1]);
    } else if (match[2]) {
      result.push(Number(match[2]));
    }
    match = matcher.exec(trimmed);
  }
  return result;
}

function resolveOnboardingMode(): boolean {
  if (!window.location.search) {
    return false;
  }
  const params = new URLSearchParams(window.location.search);
  const raw = params.get("onboarding");
  if (!raw) {
    return false;
  }
  const normalized = raw.trim().toLowerCase();
  return normalized === "1" || normalized === "true" || normalized === "yes" || normalized === "on";
}

type AppHost = AppViewState & {
  clientInstanceId: string;
  settings: UiSettings;
  password: string;
  tab: Tab;
  onboarding: boolean;
  connected: boolean;
  hello: GatewayHelloOk | null;
  lastError: string | null;
  lastErrorCode: string | null;
  eventLog: EventLogEntry[];
  eventLogBuffer: EventLogEntry[];
  toolStreamSyncTimer: number | null;
  sidebarCloseTimer: number | null;
  assistantName: string;
  assistantAvatar: string | null;
  assistantAgentId: string | null;
  sessionKey: string;
  chatLoading: boolean;
  chatSending: boolean;
  chatMessage: string;
  chatMessages: unknown[];
  chatToolMessages: unknown[];
  chatStream: string | null;
  chatStreamStartedAt: number | null;
  chatRunId: string | null;
  compactionStatus: CompactionStatus | null;
  fallbackStatus: FallbackStatus | null;
  chatAvatarUrl: string | null;
  chatThinkingLevel: string | null;
  chatQueue: ChatQueueItem[];
  chatAttachments: ChatAttachment[];
  chatManualRefreshInFlight: boolean;
  sidebarOpen: boolean;
  sidebarContent: string | null;
  sidebarError: string | null;
  splitRatio: number;
  nodesLoading: boolean;
  nodes: Array<Record<string, unknown>>;
  devicesLoading: boolean;
  devicesError: string | null;
  devicesList: DevicePairingList | null;
  execApprovalsLoading: boolean;
  execApprovalsSaving: boolean;
  execApprovalsDirty: boolean;
  execApprovalsSnapshot: ExecApprovalsSnapshot | null;
  execApprovalsForm: ExecApprovalsFile | null;
  execApprovalsSelectedAgent: string | null;
  execApprovalsTarget: "gateway" | "node";
  execApprovalsTargetNodeId: string | null;
  execApprovalQueue: ExecApprovalRequest[];
  execApprovalBusy: boolean;
  execApprovalError: string | null;
  pendingGatewayUrl: string | null;
  configLoading: boolean;
  configRaw: string;
  configRawOriginal: string;
  configValid: boolean | null;
  configIssues: unknown[];
  configSaving: boolean;
  configApplying: boolean;
  updateRunning: boolean;
  applySessionKey: string;
  configSnapshot: ConfigSnapshot | null;
  configSchema: unknown;
  configSchemaVersion: string | null;
  configSchemaLoading: boolean;
  configUiHints: ConfigUiHints;
  configForm: Record<string, unknown> | null;
  configFormOriginal: Record<string, unknown> | null;
  configFormDirty: boolean;
  configFormMode: "form" | "raw";
  configSearchQuery: string;
  configActiveSection: string | null;
  configActiveSubsection: string | null;
  channelsLoading: boolean;
  channelsSnapshot: ChannelsStatusSnapshot | null;
  channelsError: string | null;
  channelsLastSuccess: number | null;
  whatsappLoginMessage: string | null;
  whatsappLoginQrDataUrl: string | null;
  whatsappLoginConnected: boolean | null;
  whatsappBusy: boolean;
  nostrProfileFormState: NostrProfileFormState | null;
  nostrProfileAccountId: string | null;
  presenceLoading: boolean;
  presenceEntries: PresenceEntry[];
  presenceError: string | null;
  presenceStatus: string | null;
  agentsLoading: boolean;
  agentsList: AgentsListResult | null;
  agentsError: string | null;
  agentsSelectedId: string | null;
  agentsPanel: "overview" | "files" | "tools" | "skills" | "channels" | "cron";
  agentFilesLoading: boolean;
  agentFilesError: string | null;
  agentFilesList: AgentsFilesListResult | null;
  agentFileContents: Record<string, string>;
  agentFileDrafts: Record<string, string>;
  agentFileActive: string | null;
  agentFileSaving: boolean;
  agentIdentityLoading: boolean;
  agentIdentityError: string | null;
  agentIdentityById: Record<string, AgentIdentityResult>;
  agentSkillsLoading: boolean;
  agentSkillsError: string | null;
  agentSkillsReport: SkillStatusReport | null;
  agentSkillsAgentId: string | null;
  sessionsLoading: boolean;
  sessionsResult: SessionsListResult | null;
  sessionsError: string | null;
  sessionsFilterActive: string;
  sessionsFilterLimit: string;
  sessionsIncludeGlobal: boolean;
  sessionsIncludeUnknown: boolean;
  usageLoading: boolean;
  usageResult: import("./types.js").SessionsUsageResult | null;
  usageCostSummary: import("./types.js").CostUsageSummary | null;
  usageError: string | null;
  usageStartDate: string;
  usageEndDate: string;
  usageSelectedSessions: string[];
  usageSelectedDays: string[];
  usageSelectedHours: number[];
  usageChartMode: "tokens" | "cost";
  usageDailyChartMode: "total" | "by-type";
  usageTimeSeriesMode: "cumulative" | "per-turn";
  usageTimeSeriesBreakdownMode: "total" | "by-type";
  usageTimeSeries: import("./types.js").SessionUsageTimeSeries | null;
  usageTimeSeriesLoading: boolean;
  usageTimeSeriesCursorStart: number | null;
  usageTimeSeriesCursorEnd: number | null;
  usageSessionLogs: import("./types.js").SessionLogEntry[] | null;
  usageSessionLogsLoading: boolean;
  usageSessionLogsExpanded: boolean;
  usageQuery: string;
  usageQueryDraft: string;
  usageSessionSort: "tokens" | "cost" | "recent" | "messages" | "errors";
  usageSessionSortDir: "desc" | "asc";
  usageRecentSessions: string[];
  usageTimeZone: "local" | "utc";
  usageContextExpanded: boolean;
  usageHeaderPinned: boolean;
  usageSessionsTab: "all" | "recent";
  usageVisibleColumns: string[];
  usageLogFilterRoles: import("./types.js").SessionLogRole[];
  usageLogFilterTools: string[];
  usageLogFilterHasTools: boolean;
  usageLogFilterQuery: string;
  usageQueryDebounceTimer: number | null;
  cronLoading: boolean;
  cronJobs: CronJob[];
  cronStatus: CronStatus | null;
  cronError: string | null;
  cronForm: CronFormState;
  cronRunsJobId: string | null;
  cronRuns: CronRunLogEntry[];
  cronBusy: boolean;
  updateAvailable: import("./types.js").UpdateAvailable | null;
  skillsLoading: boolean;
  skillsReport: SkillStatusReport | null;
  skillsError: string | null;
  skillsFilter: string;
  skillEdits: Record<string, string>;
  skillsBusyKey: string | null;
  skillMessages: Record<string, SkillMessage>;
  debugLoading: boolean;
  debugStatus: StatusSummary | null;
  debugHealth: HealthSnapshot | null;
  debugModels: unknown[];
  debugHeartbeat: unknown;
  debugCallMethod: string;
  debugCallParams: string;
  debugCallResult: string | null;
  debugCallError: string | null;
  logsLoading: boolean;
  logsError: string | null;
  logsFile: string | null;
  logsEntries: LogEntry[];
  logsFilterText: string;
  logsLevelFilters: Record<LogLevel, boolean>;
  logsAutoFollow: boolean;
  logsTruncated: boolean;
  logsCursor: number | null;
  logsLastFetchAt: number | null;
  logsLimit: number;
  logsMaxBytes: number;
  logsAtBottom: boolean;
  client: GatewayBrowserClient | null;
  chatScrollFrame: number | null;
  chatScrollTimeout: number | null;
  chatHasAutoScrolled: boolean;
  chatUserNearBottom: boolean;
  chatNewMessagesBelow: boolean;
  nodesPollInterval: number | null;
  logsPollInterval: number | null;
  debugPollInterval: number | null;
  logsScrollFrame: number | null;
  toolStreamById: Map<string, ToolStreamEntry>;
  toolStreamOrder: string[];
  refreshSessionsAfterChat: Set<string>;
  basePath: string;
  popStateHandler: () => void;
  topbarObserver: ResizeObserver | null;
  updateComplete: Promise<unknown>;
  querySelector: (selectors: string) => Element | null;
  style: CSSStyleDeclaration;
  connect: () => void;
  handleChatScroll: (event: Event) => void;
  handleLogsScroll: (event: Event) => void;
  exportLogs: (lines: string[], label: string) => void;
  resetToolStream: () => void;
  resetChatScroll: () => void;
  scrollToBottom: (opts?: { smooth?: boolean }) => void;
  loadAssistantIdentity: () => Promise<void>;
  applySettings: (next: UiSettings) => void;
  setTab: (next: Tab) => void;
  loadOverview: () => Promise<void>;
  loadCron: () => Promise<void>;
  handleAbortChat: () => Promise<void>;
  removeQueuedMessage: (id: string) => void;
  handleSendChat: (
    messageOverride?: string,
    opts?: Parameters<typeof handleSendChatInternal>[2],
  ) => Promise<void>;
  handleWhatsAppStart: (force: boolean) => Promise<void>;
  handleWhatsAppWait: () => Promise<void>;
  handleWhatsAppLogout: () => Promise<void>;
  handleChannelConfigSave: () => Promise<void>;
  handleChannelConfigReload: () => Promise<void>;
  handleNostrProfileEdit: (accountId: string, profile: NostrProfile | null) => void;
  handleNostrProfileCancel: () => void;
  handleNostrProfileFieldChange: (field: keyof NostrProfile, value: string) => void;
  handleNostrProfileSave: () => Promise<void>;
  handleNostrProfileImport: () => Promise<void>;
  handleNostrProfileToggleAdvanced: () => void;
  handleExecApprovalDecision: (decision: "allow-once" | "allow-always" | "deny") => Promise<void>;
  handleGatewayUrlConfirm: () => void;
  handleGatewayUrlCancel: () => void;
  handleOpenSidebar: (content: string) => void;
  handleCloseSidebar: () => void;
  handleSplitRatioChange: (ratio: number) => void;
};

function createHost(
  notify: () => void,
  rootRef: React.MutableRefObject<HTMLDivElement | null>,
): AppHost {
  const settings = loadSettings();
  if (isSupportedLocale(settings.locale)) {
    void i18n.setLocale(settings.locale);
  }
  const today = new Date();
  const todayString = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const host = {
    clientInstanceId: generateUUID(),
    settings,
    password: "",
    tab: "chat",
    onboarding: resolveOnboardingMode(),
    connected: false,
    hello: null,
    lastError: null,
    lastErrorCode: null,
    eventLog: [],
    eventLogBuffer: [],
    toolStreamSyncTimer: null,
    sidebarCloseTimer: null,
    assistantName: bootAssistantIdentity.name,
    assistantAvatar: bootAssistantIdentity.avatar,
    assistantAgentId: bootAssistantIdentity.agentId ?? null,
    sessionKey: settings.sessionKey,
    chatLoading: false,
    chatSending: false,
    chatMessage: "",
    chatMessages: [],
    chatToolMessages: [],
    chatStream: null,
    chatStreamStartedAt: null,
    chatRunId: null,
    compactionStatus: null,
    fallbackStatus: null,
    chatAvatarUrl: null,
    chatThinkingLevel: null,
    chatQueue: [],
    chatAttachments: [],
    chatManualRefreshInFlight: false,
    sidebarOpen: false,
    sidebarContent: null,
    sidebarError: null,
    splitRatio: settings.splitRatio,
    nodesLoading: false,
    nodes: [],
    devicesLoading: false,
    devicesError: null,
    devicesList: null,
    execApprovalsLoading: false,
    execApprovalsSaving: false,
    execApprovalsDirty: false,
    execApprovalsSnapshot: null,
    execApprovalsForm: null,
    execApprovalsSelectedAgent: null,
    execApprovalsTarget: "gateway",
    execApprovalsTargetNodeId: null,
    execApprovalQueue: [],
    execApprovalBusy: false,
    execApprovalError: null,
    pendingGatewayUrl: null,
    configLoading: false,
    configRaw: "{\n}\n",
    configRawOriginal: "",
    configValid: null,
    configIssues: [],
    configSaving: false,
    configApplying: false,
    updateRunning: false,
    applySessionKey: settings.lastActiveSessionKey,
    configSnapshot: null,
    configSchema: null,
    configSchemaVersion: null,
    configSchemaLoading: false,
    configUiHints: {},
    configForm: null,
    configFormOriginal: null,
    configFormDirty: false,
    configFormMode: "form",
    configSearchQuery: "",
    configActiveSection: null,
    configActiveSubsection: null,
    channelsLoading: false,
    channelsSnapshot: null,
    channelsError: null,
    channelsLastSuccess: null,
    whatsappLoginMessage: null,
    whatsappLoginQrDataUrl: null,
    whatsappLoginConnected: null,
    whatsappBusy: false,
    nostrProfileFormState: null,
    nostrProfileAccountId: null,
    presenceLoading: false,
    presenceEntries: [],
    presenceError: null,
    presenceStatus: null,
    agentsLoading: false,
    agentsList: null,
    agentsError: null,
    agentsSelectedId: null,
    agentsPanel: "overview",
    agentFilesLoading: false,
    agentFilesError: null,
    agentFilesList: null,
    agentFileContents: {},
    agentFileDrafts: {},
    agentFileActive: null,
    agentFileSaving: false,
    agentIdentityLoading: false,
    agentIdentityError: null,
    agentIdentityById: {},
    agentSkillsLoading: false,
    agentSkillsError: null,
    agentSkillsReport: null,
    agentSkillsAgentId: null,
    sessionsLoading: false,
    sessionsResult: null,
    sessionsError: null,
    sessionsFilterActive: "",
    sessionsFilterLimit: "120",
    sessionsIncludeGlobal: true,
    sessionsIncludeUnknown: false,
    usageLoading: false,
    usageResult: null,
    usageCostSummary: null,
    usageError: null,
    usageStartDate: todayString,
    usageEndDate: todayString,
    usageSelectedSessions: [],
    usageSelectedDays: [],
    usageSelectedHours: [],
    usageChartMode: "tokens",
    usageDailyChartMode: "by-type",
    usageTimeSeriesMode: "per-turn",
    usageTimeSeriesBreakdownMode: "by-type",
    usageTimeSeries: null,
    usageTimeSeriesLoading: false,
    usageTimeSeriesCursorStart: null,
    usageTimeSeriesCursorEnd: null,
    usageSessionLogs: null,
    usageSessionLogsLoading: false,
    usageSessionLogsExpanded: false,
    usageQuery: "",
    usageQueryDraft: "",
    usageSessionSort: "recent",
    usageSessionSortDir: "desc",
    usageRecentSessions: [],
    usageTimeZone: "local",
    usageContextExpanded: false,
    usageHeaderPinned: false,
    usageSessionsTab: "all",
    usageVisibleColumns: [
      "channel",
      "agent",
      "provider",
      "model",
      "messages",
      "tools",
      "errors",
      "duration",
    ],
    usageLogFilterRoles: [],
    usageLogFilterTools: [],
    usageLogFilterHasTools: false,
    usageLogFilterQuery: "",
    usageQueryDebounceTimer: null,
    cronLoading: false,
    cronJobs: [],
    cronStatus: null,
    cronError: null,
    cronForm: { ...DEFAULT_CRON_FORM },
    cronRunsJobId: null,
    cronRuns: [],
    cronBusy: false,
    updateAvailable: null,
    skillsLoading: false,
    skillsReport: null,
    skillsError: null,
    skillsFilter: "",
    skillEdits: {},
    skillsBusyKey: null,
    skillMessages: {},
    debugLoading: false,
    debugStatus: null,
    debugHealth: null,
    debugModels: [],
    debugHeartbeat: null,
    debugCallMethod: "",
    debugCallParams: "{}",
    debugCallResult: null,
    debugCallError: null,
    logsLoading: false,
    logsError: null,
    logsFile: null,
    logsEntries: [],
    logsFilterText: "",
    logsLevelFilters: {
      ...DEFAULT_LOG_LEVEL_FILTERS,
    },
    logsAutoFollow: true,
    logsTruncated: false,
    logsCursor: null,
    logsLastFetchAt: null,
    logsLimit: 500,
    logsMaxBytes: 250000,
    logsAtBottom: true,
    client: null,
    chatScrollFrame: null,
    chatScrollTimeout: null,
    chatHasAutoScrolled: false,
    chatUserNearBottom: true,
    chatNewMessagesBelow: false,
    nodesPollInterval: null,
    logsPollInterval: null,
    debugPollInterval: null,
    logsScrollFrame: null,
    toolStreamById: new Map(),
    toolStreamOrder: [],
    refreshSessionsAfterChat: new Set(),
    basePath: "",
    popStateHandler: () => {},
    topbarObserver: null,
    updateComplete: Promise.resolve(),
    querySelector: (selectors: string) => rootRef.current?.querySelector(selectors) ?? null,
    style: document.documentElement.style,
    connect: () => {},
    handleChatScroll: () => {},
    handleLogsScroll: () => {},
    exportLogs: () => {},
    resetToolStream: () => {},
    resetChatScroll: () => {},
    scrollToBottom: () => {},
    loadAssistantIdentity: async () => {},
    applySettings: () => {},
    setTab: () => {},
    loadOverview: async () => {},
    loadCron: async () => {},
    handleAbortChat: async () => {},
    removeQueuedMessage: () => {},
    handleSendChat: async () => {},
    handleWhatsAppStart: async () => {},
    handleWhatsAppWait: async () => {},
    handleWhatsAppLogout: async () => {},
    handleChannelConfigSave: async () => {},
    handleChannelConfigReload: async () => {},
    handleNostrProfileEdit: () => {},
    handleNostrProfileCancel: () => {},
    handleNostrProfileFieldChange: () => {},
    handleNostrProfileSave: async () => {},
    handleNostrProfileImport: async () => {},
    handleNostrProfileToggleAdvanced: () => {},
    handleExecApprovalDecision: async () => {},
    handleGatewayUrlConfirm: () => {},
    handleGatewayUrlCancel: () => {},
    handleConfigLoad: async () => {},
    handleConfigSave: async () => {},
    handleConfigApply: async () => {},
    handleConfigFormUpdate: () => {},
    handleConfigFormModeChange: () => {},
    handleConfigRawChange: () => {},
    handleInstallSkill: async () => {},
    handleUpdateSkill: async () => {},
    handleToggleSkillEnabled: async () => {},
    handleUpdateSkillEdit: () => {},
    handleSaveSkillApiKey: async () => {},
    handleCronToggle: async () => {},
    handleCronRun: async () => {},
    handleCronRemove: async () => {},
    handleCronAdd: async () => {},
    handleCronRunsLoad: async () => {},
    handleCronFormUpdate: () => {},
    handleSessionsLoad: async () => {},
    handleSessionsPatch: async () => {},
    handleLoadNodes: async () => {},
    handleLoadPresence: async () => {},
    handleLoadSkills: async () => {},
    handleLoadDebug: async () => {},
    handleLoadLogs: async () => {},
    handleDebugCall: async () => {},
    handleRunUpdate: async () => {},
    setPassword: () => {},
    setSessionKey: () => {},
    setChatMessage: () => {},
    handleOpenSidebar: () => {},
    handleCloseSidebar: () => {},
    handleSplitRatioChange: () => {},
  } as AppHost;

  Object.defineProperty(host, "updateComplete", {
    get() {
      return Promise.resolve().then(
        () => new Promise((resolve) => requestAnimationFrame(() => resolve(undefined))),
      );
    },
  });

  Object.defineProperty(host, "style", {
    get() {
      return rootRef.current?.style ?? document.documentElement.style;
    },
  });

  const proxy = new Proxy(host, {
    set(obj, prop, value) {
      if (typeof prop === "symbol") {
        const prev = (obj as Record<PropertyKey, unknown>)[prop];
        (obj as Record<PropertyKey, unknown>)[prop] = value;
        if (prev !== value) {
          notify();
        }
        return true;
      }
      const key = prop as string;
      const record = obj as Record<string, unknown>;
      const prev = record[key];
      record[key] = value as unknown;
      if (prev !== value) {
        notify();
      }
      return true;
    },
  }) as AppHost;

  proxy.popStateHandler = () =>
    onPopStateInternal(proxy as unknown as Parameters<typeof onPopStateInternal>[0]);

  proxy.connect = () => {
    connectGatewayInternal(proxy as unknown as Parameters<typeof connectGatewayInternal>[0]);
  };

  proxy.handleChatScroll = (event: Event) => {
    handleChatScrollInternal(
      proxy as unknown as Parameters<typeof handleChatScrollInternal>[0],
      event,
    );
  };

  proxy.handleLogsScroll = (event: Event) => {
    handleLogsScrollInternal(
      proxy as unknown as Parameters<typeof handleLogsScrollInternal>[0],
      event,
    );
  };

  proxy.exportLogs = (lines: string[], label: string) => {
    exportLogsInternal(lines, label);
  };

  proxy.resetToolStream = () => {
    resetToolStreamInternal(proxy as unknown as Parameters<typeof resetToolStreamInternal>[0]);
  };

  proxy.resetChatScroll = () => {
    resetChatScrollInternal(proxy as unknown as Parameters<typeof resetChatScrollInternal>[0]);
  };

  proxy.scrollToBottom = (opts?: { smooth?: boolean }) => {
    resetChatScrollInternal(proxy as unknown as Parameters<typeof resetChatScrollInternal>[0]);
    scheduleChatScrollInternal(
      proxy as unknown as Parameters<typeof scheduleChatScrollInternal>[0],
      true,
      Boolean(opts?.smooth),
    );
  };

  proxy.loadAssistantIdentity = async () => {
    await loadAssistantIdentityInternal(proxy);
  };

  proxy.applySettings = (next: UiSettings) => {
    applySettingsInternal(proxy as unknown as Parameters<typeof applySettingsInternal>[0], next);
  };

  proxy.setTab = (next: Tab) => {
    setTabInternal(proxy as unknown as Parameters<typeof setTabInternal>[0], next);
  };

  proxy.loadOverview = async () => {
    await loadOverviewInternal(proxy as unknown as Parameters<typeof loadOverviewInternal>[0]);
  };

  proxy.loadCron = async () => {
    await loadCronInternal(proxy as unknown as Parameters<typeof loadCronInternal>[0]);
  };

  proxy.handleAbortChat = async () => {
    await handleAbortChatInternal(proxy as unknown as Parameters<typeof handleAbortChatInternal>[0]);
  };

  proxy.removeQueuedMessage = (id: string) => {
    removeQueuedMessageInternal(
      proxy as unknown as Parameters<typeof removeQueuedMessageInternal>[0],
      id,
    );
  };

  proxy.handleSendChat = async (
    messageOverride?: string,
    opts?: Parameters<typeof handleSendChatInternal>[2],
  ) => {
    await handleSendChatInternal(
      proxy as unknown as Parameters<typeof handleSendChatInternal>[0],
      messageOverride,
      opts,
    );
  };

  proxy.handleWhatsAppStart = async (force: boolean) => {
    await handleWhatsAppStartInternal(proxy, force);
  };

  proxy.handleWhatsAppWait = async () => {
    await handleWhatsAppWaitInternal(proxy);
  };

  proxy.handleWhatsAppLogout = async () => {
    await handleWhatsAppLogoutInternal(proxy);
  };

  proxy.handleChannelConfigSave = async () => {
    await handleChannelConfigSaveInternal(proxy);
  };

  proxy.handleChannelConfigReload = async () => {
    await handleChannelConfigReloadInternal(proxy);
  };

  proxy.handleNostrProfileEdit = (accountId: string, profile: NostrProfile | null) => {
    handleNostrProfileEditInternal(proxy, accountId, profile);
  };

  proxy.handleNostrProfileCancel = () => {
    handleNostrProfileCancelInternal(proxy);
  };

  proxy.handleNostrProfileFieldChange = (field: keyof NostrProfile, value: string) => {
    handleNostrProfileFieldChangeInternal(proxy, field, value);
  };

  proxy.handleNostrProfileSave = async () => {
    await handleNostrProfileSaveInternal(proxy);
  };

  proxy.handleNostrProfileImport = async () => {
    await handleNostrProfileImportInternal(proxy);
  };

  proxy.handleNostrProfileToggleAdvanced = () => {
    handleNostrProfileToggleAdvancedInternal(proxy);
  };

  proxy.handleExecApprovalDecision = async (
    decision: "allow-once" | "allow-always" | "deny",
  ) => {
    const active = proxy.execApprovalQueue[0];
    if (!active || !proxy.client || proxy.execApprovalBusy) {
      return;
    }
    proxy.execApprovalBusy = true;
    proxy.execApprovalError = null;
    try {
      await proxy.client.request("exec.approval.resolve", {
        id: active.id,
        decision,
      });
      proxy.execApprovalQueue = proxy.execApprovalQueue.filter((entry) => entry.id !== active.id);
    } catch (err) {
      proxy.execApprovalError = `Exec approval failed: ${String(err)}`;
    } finally {
      proxy.execApprovalBusy = false;
    }
  };

  proxy.handleGatewayUrlConfirm = () => {
    const nextGatewayUrl = proxy.pendingGatewayUrl;
    if (!nextGatewayUrl) {
      return;
    }
    proxy.pendingGatewayUrl = null;
    applySettingsInternal(proxy as unknown as Parameters<typeof applySettingsInternal>[0], {
      ...proxy.settings,
      gatewayUrl: nextGatewayUrl,
    });
    proxy.connect();
  };

  proxy.handleGatewayUrlCancel = () => {
    proxy.pendingGatewayUrl = null;
  };

  proxy.handleConfigLoad = async () => {
    await loadConfigSchema(proxy as unknown as Parameters<typeof loadConfigSchema>[0]);
    await loadConfig(proxy as unknown as Parameters<typeof loadConfig>[0]);
  };

  proxy.handleConfigSave = async () => {
    await saveConfig(proxy as unknown as Parameters<typeof saveConfig>[0]);
  };

  proxy.handleConfigApply = async () => {
    await applyConfig(proxy as unknown as Parameters<typeof applyConfig>[0]);
  };

  proxy.handleConfigFormUpdate = (path: string, value: unknown) => {
    const parts = parsePath(path);
    if (parts.length === 0) {
      return;
    }
    updateConfigFormValue(
      proxy as unknown as Parameters<typeof updateConfigFormValue>[0],
      parts,
      value,
    );
  };

  proxy.handleConfigFormModeChange = (mode: "form" | "raw") => {
    if (proxy.configFormMode === mode) {
      return;
    }
    proxy.configFormMode = mode;
    if (mode === "raw") {
      if (proxy.configForm) {
        proxy.configRaw = serializeConfigForm(proxy.configForm);
      } else if (proxy.configSnapshot?.config && typeof proxy.configSnapshot.config === "object") {
        proxy.configRaw = serializeConfigForm(proxy.configSnapshot.config as Record<string, unknown>);
      }
    }
  };

  proxy.handleConfigRawChange = (raw: string) => {
    proxy.configRaw = raw;
    proxy.configFormMode = "raw";
    proxy.configFormDirty = true;
  };

  proxy.handleInstallSkill = async (key: string) => {
    const skill = proxy.skillsReport?.skills?.find((entry) => entry.skillKey === key);
    const installOption = skill?.install?.[0];
    if (!skill || !installOption) {
      return;
    }
    await installSkill(
      proxy as unknown as Parameters<typeof installSkill>[0],
      key,
      skill.name,
      installOption.id,
    );
  };

  proxy.handleUpdateSkill = async (key: string) => {
    const skill = proxy.skillsReport?.skills?.find((entry) => entry.skillKey === key);
    const installOption = skill?.install?.[0];
    if (!skill || !installOption) {
      return;
    }
    await installSkill(
      proxy as unknown as Parameters<typeof installSkill>[0],
      key,
      skill.name,
      installOption.id,
    );
  };

  proxy.handleToggleSkillEnabled = async (key: string, enabled: boolean) => {
    await updateSkillEnabled(proxy as unknown as Parameters<typeof updateSkillEnabled>[0], key, enabled);
  };

  proxy.handleUpdateSkillEdit = (key: string, value: string) => {
    updateSkillEdit(proxy as unknown as Parameters<typeof updateSkillEdit>[0], key, value);
  };

  proxy.handleSaveSkillApiKey = async (key: string, apiKey: string) => {
    proxy.skillEdits = { ...proxy.skillEdits, [key]: apiKey };
    await saveSkillApiKey(proxy as unknown as Parameters<typeof saveSkillApiKey>[0], key);
  };

  proxy.handleCronToggle = async (jobId: string, enabled: boolean) => {
    const job = proxy.cronJobs.find((entry) => entry.id === jobId);
    if (!job) {
      return;
    }
    await toggleCronJob(proxy as unknown as Parameters<typeof toggleCronJob>[0], job, enabled);
  };

  proxy.handleCronRun = async (jobId: string) => {
    const job = proxy.cronJobs.find((entry) => entry.id === jobId);
    if (!job) {
      return;
    }
    await runCronJob(proxy as unknown as Parameters<typeof runCronJob>[0], job);
  };

  proxy.handleCronRemove = async (jobId: string) => {
    const job = proxy.cronJobs.find((entry) => entry.id === jobId);
    if (!job) {
      return;
    }
    await removeCronJob(proxy as unknown as Parameters<typeof removeCronJob>[0], job);
  };

  proxy.handleCronAdd = async () => {
    await addCronJob(proxy as unknown as Parameters<typeof addCronJob>[0]);
  };

  proxy.handleCronRunsLoad = async (jobId: string) => {
    await loadCronRuns(proxy as unknown as Parameters<typeof loadCronRuns>[0], jobId);
  };

  proxy.handleCronFormUpdate = (path: string, value: unknown) => {
    const parts = parsePath(path);
    if (parts.length === 0) {
      return;
    }
    const next = cloneConfigObject(proxy.cronForm);
    setPathValue(next, parts, value);
    proxy.cronForm = next as typeof proxy.cronForm;
  };

  proxy.handleSessionsLoad = async () => {
    await loadSessions(proxy as unknown as Parameters<typeof loadSessions>[0]);
  };

  proxy.handleSessionsPatch = async (key: string, patch: unknown) => {
    await patchSession(
      proxy as unknown as Parameters<typeof patchSession>[0],
      key,
      patch as Parameters<typeof patchSession>[2],
    );
  };

  proxy.handleLoadNodes = async () => {
    await loadNodes(proxy as unknown as Parameters<typeof loadNodes>[0]);
  };

  proxy.handleLoadPresence = async () => {
    await loadPresence(proxy as unknown as Parameters<typeof loadPresence>[0]);
  };

  proxy.handleLoadSkills = async () => {
    await loadSkills(proxy as unknown as Parameters<typeof loadSkills>[0]);
  };

  proxy.handleLoadDebug = async () => {
    await loadDebug(proxy as unknown as Parameters<typeof loadDebug>[0]);
  };

  proxy.handleLoadLogs = async () => {
    await loadLogs(proxy as unknown as Parameters<typeof loadLogs>[0]);
  };

  proxy.handleDebugCall = async () => {
    await callDebugMethod(proxy as unknown as Parameters<typeof callDebugMethod>[0]);
  };

  proxy.handleRunUpdate = async () => {
    await runUpdate(proxy as unknown as Parameters<typeof runUpdate>[0]);
  };

  proxy.setPassword = (next: string) => {
    proxy.password = next;
  };

  proxy.setSessionKey = (next: string) => {
    proxy.sessionKey = next;
  };

  proxy.setChatMessage = (next: string) => {
    proxy.chatMessage = next;
  };

  proxy.handleOpenSidebar = (content: string) => {
    if (proxy.sidebarCloseTimer != null) {
      window.clearTimeout(proxy.sidebarCloseTimer);
      proxy.sidebarCloseTimer = null;
    }
    proxy.sidebarContent = content;
    proxy.sidebarError = null;
    proxy.sidebarOpen = true;
  };

  proxy.handleCloseSidebar = () => {
    proxy.sidebarOpen = false;
    if (proxy.sidebarCloseTimer != null) {
      window.clearTimeout(proxy.sidebarCloseTimer);
    }
    proxy.sidebarCloseTimer = window.setTimeout(() => {
      if (proxy.sidebarOpen) {
        return;
      }
      proxy.sidebarContent = null;
      proxy.sidebarError = null;
      proxy.sidebarCloseTimer = null;
    }, 200);
  };

  proxy.handleSplitRatioChange = (ratio: number) => {
    const newRatio = Math.max(0.4, Math.min(0.7, ratio));
    proxy.splitRatio = newRatio;
    proxy.applySettings({ ...proxy.settings, splitRatio: newRatio });
  };

  return proxy;
}

export type OpenClawApp = AppHost;

export function App() {
  const [version, setVersion] = useState(0);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const hostRef = useRef<AppHost | null>(null);

  if (!hostRef.current) {
    hostRef.current = createHost(() => setVersion((v) => v + 1), rootRef);
  }

  const host = hostRef.current;
  const i18nController = useMemo(() => new I18nController(() => setVersion((v) => v + 1)), []);

  useEffect(() => {
    i18nController.connect();
    return () => i18nController.disconnect();
  }, [i18nController]);

  useEffect(() => {
    handleConnected(host);
    return () => handleDisconnected(host);
  }, [host]);

  useEffect(() => {
    handleFirstUpdated(host);
  }, [host]);

  const prevRef = useRef<{
    chatMessages: unknown[];
    chatToolMessages: unknown[];
    chatStream: string | null;
    chatLoading: boolean;
    tab: Tab;
    logsEntries: LogEntry[];
    logsAutoFollow: boolean;
  } | null>(null);

  useEffect(() => {
    const next = {
      chatMessages: host.chatMessages,
      chatToolMessages: host.chatToolMessages,
      chatStream: host.chatStream,
      chatLoading: host.chatLoading,
      tab: host.tab,
      logsEntries: host.logsEntries,
      logsAutoFollow: host.logsAutoFollow,
    };
    const prev = prevRef.current;
    if (!prev) {
      prevRef.current = next;
      return;
    }
    const changed = new Map<PropertyKey, unknown>();
    if (prev.chatMessages !== next.chatMessages) {
      changed.set("chatMessages", prev.chatMessages);
    }
    if (prev.chatToolMessages !== next.chatToolMessages) {
      changed.set("chatToolMessages", prev.chatToolMessages);
    }
    if (prev.chatStream !== next.chatStream) {
      changed.set("chatStream", prev.chatStream);
    }
    if (prev.chatLoading !== next.chatLoading) {
      changed.set("chatLoading", prev.chatLoading);
    }
    if (prev.tab !== next.tab) {
      changed.set("tab", prev.tab);
    }
    if (prev.logsEntries !== next.logsEntries) {
      changed.set("logsEntries", prev.logsEntries);
    }
    if (prev.logsAutoFollow !== next.logsAutoFollow) {
      changed.set("logsAutoFollow", prev.logsAutoFollow);
    }
    if (changed.size > 0) {
      handleUpdated(host, changed);
    }
    prevRef.current = next;
  }, [
    host,
    version,
    host.chatMessages,
    host.chatToolMessages,
    host.chatStream,
    host.chatLoading,
    host.tab,
    host.logsEntries,
    host.logsAutoFollow,
    host.chatManualRefreshInFlight,
    host.logsAtBottom,
  ]);

  return React.createElement(AppShell, { state: host, rootRef });
}
