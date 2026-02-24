import { formatPresenceAge, formatPresenceSummary } from "../presenter.ts";
import type { PresenceEntry } from "../types.ts";

export type InstancesProps = {
  loading: boolean;
  entries: PresenceEntry[];
  lastError: string | null;
  statusMessage: string | null;
  onRefresh: () => void;
};

export function renderInstances(props: InstancesProps) {
  return (
    <section className="card">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div>
          <div className="card-title">Connected Instances</div>
          <div className="card-sub">Presence beacons from the gateway and clients.</div>
        </div>
        <button className="btn" disabled={props.loading} onClick={props.onRefresh}>
          {props.loading ? "Loading…" : "Refresh"}
        </button>
      </div>
      {props.lastError ? (
        <div className="callout danger" style={{ marginTop: 12 }}>
          {props.lastError}
        </div>
      ) : null}
      {props.statusMessage ? (
        <div className="callout" style={{ marginTop: 12 }}>
          {props.statusMessage}
        </div>
      ) : null}
      <div className="list" style={{ marginTop: 16 }}>
        {props.entries.length === 0 ? (
          <div className="muted">No instances reported yet.</div>
        ) : (
          props.entries.map((entry, index) => renderEntry(entry, index))
        )}
      </div>
    </section>
  );
}

function renderEntry(entry: PresenceEntry, index: number) {
  const lastInput = entry.lastInputSeconds != null ? `${entry.lastInputSeconds}s ago` : "n/a";
  const mode = entry.mode ?? "unknown";
  const roles = Array.isArray(entry.roles) ? entry.roles.filter(Boolean) : [];
  const scopes = Array.isArray(entry.scopes) ? entry.scopes.filter(Boolean) : [];
  const scopesLabel =
    scopes.length > 0
      ? scopes.length > 3
        ? `${scopes.length} scopes`
        : `scopes: ${scopes.join(", ")}`
      : null;
  return (
    <div className="list-item" key={`${entry.host ?? "unknown"}:${index}`}>
      <div className="list-main">
        <div className="list-title">{entry.host ?? "unknown host"}</div>
        <div className="list-sub">{formatPresenceSummary(entry)}</div>
        <div className="chip-row">
          <span className="chip">{mode}</span>
          {roles.map((role) => (
            <span key={role} className="chip">
              {role}
            </span>
          ))}
          {scopesLabel ? <span className="chip">{scopesLabel}</span> : null}
          {entry.platform ? <span className="chip">{entry.platform}</span> : null}
          {entry.deviceFamily ? <span className="chip">{entry.deviceFamily}</span> : null}
          {entry.modelIdentifier ? <span className="chip">{entry.modelIdentifier}</span> : null}
          {entry.version ? <span className="chip">{entry.version}</span> : null}
        </div>
      </div>
      <div className="list-meta">
        <div>{formatPresenceAge(entry)}</div>
        <div className="muted">Last input {lastInput}</div>
        <div className="muted">Reason {entry.reason ?? ""}</div>
      </div>
    </div>
  );
}
