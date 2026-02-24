import { formatRelativeTimestamp } from "../format.ts";
import { pathForTab } from "../navigation.ts";
import { formatSessionTokens } from "../presenter.ts";
import type { GatewaySessionRow, SessionsListResult } from "../types.ts";

export type SessionsProps = {
  loading: boolean;
  result: SessionsListResult | null;
  error: string | null;
  activeMinutes: string;
  limit: string;
  includeGlobal: boolean;
  includeUnknown: boolean;
  basePath: string;
  onFiltersChange: (next: {
    activeMinutes: string;
    limit: string;
    includeGlobal: boolean;
    includeUnknown: boolean;
  }) => void;
  onRefresh: () => void;
  onPatch: (
    key: string,
    patch: {
      label?: string | null;
      thinkingLevel?: string | null;
      verboseLevel?: string | null;
      reasoningLevel?: string | null;
    },
  ) => void;
  onDelete: (key: string) => void;
};

const THINK_LEVELS = ["", "off", "minimal", "low", "medium", "high", "xhigh"] as const;
const BINARY_THINK_LEVELS = ["", "off", "on"] as const;
const VERBOSE_LEVELS = [
  { value: "", label: "inherit" },
  { value: "off", label: "off (explicit)" },
  { value: "on", label: "on" },
  { value: "full", label: "full" },
] as const;
const REASONING_LEVELS = ["", "off", "on", "stream"] as const;

function normalizeProviderId(provider?: string | null): string {
  if (!provider) {
    return "";
  }
  const normalized = provider.trim().toLowerCase();
  if (normalized === "z.ai" || normalized === "z-ai") {
    return "zai";
  }
  return normalized;
}

function isBinaryThinkingProvider(provider?: string | null): boolean {
  return normalizeProviderId(provider) === "zai";
}

function resolveThinkLevelOptions(provider?: string | null): readonly string[] {
  return isBinaryThinkingProvider(provider) ? BINARY_THINK_LEVELS : THINK_LEVELS;
}

function withCurrentOption(options: readonly string[], current: string): string[] {
  if (!current) {
    return [...options];
  }
  if (options.includes(current)) {
    return [...options];
  }
  return [...options, current];
}

function withCurrentLabeledOption(
  options: readonly { value: string; label: string }[],
  current: string,
): Array<{ value: string; label: string }> {
  if (!current) {
    return [...options];
  }
  if (options.some((option) => option.value === current)) {
    return [...options];
  }
  return [...options, { value: current, label: `${current} (custom)` }];
}

function resolveThinkLevelDisplay(value: string, isBinary: boolean): string {
  if (!isBinary) {
    return value;
  }
  if (!value || value === "off") {
    return value;
  }
  return "on";
}

function resolveThinkLevelPatchValue(value: string, isBinary: boolean): string | null {
  if (!value) {
    return null;
  }
  if (!isBinary) {
    return value;
  }
  if (value === "on") {
    return "low";
  }
  return value;
}

export function renderSessions(props: SessionsProps) {
  const rows = props.result?.sessions ?? [];
  return (
    <section className="card">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div>
          <div className="card-title">Sessions</div>
          <div className="card-sub">Active session keys and per-session overrides.</div>
        </div>
        <button className="btn" disabled={props.loading} onClick={props.onRefresh}>
          {props.loading ? "Loading…" : "Refresh"}
        </button>
      </div>

      <div className="filters" style={{ marginTop: 14 }}>
        <label className="field">
          <span>Active within (minutes)</span>
          <input
            value={props.activeMinutes}
            onChange={(e) =>
              props.onFiltersChange({
                activeMinutes: e.target.value,
                limit: props.limit,
                includeGlobal: props.includeGlobal,
                includeUnknown: props.includeUnknown,
              })
            }
          />
        </label>
        <label className="field">
          <span>Limit</span>
          <input
            value={props.limit}
            onChange={(e) =>
              props.onFiltersChange({
                activeMinutes: props.activeMinutes,
                limit: e.target.value,
                includeGlobal: props.includeGlobal,
                includeUnknown: props.includeUnknown,
              })
            }
          />
        </label>
        <label className="field checkbox">
          <span>Include global</span>
          <input
            type="checkbox"
            checked={props.includeGlobal}
            onChange={(e) =>
              props.onFiltersChange({
                activeMinutes: props.activeMinutes,
                limit: props.limit,
                includeGlobal: e.target.checked,
                includeUnknown: props.includeUnknown,
              })
            }
          />
        </label>
        <label className="field checkbox">
          <span>Include unknown</span>
          <input
            type="checkbox"
            checked={props.includeUnknown}
            onChange={(e) =>
              props.onFiltersChange({
                activeMinutes: props.activeMinutes,
                limit: props.limit,
                includeGlobal: props.includeGlobal,
                includeUnknown: e.target.checked,
              })
            }
          />
        </label>
      </div>

      {props.error ? (
        <div className="callout danger" style={{ marginTop: 12 }}>
          {props.error}
        </div>
      ) : null}

      <div className="muted" style={{ marginTop: 12 }}>
        {props.result ? `Store: ${props.result.path}` : ""}
      </div>

      <div className="table" style={{ marginTop: 16 }}>
        <div className="table-head">
          <div>Key</div>
          <div>Label</div>
          <div>Kind</div>
          <div>Updated</div>
          <div>Tokens</div>
          <div>Thinking</div>
          <div>Verbose</div>
          <div>Reasoning</div>
          <div>Actions</div>
        </div>
        {rows.length === 0 ? (
          <div className="muted">No sessions found.</div>
        ) : (
          rows.map((row) => renderRow(row, props.basePath, props.onPatch, props.onDelete, props.loading))
        )}
      </div>
    </section>
  );
}

function renderRow(
  row: GatewaySessionRow,
  basePath: string,
  onPatch: SessionsProps["onPatch"],
  onDelete: SessionsProps["onDelete"],
  disabled: boolean,
) {
  const updated = row.updatedAt ? formatRelativeTimestamp(row.updatedAt) : "n/a";
  const rawThinking = row.thinkingLevel ?? "";
  const isBinaryThinking = isBinaryThinkingProvider(row.modelProvider);
  const thinking = resolveThinkLevelDisplay(rawThinking, isBinaryThinking);
  const thinkLevels = withCurrentOption(resolveThinkLevelOptions(row.modelProvider), thinking);
  const verbose = row.verboseLevel ?? "";
  const verboseLevels = withCurrentLabeledOption(VERBOSE_LEVELS, verbose);
  const reasoning = row.reasoningLevel ?? "";
  const reasoningLevels = withCurrentOption(REASONING_LEVELS, reasoning);
  const displayName =
    typeof row.displayName === "string" && row.displayName.trim().length > 0
      ? row.displayName.trim()
      : null;
  const label = typeof row.label === "string" ? row.label.trim() : "";
  const showDisplayName = Boolean(displayName && displayName !== row.key && displayName !== label);
  const canLink = row.kind !== "global";
  const chatUrl = canLink ? `${pathForTab("chat", basePath)}?session=${encodeURIComponent(row.key)}` : null;

  return (
    <div className="table-row" key={row.key}>
      <div className="mono session-key-cell">
        {canLink && chatUrl ? <a href={chatUrl} className="session-link">{row.key}</a> : row.key}
        {showDisplayName ? (
          <span className="muted session-key-display-name">{displayName}</span>
        ) : null}
      </div>
      <div>
        <input
          value={row.label ?? ""}
          disabled={disabled}
          placeholder="(optional)"
          onChange={(e) => {
            const value = e.target.value.trim();
            onPatch(row.key, { label: value || null });
          }}
        />
      </div>
      <div>{row.kind}</div>
      <div>{updated}</div>
      <div>{formatSessionTokens(row)}</div>
      <div>
        <select
          disabled={disabled}
          value={thinking}
          onChange={(e) =>
            onPatch(row.key, {
              thinkingLevel: resolveThinkLevelPatchValue(e.target.value, isBinaryThinking),
            })
          }
        >
          {thinkLevels.map((level) => (
            <option key={level} value={level}>
              {level || "inherit"}
            </option>
          ))}
        </select>
      </div>
      <div>
        <select
          disabled={disabled}
          value={verbose}
          onChange={(e) => onPatch(row.key, { verboseLevel: e.target.value || null })}
        >
          {verboseLevels.map((level) => (
            <option key={level.value} value={level.value}>
              {level.label}
            </option>
          ))}
        </select>
      </div>
      <div>
        <select
          disabled={disabled}
          value={reasoning}
          onChange={(e) => onPatch(row.key, { reasoningLevel: e.target.value || null })}
        >
          {reasoningLevels.map((level) => (
            <option key={level} value={level}>
              {level || "inherit"}
            </option>
          ))}
        </select>
      </div>
      <div>
        <button className="btn danger" disabled={disabled} onClick={() => onDelete(row.key)}>
          Delete
        </button>
      </div>
    </div>
  );
}
