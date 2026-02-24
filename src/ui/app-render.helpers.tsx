import type { MouseEvent } from "react";
import { t } from "../i18n/index.ts";
import { refreshChat } from "./app-chat.ts";
import type { AppViewState } from "./app-view-state.ts";
import type { OpenClawApp } from "./app.ts";
import { icons } from "./icons.tsx";
import { iconForTab, pathForTab, titleForTab, type Tab } from "./navigation.ts";

type SessionDefaultsSnapshot = {
  mainSessionKey?: string;
  mainKey?: string;
};

function resolveSidebarChatSessionKey(state: AppViewState): string {
  const snapshot = state.hello?.snapshot as
    | { sessionDefaults?: SessionDefaultsSnapshot }
    | undefined;
  const mainSessionKey = snapshot?.sessionDefaults?.mainSessionKey?.trim();
  if (mainSessionKey) {
    return mainSessionKey;
  }
  const mainKey = snapshot?.sessionDefaults?.mainKey?.trim();
  if (mainKey) {
    return mainKey;
  }
  return "main";
}

function resetChatStateForSessionSwitch(state: AppViewState, sessionKey: string) {
  const app = state as unknown as OpenClawApp;
  state.sessionKey = sessionKey;
  state.chatMessage = "";
  state.chatStream = null;
  app.chatStreamStartedAt = null;
  state.chatRunId = null;
  app.resetToolStream();
  app.resetChatScroll();
  app.applySettings({
    ...state.settings,
    sessionKey,
    lastActiveSessionKey: sessionKey,
  });
}

export function renderTab(state: AppViewState, tab: Tab) {
  const href = pathForTab(tab, state.basePath);
  const active = tab === state.tab;
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    event.preventDefault();
    if (tab === "chat") {
      const mainSessionKey = resolveSidebarChatSessionKey(state);
      if (state.sessionKey !== mainSessionKey) {
        resetChatStateForSessionSwitch(state, mainSessionKey);
        void (state as unknown as OpenClawApp).loadAssistantIdentity();
      }
    }
    (state as unknown as OpenClawApp).setTab(tab);
  };

  return (
    <a
      className={`nav-item ${active ? "active" : ""}`}
      href={href}
      title={titleForTab(tab)}
      onClick={handleClick}
    >
      <span className="nav-item__icon" aria-hidden="true">
        {icons[iconForTab(tab)]}
      </span>
      <span className="nav-item__text">{titleForTab(tab)}</span>
    </a>
  );
}

export function renderChatControls(state: AppViewState) {
  const disableThinkingToggle = state.onboarding;
  const showThinking = state.onboarding ? false : state.settings.chatShowThinking;
  return (
    <div className="chat-controls">
      <button
        className="btn btn--sm btn--icon"
        disabled={state.chatLoading || !state.connected}
        onClick={async () => {
          const app = state as unknown as OpenClawApp;
          app.chatManualRefreshInFlight = true;
          app.chatNewMessagesBelow = false;
          await app.updateComplete;
          app.resetToolStream();
          try {
            await refreshChat(state as unknown as Parameters<typeof refreshChat>[0], {
              scheduleScroll: false,
            });
            app.scrollToBottom({ smooth: true });
          } finally {
            requestAnimationFrame(() => {
              app.chatManualRefreshInFlight = false;
              app.chatNewMessagesBelow = false;
            });
          }
        }}
        title={t("chat.refreshTitle")}
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"></path>
          <path d="M21 3v5h-5"></path>
        </svg>
      </button>
      <span className="chat-controls__separator">|</span>
      <button
        className={`btn btn--sm btn--icon ${showThinking ? "active" : ""}`}
        disabled={disableThinkingToggle}
        onClick={() => {
          if (disableThinkingToggle) {
            return;
          }
          (state as unknown as OpenClawApp).applySettings({
            ...state.settings,
            chatShowThinking: !state.settings.chatShowThinking,
          });
        }}
        aria-pressed={showThinking}
        title={disableThinkingToggle ? t("chat.onboardingDisabled") : t("chat.thinkingToggle")}
      >
        {icons.brain}
      </button>
    </div>
  );
}
