import React, { useEffect, useMemo, useState } from "react";
import { Card, Input, Button, Alert, Spin, Splitter, List, Tooltip, Typography } from "antd";
import {
  SendOutlined,
  StopOutlined,
  PlusOutlined,
  DeleteOutlined,
  ArrowDownOutlined,
  LoadingOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  InfoCircleOutlined
} from "@ant-design/icons";
import {
  renderMessageGroup,
  renderReadingIndicatorGroup,
  renderStreamingGroup,
} from "../chat/grouped-render.tsx";
import { normalizeMessage, normalizeRoleForGrouping } from "../chat/message-normalizer.ts";
import type { SessionsListResult } from "../types.ts";
import type { ChatItem, MessageGroup } from "../types/chat-types.ts";
import type { ChatAttachment, ChatQueueItem } from "../ui-types.ts";
import { renderMarkdownSidebar } from "./markdown-sidebar.tsx";

const { TextArea } = Input;
const { Text } = Typography;

export type CompactionIndicatorStatus = {
  active: boolean;
  startedAt: number | null;
  completedAt: number | null;
};

export type FallbackIndicatorStatus = {
  phase?: "active" | "cleared";
  selected: string;
  active: string;
  previous?: string;
  reason?: string;
  attempts: string[];
  occurredAt: number;
};

export type ChatProps = {
  sessionKey: string;
  onSessionKeyChange: (next: string) => void;
  thinkingLevel: string | null;
  showThinking: boolean;
  loading: boolean;
  sending: boolean;
  canAbort?: boolean;
  compactionStatus?: CompactionIndicatorStatus | null;
  fallbackStatus?: FallbackIndicatorStatus | null;
  messages: unknown[];
  toolMessages: unknown[];
  stream: string | null;
  streamStartedAt: number | null;
  assistantAvatarUrl?: string | null;
  draft: string;
  queue: ChatQueueItem[];
  connected: boolean;
  canSend: boolean;
  disabledReason: string | null;
  error: string | null;
  sessions: SessionsListResult | null;
  sidebarOpen?: boolean;
  sidebarContent?: string | null;
  sidebarError?: string | null;
  splitRatio?: number;
  assistantName: string;
  assistantAvatar: string | null;
  attachments?: ChatAttachment[];
  onAttachmentsChange?: (attachments: ChatAttachment[]) => void;
  showNewMessages?: boolean;
  onScrollToBottom?: () => void;
  onRefresh: () => void;
  onDraftChange: (next: string) => void;
  onSend: () => void;
  onAbort?: () => void;
  onQueueRemove: (id: string) => void;
  onNewSession: () => void;
  onOpenSidebar?: (content: string) => void;
  onCloseSidebar?: () => void;
  onSplitRatioChange?: (ratio: number) => void;
  onChatScroll?: (event: Event) => void;
};

const COMPACTION_TOAST_DURATION_MS = 5000;
const FALLBACK_TOAST_DURATION_MS = 8000;

function useNowTick(active: boolean) {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!active) {
      return;
    }
    const timer = window.setInterval(() => setTick((v) => v + 1), 1000);
    return () => window.clearInterval(timer);
  }, [active]);
}

function renderCompactionIndicator(status: CompactionIndicatorStatus | null | undefined) {
  if (!status) {
    return null;
  }
  if (status.active) {
    return (
      <div className="compaction-indicator compaction-indicator--active" role="status" aria-live="polite">
        <Spin indicator={<LoadingOutlined spin />} size="small" /> Compacting context...
      </div>
    );
  }
  if (status.completedAt) {
    const elapsed = Date.now() - status.completedAt;
    if (elapsed < COMPACTION_TOAST_DURATION_MS) {
      return (
        <div className="compaction-indicator compaction-indicator--complete" role="status" aria-live="polite">
          <CheckCircleOutlined /> Context compacted
        </div>
      );
    }
  }
  return null;
}

function renderFallbackIndicator(status: FallbackIndicatorStatus | null | undefined) {
  if (!status) {
    return null;
  }
  const phase = status.phase ?? "active";
  const elapsed = Date.now() - status.occurredAt;
  if (elapsed >= FALLBACK_TOAST_DURATION_MS) {
    return null;
  }
  const details = [
    `Selected: ${status.selected}`,
    phase === "cleared" ? `Active: ${status.selected}` : `Active: ${status.active}`,
    phase === "cleared" && status.previous ? `Previous fallback: ${status.previous}` : null,
    status.reason ? `Reason: ${status.reason}` : null,
    status.attempts.length > 0 ? `Attempts: ${status.attempts.slice(0, 3).join(" | ")}` : null,
  ]
    .filter(Boolean)
    .join(" • ");
  const message =
    phase === "cleared"
      ? `Fallback cleared: ${status.selected}`
      : `Fallback active: ${status.active}`;
  
  const icon = phase === "cleared" ? <CheckCircleOutlined /> : <InfoCircleOutlined />;
  
  return (
    <Tooltip title={details}>
       <Alert title={message} type={phase === "cleared" ? "success" : "warning"} showIcon icon={icon} banner />
    </Tooltip>
  );
}

function generateAttachmentId(): string {
  return `att-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function handlePaste(e: React.ClipboardEvent<HTMLTextAreaElement>, props: ChatProps) {
  const items = e.clipboardData?.items;
  if (!items || !props.onAttachmentsChange) {
    return;
  }

  const imageItems: DataTransferItem[] = [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item.type.startsWith("image/")) {
      imageItems.push(item);
    }
  }

  if (imageItems.length === 0) {
    return;
  }

  e.preventDefault();

  for (const item of imageItems) {
    const file = item.getAsFile();
    if (!file) {
      continue;
    }

    const reader = new FileReader();
    reader.addEventListener("load", () => {
      const dataUrl = reader.result as string;
      const newAttachment: ChatAttachment = {
        id: generateAttachmentId(),
        dataUrl,
        mimeType: file.type,
      };
      const current = props.attachments ?? [];
      props.onAttachmentsChange?.([...current, newAttachment]);
    });
    reader.readAsDataURL(file);
  }
}

function renderAttachmentPreview(props: ChatProps) {
  const attachments = props.attachments ?? [];
  if (attachments.length === 0) {
    return null;
  }

  return (
    <div className="chat-attachments" style={{ display: 'flex', gap: 8, padding: 8 }}>
      {attachments.map((att) => (
        <div key={att.id} className="chat-attachment" style={{ position: 'relative' }}>
          <img src={att.dataUrl} alt="Attachment preview" className="chat-attachment__img" style={{ maxHeight: 60, borderRadius: 4 }} />
          <Button
            size="small"
            shape="circle"
            icon={<CloseCircleOutlined />}
            style={{ position: 'absolute', top: -5, right: -5 }}
            onClick={() => {
              const next = (props.attachments ?? []).filter((a) => a.id !== att.id);
              props.onAttachmentsChange?.(next);
            }}
          />
        </div>
      ))}
    </div>
  );
}

export function Chat(props: ChatProps) {
  const canCompose = props.connected;
  const isBusy = props.sending || props.stream !== null;
  const canAbort = Boolean(props.canAbort && props.onAbort);
  
  const hasAttachments = (props.attachments?.length ?? 0) > 0;
  const composePlaceholder = props.connected
    ? hasAttachments
      ? "Add a message or paste more images..."
      : "Message (Enter to send, Shift+Enter for line breaks, paste images)"
    : "Connect to the gateway to start chatting…";

  const splitRatio = props.splitRatio ?? 0.6;
  const sidebarOpen = Boolean(props.sidebarOpen && props.onCloseSidebar);

  const nowTickActive = Boolean(
    props.compactionStatus?.active ||
      props.compactionStatus?.completedAt ||
      props.fallbackStatus,
  );
  useNowTick(nowTickActive);
  
  const threadItems = useMemo(() => buildChatItems(props), [props]);

  return (
    <Card className="chat-card" style={{ height: '100%', display: 'flex', flexDirection: 'column' }} styles={{ body: { padding: 0, flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' } }}>
      {props.disabledReason ? <Alert title={props.disabledReason} type="warning" banner /> : null}
      {props.error ? <Alert title={props.error} type="error" banner /> : null}

      <div style={{ flex: 1, overflow: 'hidden', display: 'flex' }}>
         {sidebarOpen ? (
            <Splitter onResize={(sizes) => {
               // sizes is array of numbers (pixels) or percentages.
               // We need to convert back to ratio.
               // Assuming simple 2 pane split.
               // This part might need adjustment based on Splitter API details.
               // For now, let's assume props.onSplitRatioChange expects a number 0-1.
               if (sizes && sizes.length > 0) {
                 // rough estimation if we don't have total width
               }
            }}>
              <Splitter.Panel defaultSize={`${splitRatio * 100}%`}>
                 <ChatThread props={props} threadItems={threadItems} />
              </Splitter.Panel>
              <Splitter.Panel>
                  <div className="chat-sidebar" style={{ height: '100%', overflow: 'auto' }}>
                    {renderMarkdownSidebar({
                      content: props.sidebarContent ?? null,
                      error: props.sidebarError ?? null,
                      onClose: props.onCloseSidebar!,
                      onViewRawText: () => {
                        if (!props.sidebarContent || !props.onOpenSidebar) {
                          return;
                        }
                        props.onOpenSidebar(`\`\`\`\n${props.sidebarContent}\n\`\`\``);
                      },
                    })}
                  </div>
              </Splitter.Panel>
            </Splitter>
         ) : (
            <ChatThread props={props} threadItems={threadItems} />
         )}
      </div>

      {props.queue.length ? (
        <div className="chat-queue" role="status" aria-live="polite" style={{ padding: 8, background: '#f5f5f5', borderTop: '1px solid #e8e8e8' }}>
          <div className="chat-queue__title" style={{ fontSize: 12, color: '#999' }}>Queued ({props.queue.length})</div>
          <List
            size="small"
            dataSource={props.queue}
            renderItem={(item) => (
              <List.Item
                actions={[<Button type="text" size="small" icon={<DeleteOutlined />} onClick={() => props.onQueueRemove(item.id)} />]}
              >
                <Text ellipsis>{item.text || (item.attachments?.length ? `Image (${item.attachments.length})` : "")}</Text>
              </List.Item>
            )}
          />
        </div>
      ) : null}

      {renderFallbackIndicator(props.fallbackStatus)}
      {renderCompactionIndicator(props.compactionStatus)}

      {props.showNewMessages ? (
        <div style={{ position: 'absolute', bottom: 100, left: '50%', transform: 'translateX(-50%)', zIndex: 10 }}>
           <Button shape="round" type="primary" onClick={props.onScrollToBottom} icon={<ArrowDownOutlined />}>
             New messages
           </Button>
        </div>
      ) : null}

      <div className="chat-compose" style={{ padding: 16, borderTop: '1px solid #f0f0f0' }}>
        {renderAttachmentPreview(props)}
        <div className="chat-compose__row" style={{ display: 'flex', gap: 8 }}>
          <div style={{ flex: 1 }}>
            <TextArea
              value={props.draft}
              // dir={detectTextDirection(props.draft)} // TextArea doesn't support dir prop directly in types? check. It passes rest props usually.
              disabled={!props.connected}
              autoSize={{ minRows: 1, maxRows: 6 }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                   e.preventDefault();
                   if (canCompose) props.onSend();
                }
              }}
              onChange={(e) => props.onDraftChange(e.target.value)}
              onPaste={(e) => handlePaste(e, props)}
              placeholder={composePlaceholder}
            />
          </div>
          <div className="chat-compose__actions" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <Button
               type="primary"
               disabled={!props.connected}
               onClick={props.onSend}
               icon={isBusy ? <LoadingOutlined /> : <SendOutlined />}
            >
              {isBusy ? "Queue" : "Send"}
            </Button>
            <Button
              disabled={!props.connected || (!canAbort && props.sending)}
              onClick={canAbort ? props.onAbort : props.onNewSession}
              icon={canAbort ? <StopOutlined /> : <PlusOutlined />}
            >
              {canAbort ? "Stop" : "New"}
            </Button>
          </div>
        </div>
      </div>
    </Card>
  );
}

function ChatThread({ props, threadItems }: { props: ChatProps, threadItems: any[] }) {
    const activeSession = props.sessions?.sessions?.find((row) => row.key === props.sessionKey);
    const reasoningLevel = activeSession?.reasoningLevel ?? "off";
    const showReasoning = props.showThinking && reasoningLevel !== "off";
    const { assistantName, assistantAvatar } = props;
    const assistantIdentity = { name: assistantName, avatar: assistantAvatar };

    return (
        <div
            className="chat-thread"
            role="log"
            aria-live="polite"
            onScroll={(event) => props.onChatScroll?.(event.nativeEvent)}
            style={{ height: '100%', overflowY: 'auto', padding: 16 }}
        >
            {props.loading ? <div className="muted"><Spin /> Loading chat…</div> : null}
            {threadItems.map((item) => {
              if (item.kind === "divider") {
                return (
                  <div key={item.key} className="chat-divider" style={{ textAlign: 'center', margin: '16px 0', color: '#999' }}>
                    <span>{item.label}</span>
                  </div>
                );
              }

              if (item.kind === "reading-indicator") {
                return (
                  <React.Fragment key={item.key}>
                    {renderReadingIndicatorGroup(assistantIdentity)}
                  </React.Fragment>
                );
              }

              if (item.kind === "stream") {
                return (
                  <React.Fragment key={item.key}>
                    {renderStreamingGroup(
                      item.text,
                      item.startedAt,
                      props.onOpenSidebar,
                      assistantIdentity,
                    )}
                  </React.Fragment>
                );
              }

              if (item.kind === "group") {
                return (
                  <React.Fragment key={item.key}>
                    {renderMessageGroup(item, {
                      onOpenSidebar: props.onOpenSidebar,
                      showReasoning,
                      assistantName: props.assistantName,
                      assistantAvatar: assistantIdentity.avatar,
                    })}
                  </React.Fragment>
                );
              }

              return null;
            })}
        </div>
    );
}

const CHAT_HISTORY_RENDER_LIMIT = 200;

function groupMessages(items: ChatItem[]): Array<ChatItem | MessageGroup> {
  const result: Array<ChatItem | MessageGroup> = [];
  let currentGroup: MessageGroup | null = null;

  for (const item of items) {
    if (item.kind !== "message") {
      if (currentGroup) {
        result.push(currentGroup);
        currentGroup = null;
      }
      result.push(item);
      continue;
    }

    const normalized = normalizeMessage(item.message);
    const role = normalizeRoleForGrouping(normalized.role);
    const timestamp = normalized.timestamp || Date.now();

    if (!currentGroup || currentGroup.role !== role) {
      if (currentGroup) {
        result.push(currentGroup);
      }
      currentGroup = {
        kind: "group",
        key: `group:${role}:${item.key}`,
        role,
        messages: [{ message: item.message, key: item.key }],
        timestamp,
        isStreaming: false,
      };
    } else {
      currentGroup.messages.push({ message: item.message, key: item.key });
    }
  }

  if (currentGroup) {
    result.push(currentGroup);
  }
  return result;
}

function buildChatItems(props: ChatProps): Array<ChatItem | MessageGroup> {
  const items: ChatItem[] = [];
  const history = Array.isArray(props.messages) ? props.messages : [];
  const tools = Array.isArray(props.toolMessages) ? props.toolMessages : [];
  const historyStart = Math.max(0, history.length - CHAT_HISTORY_RENDER_LIMIT);
  if (historyStart > 0) {
    items.push({
      kind: "message",
      key: "chat:history:notice",
      message: {
        role: "system",
        content: `Showing last ${CHAT_HISTORY_RENDER_LIMIT} messages (${historyStart} hidden).`,
        timestamp: Date.now(),
      },
    });
  }
  for (let i = historyStart; i < history.length; i++) {
    const msg = history[i];
    const normalized = normalizeMessage(msg);
    const raw = msg as Record<string, unknown>;
    const marker = raw.__openclaw as Record<string, unknown> | undefined;
    if (marker && marker.kind === "compaction") {
      items.push({
        kind: "divider",
        key:
          typeof marker.id === "string"
            ? `divider:compaction:${marker.id}`
            : `divider:compaction:${normalized.timestamp}:${i}`,
        label: "Compaction",
        timestamp: normalized.timestamp ?? Date.now(),
      });
      continue;
    }

    if (!props.showThinking && normalized.role.toLowerCase() === "toolresult") {
      continue;
    }

    items.push({
      kind: "message",
      key: messageKey(msg, i),
      message: msg,
    });
  }
  if (props.showThinking) {
    for (let i = 0; i < tools.length; i++) {
      items.push({
        kind: "message",
        key: messageKey(tools[i], i + history.length),
        message: tools[i],
      });
    }
  }

  if (props.stream !== null) {
    const key = `stream:${props.sessionKey}:${props.streamStartedAt ?? "live"}`;
    if (props.stream.trim().length > 0) {
      items.push({
        kind: "stream",
        key,
        text: props.stream,
        startedAt: props.streamStartedAt ?? Date.now(),
      });
    } else {
      items.push({ kind: "reading-indicator", key });
    }
  }

  return groupMessages(items);
}

function messageKey(message: unknown, index: number): string {
  const m = message as Record<string, unknown>;
  const toolCallId = typeof m.toolCallId === "string" ? m.toolCallId : "";
  if (toolCallId) {
    return `tool:${toolCallId}`;
  }
  const id = typeof m.id === "string" ? m.id : "";
  if (id) {
    return `msg:${id}`;
  }
  const messageId = typeof m.messageId === "string" ? m.messageId : "";
  if (messageId) {
    return `msg:${messageId}`;
  }
  const timestamp = typeof m.timestamp === "number" ? m.timestamp : null;
  const role = typeof m.role === "string" ? m.role : "unknown";
  if (timestamp != null) {
    return `msg:${role}:${timestamp}:${index}`;
  }
  return `msg:${role}:${index}`;
}
