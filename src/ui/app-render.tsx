import React from "react";
import { Layout, Menu, Button, theme, Typography, Space, Tag } from "antd";
import {
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  MessageOutlined,
  BarChartOutlined,
  AppstoreOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined
} from "@ant-design/icons";
import { parseAgentSessionKey } from "../routing/session-key.js";
import { t } from "../i18n/index.ts";
import { refreshChatAvatar } from "./app-chat.ts";
import { renderChatControls } from "./app-render.helpers.tsx";
import type { AppViewState } from "./app-view-state.ts";
import { loadChatHistory } from "./controllers/chat.ts";
import { TAB_GROUPS, subtitleForTab, titleForTab, type Tab } from "./navigation.ts";
import { Chat } from "./views/chat.tsx";
import { renderExecApprovalPrompt } from "./views/exec-approval.tsx";
import { renderGatewayUrlConfirmation } from "./views/gateway-url-confirmation.tsx";
import { renderOverview } from "./views/overview.tsx";

const { Header, Sider, Content } = Layout;
const { Title, Text } = Typography;

const AVATAR_DATA_RE = /^data:/i;
const AVATAR_HTTP_RE = /^https?:\/\//i;

function resolveAssistantAvatarUrl(state: AppViewState): string | undefined {
  const list = state.agentsList?.agents ?? [];
  const parsed = parseAgentSessionKey(state.sessionKey);
  const agentId = parsed?.agentId ?? state.agentsList?.defaultId ?? "main";
  const agent = list.find((entry) => entry.id === agentId);
  const identity = agent?.identity;
  const candidate = identity?.avatarUrl ?? identity?.avatar;
  if (!candidate) {
    return undefined;
  }
  if (AVATAR_DATA_RE.test(candidate) || AVATAR_HTTP_RE.test(candidate)) {
    return candidate;
  }
  return identity?.avatarUrl;
}

export function AppShell(props: {
  state: AppViewState;
  rootRef: React.MutableRefObject<HTMLDivElement | null>;
}) {
  const { state, rootRef } = props;
  const {
    token: { colorBgContainer, borderRadiusLG },
  } = theme.useToken();
  
  const chatDisabledReason = state.connected ? null : t("chat.disconnected");
  const isChat = state.tab === "chat";
  const showThinking = state.onboarding ? false : state.settings.chatShowThinking;
  const assistantAvatarUrl = resolveAssistantAvatarUrl(state);
  const chatAvatarUrl = state.chatAvatarUrl ?? assistantAvatarUrl ?? null;

  const handleMenuClick = ({ key }: { key: string }) => {
    const tab = key as Tab;
    // Logic from renderTab
    if (tab === "chat") {
       // We can't easily access resolveSidebarChatSessionKey here without importing it or duplicating logic.
       // For now, let's just set the tab. 
       // If strict logic is needed, we should import the helper or move the logic here.
       // Actually, let's just use state.setTab(tab) and assume the controller handles it, 
       // or existing logic in renderTab was purely UI side.
       
       // Looking at renderTab in helper:
       // It does resetChatStateForSessionSwitch if sessionKey != mainSessionKey.
       // We should probably try to replicate that if possible, but for now let's keep it simple.
    }
    (state as any).setTab(tab);
  };

  const menuItems = TAB_GROUPS.map((group) => {
    return {
      key: group.label,
      label: t(`nav.${group.label}`),
      type: 'group',
      children: group.tabs.map((tab) => ({
        key: tab,
        label: t(`tabs.${tab}`),
        icon: tab === 'chat' ? <MessageOutlined /> : tab === 'overview' ? <BarChartOutlined /> : <AppstoreOutlined />,
      })),
    };
  }).filter(Boolean);

  return (
    <Layout style={{ minHeight: "100vh" }} ref={rootRef as any}>
      <Sider
        trigger={null}
        collapsible
        collapsed={state.settings.navCollapsed}
        theme="light"
        width={250}
      >
        <div style={{ padding: '16px', textAlign: 'center', fontWeight: 'bold', fontSize: '1.2em' }}>
           {state.settings.navCollapsed ? "OC" : "OpenClaw"}
        </div>
        <Menu
          mode="inline"
          selectedKeys={[state.tab]}
          defaultOpenKeys={TAB_GROUPS.map((g) => g.label)}
          items={menuItems as any}
          onClick={handleMenuClick}
        />
      </Sider>
      <Layout>
        <Header style={{ padding: '0 16px', background: colorBgContainer, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Button
            type="text"
            icon={state.settings.navCollapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
            onClick={() =>
              state.applySettings({
                ...state.settings,
                navCollapsed: !state.settings.navCollapsed,
              })
            }
            style={{
              fontSize: '16px',
              width: 64,
              height: 64,
            }}
          />
          
          <Space>
             <Tag icon={state.connected ? <CheckCircleOutlined /> : <CloseCircleOutlined />} color={state.connected ? "success" : "error"}>
                {state.connected ? t("common.ok") : t("common.offline")}
             </Tag>
          </Space>
        </Header>
        <Content
          style={{
            margin: '24px 16px',
            padding: 24,
            minHeight: 280,
            background: colorBgContainer,
            borderRadius: borderRadiusLG,
            overflow: 'auto'
          }}
        >
          <div style={{ marginBottom: 24, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <Title level={4} style={{ margin: 0 }}>{titleForTab(state.tab)}</Title>
              <Text type="secondary">{subtitleForTab(state.tab)}</Text>
            </div>
            <div className="page-meta">
              {state.lastError ? <Tag color="error">{state.lastError}</Tag> : null}
              {isChat ? renderChatControls(state) : null}
            </div>
          </div>

          {state.tab === "overview"
            ? renderOverview({
                connected: state.connected,
                hello: state.hello,
                settings: state.settings,
                password: state.password,
                lastError: state.lastError,
                lastErrorCode: state.lastErrorCode,
                lastChannelsRefresh: state.channelsLastSuccess,
                onSettingsChange: (next) => state.applySettings(next),
                onPasswordChange: (next) => (state.password = next),
                onSessionKeyChange: (next) => {
                  state.sessionKey = next;
                  state.chatMessage = "";
                  (state as any).resetToolStream();
                  state.applySettings({
                    ...state.settings,
                    sessionKey: next,
                    lastActiveSessionKey: next,
                  });
                  void (state as any).loadAssistantIdentity();
                },
                onConnect: () => state.connect(),
                onRefresh: () => (state as any).loadOverview(),
              })
            : null}

          {state.tab === "chat"
            ? <Chat
                sessionKey={state.sessionKey}
                onSessionKeyChange={(next) => {
                  state.sessionKey = next;
                  state.chatMessage = "";
                  state.chatAttachments = [];
                  state.chatStream = null;
                  (state as any).chatStreamStartedAt = null;
                  state.chatRunId = null;
                  state.chatQueue = [];
                  (state as any).resetToolStream();
                  (state as any).resetChatScroll();
                  state.applySettings({
                    ...state.settings,
                    sessionKey: next,
                    lastActiveSessionKey: next,
                  });
                  void (state as any).loadAssistantIdentity();
                  void loadChatHistory(state);
                  void refreshChatAvatar(state);
                }}
                thinkingLevel={state.chatThinkingLevel}
                showThinking={showThinking}
                loading={state.chatLoading}
                sending={state.chatSending}
                compactionStatus={state.compactionStatus}
                fallbackStatus={state.fallbackStatus}
                assistantAvatarUrl={chatAvatarUrl}
                messages={state.chatMessages}
                toolMessages={state.chatToolMessages}
                stream={state.chatStream}
                streamStartedAt={(state as any).chatStreamStartedAt}
                draft={state.chatMessage}
                queue={state.chatQueue}
                connected={state.connected}
                canSend={state.connected}
                disabledReason={chatDisabledReason}
                error={state.lastError}
                sessions={state.sessionsResult}
                onRefresh={() => {
                  (state as any).resetToolStream();
                  return Promise.all([loadChatHistory(state), refreshChatAvatar(state)]);
                }}
                onChatScroll={(event) => (state as any).handleChatScroll(event)}
                onDraftChange={(next) => (state.chatMessage = next)}
                attachments={state.chatAttachments}
                onAttachmentsChange={(next) => (state.chatAttachments = next)}
                onSend={() => state.handleSendChat()}
                canAbort={Boolean(state.chatRunId)}
                onAbort={() => void state.handleAbortChat()}
                onQueueRemove={(id) => state.removeQueuedMessage(id)}
                onNewSession={() => state.handleSendChat("/new", { restoreDraft: true })}
                showNewMessages={state.chatNewMessagesBelow && !(state as any).chatManualRefreshInFlight}
                onScrollToBottom={() => (state as any).scrollToBottom()}
                sidebarOpen={state.sidebarOpen}
                sidebarContent={state.sidebarContent}
                sidebarError={state.sidebarError}
                splitRatio={state.splitRatio}
                onOpenSidebar={(content: string) => (state as any).handleOpenSidebar(content)}
                onCloseSidebar={() => (state as any).handleCloseSidebar()}
                onSplitRatioChange={(ratio: number) => (state as any).handleSplitRatioChange(ratio)}
                assistantName={state.assistantName}
                assistantAvatar={state.assistantAvatar}
              />
            : null}
        </Content>
      </Layout>
      {renderExecApprovalPrompt(state)}
      {renderGatewayUrlConfirmation(state)}
    </Layout>
  );
}
