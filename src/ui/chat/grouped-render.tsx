import { Fragment } from "react";
import type { AssistantIdentity } from "../assistant-identity.ts";
import { toSanitizedMarkdownHtml } from "../markdown.ts";
import { detectTextDirection } from "../text-direction.ts";
import type { MessageGroup } from "../types/chat-types.ts";
import { renderCopyAsMarkdownButton } from "./copy-as-markdown.tsx";
import {
  extractTextCached,
  extractThinkingCached,
  formatReasoningMarkdown,
} from "./message-extract.ts";
import { isToolResultMessage, normalizeRoleForGrouping } from "./message-normalizer.ts";
import { extractToolCards, renderToolCardSidebar } from "./tool-cards.tsx";

type ImageBlock = {
  url: string;
  alt?: string;
};

function extractImages(message: unknown): ImageBlock[] {
  const m = message as Record<string, unknown>;
  const content = m.content;
  const images: ImageBlock[] = [];

  if (Array.isArray(content)) {
    for (const block of content) {
      if (typeof block !== "object" || block === null) {
        continue;
      }
      const b = block as Record<string, unknown>;

      if (b.type === "image") {
        const source = b.source as Record<string, unknown> | undefined;
        if (source?.type === "base64" && typeof source.data === "string") {
          const data = source.data;
          const mediaType = (source.media_type as string) || "image/png";
          const url = data.startsWith("data:") ? data : `data:${mediaType};base64,${data}`;
          images.push({ url });
        } else if (typeof b.url === "string") {
          images.push({ url: b.url });
        }
      } else if (b.type === "image_url") {
        const imageUrl = b.image_url as Record<string, unknown> | undefined;
        if (typeof imageUrl?.url === "string") {
          images.push({ url: imageUrl.url });
        }
      }
    }
  }

  return images;
}

export function renderReadingIndicatorGroup(assistant?: AssistantIdentity) {
  return (
    <div className="chat-group assistant">
      {renderAvatar("assistant", assistant)}
      <div className="chat-group-messages">
        <div className="chat-bubble chat-reading-indicator" aria-hidden="true">
          <span className="chat-reading-indicator__dots">
            <span></span>
            <span></span>
            <span></span>
          </span>
        </div>
      </div>
    </div>
  );
}

export function renderStreamingGroup(
  text: string,
  startedAt: number,
  onOpenSidebar?: (content: string) => void,
  assistant?: AssistantIdentity,
) {
  const timestamp = new Date(startedAt).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
  const name = assistant?.name ?? "Assistant";

  return (
    <div className="chat-group assistant">
      {renderAvatar("assistant", assistant)}
      <div className="chat-group-messages">
        {renderGroupedMessage(
          {
            role: "assistant",
            content: [{ type: "text", text }],
            timestamp: startedAt,
          },
          { isStreaming: true, showReasoning: false },
          onOpenSidebar,
        )}
        <div className="chat-group-footer">
          <span className="chat-sender-name">{name}</span>
          <span className="chat-group-timestamp">{timestamp}</span>
        </div>
      </div>
    </div>
  );
}

export function renderMessageGroup(
  group: MessageGroup,
  opts: {
    onOpenSidebar?: (content: string) => void;
    showReasoning: boolean;
    assistantName?: string;
    assistantAvatar?: string | null;
  },
) {
  const normalizedRole = normalizeRoleForGrouping(group.role);
  const assistantName = opts.assistantName ?? "Assistant";
  const who =
    normalizedRole === "user"
      ? "You"
      : normalizedRole === "assistant"
        ? assistantName
        : normalizedRole;
  const roleClass =
    normalizedRole === "user" ? "user" : normalizedRole === "assistant" ? "assistant" : "other";
  const timestamp = new Date(group.timestamp).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });

  return (
    <div className={`chat-group ${roleClass}`}>
      {renderAvatar(group.role, {
        name: assistantName,
        avatar: opts.assistantAvatar ?? null,
      })}
      <div className="chat-group-messages">
        {group.messages.map((item, index) => (
          <Fragment key={item.key}>
            {renderGroupedMessage(
              item.message,
              {
                isStreaming: group.isStreaming && index === group.messages.length - 1,
                showReasoning: opts.showReasoning,
              },
              opts.onOpenSidebar,
            )}
          </Fragment>
        ))}
        <div className="chat-group-footer">
          <span className="chat-sender-name">{who}</span>
          <span className="chat-group-timestamp">{timestamp}</span>
        </div>
      </div>
    </div>
  );
}

function renderAvatar(role: string, assistant?: Pick<AssistantIdentity, "name" | "avatar">) {
  const normalized = normalizeRoleForGrouping(role);
  const assistantName = assistant?.name?.trim() || "Assistant";
  const assistantAvatar = typeof assistant?.avatar === "string" ? assistant.avatar.trim() : "";
  const initial =
    normalized === "user"
      ? "U"
      : normalized === "assistant"
        ? assistantName.charAt(0).toUpperCase() || "A"
        : normalized === "tool"
          ? "⚙"
          : "?";
  const className =
    normalized === "user"
      ? "user"
      : normalized === "assistant"
        ? "assistant"
        : normalized === "tool"
          ? "tool"
          : "other";

  if (assistantAvatar && normalized === "assistant") {
    if (isAvatarUrl(assistantAvatar)) {
      return <img className={`chat-avatar ${className}`} src={assistantAvatar} alt={assistantName} />;
    }
    return <div className={`chat-avatar ${className}`}>{assistantAvatar}</div>;
  }

  return <div className={`chat-avatar ${className}`}>{initial}</div>;
}

function isAvatarUrl(value: string): boolean {
  return /^https?:\/\//i.test(value) || /^data:image\//i.test(value) || value.startsWith("/");
}

function renderMessageImages(images: ImageBlock[]) {
  if (images.length === 0) {
    return null;
  }

  return (
    <div className="chat-message-images">
      {images.map((img) => (
        <img
          key={img.url}
          src={img.url}
          alt={img.alt ?? "Attached image"}
          className="chat-message-image"
          onClick={() => window.open(img.url, "_blank")}
        />
      ))}
    </div>
  );
}

function renderGroupedMessage(
  message: unknown,
  opts: { isStreaming: boolean; showReasoning: boolean },
  onOpenSidebar?: (content: string) => void,
) {
  const m = message as Record<string, unknown>;
  const role = typeof m.role === "string" ? m.role : "unknown";
  const isToolResult =
    isToolResultMessage(message) ||
    role.toLowerCase() === "toolresult" ||
    role.toLowerCase() === "tool_result" ||
    typeof m.toolCallId === "string" ||
    typeof m.tool_call_id === "string";

  const toolCards = extractToolCards(message);
  const hasToolCards = toolCards.length > 0;
  const images = extractImages(message);
  const hasImages = images.length > 0;

  const extractedText = extractTextCached(message);
  const extractedThinking =
    opts.showReasoning && role === "assistant" ? extractThinkingCached(message) : null;
  const markdownBase = extractedText?.trim() ? extractedText : null;
  const reasoningMarkdown = extractedThinking ? formatReasoningMarkdown(extractedThinking) : null;
  const markdown = markdownBase;
  const canCopyMarkdown = role === "assistant" && Boolean(markdown?.trim());

  const bubbleClasses = [
    "chat-bubble",
    canCopyMarkdown ? "has-copy" : "",
    opts.isStreaming ? "streaming" : "",
    "fade-in",
  ]
    .filter(Boolean)
    .join(" ");

  const thinkingHtml = reasoningMarkdown ? toSanitizedMarkdownHtml(reasoningMarkdown) : "";
  const markdownHtml = markdown ? toSanitizedMarkdownHtml(markdown) : "";

  if (!markdown && hasToolCards && isToolResult) {
    return (
      <>
        {toolCards.map((card, index) => (
          <Fragment key={`${card.kind}:${card.name}:${index}`}>
            {renderToolCardSidebar(card, onOpenSidebar)}
          </Fragment>
        ))}
      </>
    );
  }

  if (!markdown && !hasToolCards && !hasImages) {
    return null;
  }

  return (
    <div className={bubbleClasses}>
      {canCopyMarkdown ? renderCopyAsMarkdownButton(markdown!) : null}
      {renderMessageImages(images)}
      {reasoningMarkdown ? (
        <div className="chat-thinking" dangerouslySetInnerHTML={{ __html: thinkingHtml }} />
      ) : null}
      {markdown ? (
        <div
          className="chat-text"
          dir={detectTextDirection(markdown)}
          dangerouslySetInnerHTML={{ __html: markdownHtml }}
        />
      ) : null}
      {toolCards.map((card, index) => (
        <Fragment key={`${card.kind}:${card.name}:${index}`}>
          {renderToolCardSidebar(card, onOpenSidebar)}
        </Fragment>
      ))}
    </div>
  );
}
