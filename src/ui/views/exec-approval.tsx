import { Modal, Button, Descriptions, Typography, Space, Tag } from "antd";
import { ExclamationCircleOutlined } from "@ant-design/icons";
import type { AppViewState } from "../app-view-state.ts";

const { Text, Paragraph } = Typography;

function formatRemaining(ms: number): string {
  const remaining = Math.max(0, ms);
  const totalSeconds = Math.floor(remaining / 1000);
  if (totalSeconds < 60) {
    return `${totalSeconds}s`;
  }
  const minutes = Math.floor(totalSeconds / 60);
  if (minutes < 60) {
    return `${minutes}m`;
  }
  const hours = Math.floor(minutes / 60);
  return `${hours}h`;
}

export function renderExecApprovalPrompt(state: AppViewState) {
  const active = state.execApprovalQueue[0];
  if (!active) {
    return null;
  }
  const request = active.request;
  const remainingMs = active.expiresAtMs - Date.now();
  const remaining = remainingMs > 0 ? `expires in ${formatRemaining(remainingMs)}` : "expired";
  const queueCount = state.execApprovalQueue.length;

  return (
    <Modal
      title={
        <Space>
          <ExclamationCircleOutlined style={{ color: '#faad14' }} />
          <span>Exec approval needed</span>
          <Tag color="warning">{remaining}</Tag>
          {queueCount > 1 ? <Tag color="processing">{queueCount} pending</Tag> : null}
        </Space>
      }
      open={true}
      closable={false}
      maskClosable={false}
      footer={
        <Space>
           <Button
             loading={state.execApprovalBusy}
             onClick={() => state.handleExecApprovalDecision("allow-once")}
             type="primary"
           >
             Allow once
           </Button>
           <Button
             loading={state.execApprovalBusy}
             onClick={() => state.handleExecApprovalDecision("allow-always")}
           >
             Always allow
           </Button>
           <Button
             loading={state.execApprovalBusy}
             onClick={() => state.handleExecApprovalDecision("deny")}
             danger
           >
             Deny
           </Button>
        </Space>
      }
    >
      <Paragraph code copyable>
        {request.command}
      </Paragraph>
      
      <Descriptions column={1} size="small" bordered>
        <Descriptions.Item label="Host">{request.host}</Descriptions.Item>
        <Descriptions.Item label="Agent">{request.agentId}</Descriptions.Item>
        <Descriptions.Item label="Session">{request.sessionKey}</Descriptions.Item>
        <Descriptions.Item label="CWD">{request.cwd}</Descriptions.Item>
        <Descriptions.Item label="Resolved">{request.resolvedPath}</Descriptions.Item>
        <Descriptions.Item label="Security">{request.security}</Descriptions.Item>
        <Descriptions.Item label="Ask">{request.ask}</Descriptions.Item>
      </Descriptions>
      
      {state.execApprovalError ? (
        <div style={{ marginTop: 16 }}>
           <Text type="danger">{state.execApprovalError}</Text>
        </div>
      ) : null}
    </Modal>
  );
}
