import "./sentry";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter } from "react-router";
import App from "./App";
import { AuthProvider } from "./components/AuthProvider";
import { isRetryable } from "./lib/errors";
import "./index.css";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Repeat network and server hiccups twice, but not answers that will not change (404, 401).
      retry: (failureCount, error) => failureCount < 2 && isRetryable(error),
    },
  },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <App />
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
