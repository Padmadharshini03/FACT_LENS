import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import { CaseProvider } from "./lib/CaseContext";
import { ToastProvider } from "./lib/toast";
import { AuthProvider } from "./lib/auth";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
      <CaseProvider>
        <ToastProvider>
          <App />
        </ToastProvider>
      </CaseProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
