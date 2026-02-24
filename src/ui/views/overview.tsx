import { Card, Input, Button, Select, Row, Col, Statistic, Alert, Space, Typography, Divider } from "antd";
import { ReloadOutlined, ApiOutlined, CheckCircleOutlined, CloseCircleOutlined } from "@ant-design/icons";
import { ConnectErrorDetailCodes } from "../../gateway/protocol/connect-error-details.js";
import { t, i18n } from "../../i18n/index.ts";
import { formatRelativeTimestamp, formatDurationHuman } from "../format.ts";
import type { GatewayHelloOk } from "../gateway.ts";
import type { UiSettings } from "../storage.ts";
import { shouldShowPairingHint } from "./overview-hints.ts";

const { Text, Link } = Typography;

export type OverviewProps = {
  connected: boolean;
  hello: GatewayHelloOk | null;
  settings: UiSettings;
  password: string;
  lastError: string | null;
  lastErrorCode: string | null;
  lastChannelsRefresh: number | null;
  onSettingsChange: (next: UiSettings) => void;
  onPasswordChange: (next: string) => void;
  onSessionKeyChange: (next: string) => void;
  onConnect: () => void;
  onRefresh: () => void;
};

export function renderOverview(props: OverviewProps) {
  // Safe guard for props
  if (!props || !props.settings) {
    return <Alert title="Error: Invalid props passed to Overview" type="error" />;
  }
  return <Overview {...props} />;
}

function Overview(props: OverviewProps) {
  const snapshot = props.hello?.snapshot as
    | {
        uptimeMs?: number;
        policy?: { tickIntervalMs?: number };
        authMode?: "none" | "token" | "password" | "trusted-proxy";
      }
    | undefined;
  const uptime = snapshot?.uptimeMs ? formatDurationHuman(snapshot.uptimeMs) : t("common.na");
  const tick = snapshot?.policy?.tickIntervalMs
    ? `${snapshot.policy.tickIntervalMs}ms`
    : t("common.na");
  const authMode = snapshot?.authMode;
  const isTrustedProxy = authMode === "trusted-proxy";

  const pairingHint = (() => {
    if (!shouldShowPairingHint(props.connected, props.lastError, props.lastErrorCode)) {
      return null;
    }
    return (
      <div className="muted" style={{ marginTop: 8 }}>
        <Text type="secondary">{t("overview.pairing.hint")}</Text>
        <div style={{ marginTop: 6 }}>
          <Text code>openclaw devices list</Text>
          <br />
          <Text code>openclaw devices approve &lt;requestId&gt;</Text>
        </div>
        <div style={{ marginTop: 6, fontSize: 12 }}><Text type="secondary">{t("overview.pairing.mobileHint")}</Text></div>
        <div style={{ marginTop: 6 }}>
          <Link
            href="https://docs.openclaw.ai/web/control-ui#device-pairing-first-connection"
            target="_blank"
            rel="noreferrer"
            title="Device pairing docs (opens in new tab)"
          >
            Docs: Device pairing
          </Link>
        </div>
      </div>
    );
  })();

  const authHint = (() => {
    if (props.connected || !props.lastError) {
      return null;
    }
    const lower = props.lastError.toLowerCase();
    const authRequiredCodes = new Set<string>([
      ConnectErrorDetailCodes.AUTH_REQUIRED,
      ConnectErrorDetailCodes.AUTH_TOKEN_MISSING,
      ConnectErrorDetailCodes.AUTH_PASSWORD_MISSING,
      ConnectErrorDetailCodes.AUTH_TOKEN_NOT_CONFIGURED,
      ConnectErrorDetailCodes.AUTH_PASSWORD_NOT_CONFIGURED,
    ]);
    const authFailureCodes = new Set<string>([
      ...authRequiredCodes,
      ConnectErrorDetailCodes.AUTH_UNAUTHORIZED,
      ConnectErrorDetailCodes.AUTH_TOKEN_MISMATCH,
      ConnectErrorDetailCodes.AUTH_PASSWORD_MISMATCH,
      ConnectErrorDetailCodes.AUTH_DEVICE_TOKEN_MISMATCH,
      ConnectErrorDetailCodes.AUTH_RATE_LIMITED,
      ConnectErrorDetailCodes.AUTH_TAILSCALE_IDENTITY_MISSING,
      ConnectErrorDetailCodes.AUTH_TAILSCALE_PROXY_MISSING,
      ConnectErrorDetailCodes.AUTH_TAILSCALE_WHOIS_FAILED,
      ConnectErrorDetailCodes.AUTH_TAILSCALE_IDENTITY_MISMATCH,
    ]);
    const authFailed = props.lastErrorCode
      ? authFailureCodes.has(props.lastErrorCode)
      : lower.includes("unauthorized") || lower.includes("connect failed");
    if (!authFailed) {
      return null;
    }
    const hasToken = Boolean(props.settings.token.trim());
    const hasPassword = Boolean(props.password.trim());
    const isAuthRequired = props.lastErrorCode
      ? authRequiredCodes.has(props.lastErrorCode)
      : !hasToken && !hasPassword;
    if (isAuthRequired) {
      return (
        <div className="muted" style={{ marginTop: 8 }}>
          <Text type="secondary">{t("overview.auth.required")}</Text>
          <div style={{ marginTop: 6 }}>
            <Text code>openclaw dashboard --no-open</Text> → tokenized URL
            <br />
            <Text code>openclaw doctor --generate-gateway-token</Text> → set token
          </div>
          <div style={{ marginTop: 6 }}>
            <Link
              href="https://docs.openclaw.ai/web/dashboard"
              target="_blank"
              rel="noreferrer"
              title="Control UI auth docs (opens in new tab)"
            >
              Docs: Control UI auth
            </Link>
          </div>
        </div>
      );
    }
    return (
      <div className="muted" style={{ marginTop: 8 }}>
        <Text type="secondary">{t("overview.auth.failed", { command: "openclaw dashboard --no-open" })}</Text>
        <div style={{ marginTop: 6 }}>
          <Link
            href="https://docs.openclaw.ai/web/dashboard"
            target="_blank"
            rel="noreferrer"
            title="Control UI auth docs (opens in new tab)"
          >
            Docs: Control UI auth
          </Link>
        </div>
      </div>
    );
  })();

  const insecureContextHint = (() => {
    if (props.connected || !props.lastError) {
      return null;
    }
    const isSecureContext = typeof window !== "undefined" ? window.isSecureContext : true;
    if (isSecureContext) {
      return null;
    }
    const lower = props.lastError.toLowerCase();
    const insecureContextCode =
      props.lastErrorCode === ConnectErrorDetailCodes.CONTROL_UI_DEVICE_IDENTITY_REQUIRED ||
      props.lastErrorCode === ConnectErrorDetailCodes.DEVICE_IDENTITY_REQUIRED;
    if (
      !insecureContextCode &&
      !lower.includes("secure context") &&
      !lower.includes("device identity required")
    ) {
      return null;
    }
    return (
      <div className="muted" style={{ marginTop: 8 }}>
        <Text type="secondary">{t("overview.insecure.hint", { url: "http://127.0.0.1:18789" })}</Text>
        <div style={{ marginTop: 6 }}>
          <Text type="secondary">{t("overview.insecure.stayHttp", { config: "gateway.controlUi.allowInsecureAuth: true" })}</Text>
        </div>
        <div style={{ marginTop: 6 }}>
          <Link
            href="https://docs.openclaw.../../gateway/tailscale"
            target="_blank"
            rel="noreferrer"
            title="Tailscale Serve docs (opens in new tab)"
          >
            Docs: Tailscale Serve
          </Link>
          <span className="muted"> · </span>
          <Link
            href="https://docs.openclaw.ai/web/control-ui#insecure-http"
            target="_blank"
            rel="noreferrer"
            title="Insecure HTTP docs (opens in new tab)"
          >
            Docs: Insecure HTTP
          </Link>
        </div>
      </div>
    );
  })();

  const currentLocale = i18n.getLocale() || "en";
  
  const languageOptions = [
    { value: "en", label: t("languages.en") },
    { value: "zh-CN", label: t("languages.zhCN") },
    { value: "zh-TW", label: t("languages.zhTW") },
    { value: "pt-BR", label: t("languages.ptBR") },
  ];

  return (
    <Row gutter={[16, 16]}>
      <Col span={12} xs={24} md={12}>
        <Card title={t("overview.access.title")} extra={<Text type="secondary">{t("overview.access.subtitle")}</Text>}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <div style={{ marginBottom: 8 }}><Text strong>{t("overview.access.wsUrl")}</Text></div>
              <Input
                value={props.settings?.gatewayUrl ?? ""}
                onChange={(e) =>
                  props.onSettingsChange({ ...props.settings, gatewayUrl: e.target.value })
                }
                placeholder="ws://100.x.y.z:18789"
                prefix={<ApiOutlined />}
              />
            </div>
            {isTrustedProxy ? null : (
              <>
                <div>
                  <div style={{ marginBottom: 8 }}><Text strong>{t("overview.access.token")}</Text></div>
                  <Input
                    value={props.settings?.token ?? ""}
                    onChange={(e) =>
                      props.onSettingsChange({ ...props.settings, token: e.target.value })
                    }
                    placeholder="OPENCLAW_GATEWAY_TOKEN"
                  />
                </div>
                <div>
                  <div style={{ marginBottom: 8 }}><Text strong>{t("overview.access.password")}</Text></div>
                  <Input.Password
                    value={props.password ?? ""}
                    onChange={(e) => props.onPasswordChange(e.target.value)}
                    placeholder="system or shared password"
                  />
                </div>
              </>
            )}
            <div>
              <div style={{ marginBottom: 8 }}><Text strong>{t("overview.access.sessionKey")}</Text></div>
              <Input value={props.settings?.sessionKey ?? ""} onChange={(e) => props.onSessionKeyChange(e.target.value)} />
            </div>
            <div>
              <div style={{ marginBottom: 8 }}><Text strong>{t("overview.access.language")}</Text></div>
              <Select
                value={currentLocale}
                style={{ width: '100%' }}
                options={languageOptions}
                onChange={(v) => {
                  void i18n.setLocale(v);
                  props.onSettingsChange({ ...props.settings, locale: v });
                }}
              />
            </div>
          </div>
          
          <Divider />
          
          <Space>
            <Button type="primary" onClick={() => props.onConnect()} icon={<ApiOutlined />}>
              {t("common.connect")}
            </Button>
            <Button onClick={() => props.onRefresh()} icon={<ReloadOutlined />}>
              {t("common.refresh")}
            </Button>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {isTrustedProxy ? t("overview.access.trustedProxy") : t("overview.access.connectHint")}
            </Text>
          </Space>
        </Card>
      </Col>

      <Col span={12} xs={24} md={12}>
        <Card title={t("overview.snapshot.title")} extra={<Text type="secondary">{t("overview.snapshot.subtitle")}</Text>}>
          <Row gutter={[16, 16]}>
            <Col span={12}>
              <Statistic
                title={t("overview.snapshot.status")}
                value={props.connected ? t("common.ok") : t("common.offline")}
                valueStyle={{ color: props.connected ? '#3f8600' : '#cf1322' }}
                prefix={props.connected ? <CheckCircleOutlined /> : <CloseCircleOutlined />}
              />
            </Col>
            <Col span={12}>
              <Statistic title={t("overview.snapshot.uptime")} value={uptime} />
            </Col>
            <Col span={12}>
              <Statistic title={t("overview.snapshot.tickInterval")} value={tick} />
            </Col>
            <Col span={12}>
              <Statistic
                title={t("overview.snapshot.lastChannelsRefresh")}
                value={props.lastChannelsRefresh ? formatRelativeTimestamp(props.lastChannelsRefresh) : t("common.na")}
              />
            </Col>
          </Row>
          
          {props.lastError ? (
            <div style={{ marginTop: 24 }}>
              <Alert
                title={props.lastError}
                description={
                   <div>
                      {pairingHint}
                      {authHint}
                      {insecureContextHint}
                   </div>
                }
                type="error"
                showIcon
              />
            </div>
          ) : (
            <div style={{ marginTop: 24 }}>
               <Alert title={t("overview.snapshot.channelsHint")} type="info" showIcon />
            </div>
          )}
        </Card>
      </Col>
    </Row>
  );
}
