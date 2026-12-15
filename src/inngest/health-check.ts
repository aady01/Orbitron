import { inngest } from "./client";

export const healthCheck = inngest.createFunction(
  {
    id: "orbitron-health-check",
    triggers: [{ event: "orbitron/health.check" as const }],
  },
  async ({ event, step }) => {
    const data = (event.data ?? {}) as { message?: unknown };

    const checkedAt = await step.run("record-check-time", () => {
      return new Date().toISOString();
    });

    const summary = await step.run("build-summary", () => {
      return {
        service: "orbitron",
        status: "ok",
        message:
          typeof data.message === "string" && data.message.length > 0
            ? data.message
            : "Orbitron background functions are ready",
        checkedAt,
      };
    });

    return summary;
  }
);
