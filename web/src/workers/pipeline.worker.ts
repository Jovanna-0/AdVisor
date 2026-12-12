/// <reference lib="webworker" />

import { runBrowserPipeline } from "../lib/ml/runPipeline";

self.onmessage = async (event: MessageEvent<{ file: File }>) => {
  try {
    const result = await runBrowserPipeline(
      event.data.file,
      (stage, percent, message) => {
        self.postMessage({
          type: "progress",
          stage,
          percent,
          message,
        });
      }
    );
    self.postMessage({ type: "done", result });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Failed to process the uploaded CSV file.";
    self.postMessage({ type: "error", message });
  }
};
