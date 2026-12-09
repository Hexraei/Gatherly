import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "./styles.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/shell.css";
import "./styles/form.css";
import "./styles/log.css";
import "./styles/overview.css";
import "./styles/timeline.css";
import "./styles/budget.css";
import "./styles/lists.css";
import "./styles/trace.css";
import "./styles/states.css";
import "./styles/print.css";

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
