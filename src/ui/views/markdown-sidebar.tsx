import { icons } from "../icons.tsx";
import { toSanitizedMarkdownHtml } from "../markdown.ts";

export type MarkdownSidebarProps = {
  content: string | null;
  error: string | null;
  onClose: () => void;
  onViewRawText: () => void;
};

export function renderMarkdownSidebar(props: MarkdownSidebarProps) {
  return (
    <div className="sidebar-panel">
      <div className="sidebar-header">
        <div className="sidebar-title">Tool Output</div>
        <button onClick={props.onClose} className="btn" title="Close sidebar">
          {icons.x}
        </button>
      </div>
      <div className="sidebar-content">
        {props.error ? (
          <>
            <div className="callout danger">{props.error}</div>
            <button
              onClick={props.onViewRawText}
              className="btn"
              style={{ marginTop: 12 }}
            >
              View Raw Text
            </button>
          </>
        ) : props.content ? (
          <div
            className="sidebar-markdown"
            dangerouslySetInnerHTML={{ __html: toSanitizedMarkdownHtml(props.content) }}
          />
        ) : (
          <div className="muted">No content available</div>
        )}
      </div>
    </div>
  );
}
