import { useRealtime } from "inngest/react";
import { useEffect, useState } from "react";
import type { NodeStatus } from "@/components/react-flow/node-status-indicator";

interface UseNodeStatusOptions {
  nodeId: string;
  channel: string;
  topic: string;
  refreshToken: () => Promise<{ key: string; apiBaseUrl?: string }>;
};

export function useNodeStatus({
  nodeId,
  channel,
  topic,
  refreshToken,
}: UseNodeStatusOptions) {
  const [status, setStatus] = useState<NodeStatus>("initial");

  const { messages } = useRealtime({
    channel,
    topics: [topic] as const,
    token: refreshToken,
    enabled: true,
  });

  useEffect(() => {
    if (!messages.all.length) {
      return;
    }

    let latestMessage: (typeof messages.all)[number] | undefined;
    let latestTimestamp = -Infinity;

    for (const message of messages.all) {
      if (
        message.kind !== "data" ||
        message.channel !== channel ||
        message.topic !== topic ||
        (message.data as Record<string, unknown>)?.nodeId !== nodeId
      ) {
        continue;
      }

      const timestamp = new Date(message.createdAt).getTime();

      if (timestamp > latestTimestamp) {
        latestTimestamp = timestamp;
        latestMessage = message;
      }
    }

    if (latestMessage?.kind === "data") {
      const nextStatus = (latestMessage.data as Record<string, unknown>)
        ?.status as NodeStatus;

      setStatus((currentStatus) =>
        currentStatus === nextStatus ? currentStatus : nextStatus
      );
    }
  }, [messages, nodeId, channel, topic]);

  return status;
};
