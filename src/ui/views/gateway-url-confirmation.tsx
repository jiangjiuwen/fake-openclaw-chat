import { Modal, Typography, Alert } from "antd";
import type { AppViewState } from "../app-view-state.ts";

const { Paragraph } = Typography;

export function renderGatewayUrlConfirmation(state: AppViewState) {
  const { pendingGatewayUrl } = state;
  if (!pendingGatewayUrl) {
    return null;
  }

  return (
    <Modal
      title="Change Gateway URL"
      open={true}
      onOk={() => state.handleGatewayUrlConfirm()}
      onCancel={() => state.handleGatewayUrlCancel()}
      okText="Confirm"
      cancelText="Cancel"
    >
      <Paragraph>
        This will reconnect to a different gateway server:
      </Paragraph>
      <Paragraph code copyable>
        {pendingGatewayUrl}
      </Paragraph>
      <Alert
        title="Security Warning"
        description="Only confirm if you trust this URL. Malicious URLs can compromise your system."
        type="warning"
        showIcon
      />
    </Modal>
  );
}
