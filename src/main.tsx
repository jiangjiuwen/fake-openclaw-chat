import { createRoot } from "react-dom/client";
import { ConfigProvider, App as AntApp } from "antd";
import "./styles.css";
import { App } from "./ui/app.ts";

const root = document.getElementById("root");

if (root) {
  createRoot(root).render(
    <ConfigProvider theme={{ cssVar: { key: 'app' } }}>
      <AntApp>
        <App />
      </AntApp>
    </ConfigProvider>
  );
}
