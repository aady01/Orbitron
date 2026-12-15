// @ts-ignore
import Handlebars from "handlebars/dist/handlebars.js";
import { NonRetriableError } from "inngest";
import { generateText } from "ai";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import type { NodeExecutor } from "@/features/executions/types";
import { geminiChannel } from "@/inngest/channels/gemini";
import { inngest } from "@/inngest/client";
import { CredentialType } from "@/generated/prisma";
import { resolveCredentialSecret } from "@/features/credentials/server/credential-vault";

Handlebars.registerHelper("json", (context: any) => {
  const jsonString = JSON.stringify(context, null, 2);
  const safeString = new Handlebars.SafeString(jsonString);

  return safeString;
});

type GeminiData = {
  variableName?: string;
  credentialId?: string;
  systemPrompt?: string;
  userPrompt?: string;
};

const GEMINI_FALLBACK_MODELS = [
  "gemini-3.7-flash",
  "gemini-flash-lite-latest",
  "gemini-3.1-flash-lite",
  "gemini-flash-latest",
];

const isRetryableGeminiError = (error: unknown) => {
  const candidate = error as {
    statusCode?: number;
    status?: number;
    name?: string;
    message?: string;
    isRetryable?: boolean;
  };

  if (candidate.isRetryable === true) return true;
  if (candidate.isRetryable === false) return false;

  const status = candidate.statusCode ?? candidate.status;
  if (status && [408, 429, 500, 502, 503, 504].includes(status)) {
    return true;
  }

  if (candidate.name === "TimeoutError" || candidate.name === "AbortError") {
    return true;
  }

  const message = String(candidate.message ?? "").toLowerCase();
  return /high demand|overloaded|unavailable|timed? ?out|timeout|temporar/.test(
    message,
  );
};

export const geminiExecutor: NodeExecutor<GeminiData> = async ({
  data,
  nodeId,
  ownerId,
  context,
  step,
}) => {
  // Non-durable publish for transient "loading" status
  await inngest.realtime.publish(geminiChannel.status, {
    nodeId,
    status: "loading",
  });

  if (!data.variableName) {
    await step.realtime.publish(`gemini-${nodeId}-error-var`, geminiChannel.status, {
      nodeId,
      status: "error",
    });
    throw new NonRetriableError("Gemini node: Variable name is missing");
  }

  if (!data.credentialId) {
    await step.realtime.publish(`gemini-${nodeId}-error-cred`, geminiChannel.status, {
      nodeId,
      status: "error",
    });
    throw new NonRetriableError("Gemini node: Credential is required");
  }

  if (!data.userPrompt) {
    await step.realtime.publish(`gemini-${nodeId}-error-prompt`, geminiChannel.status, {
      nodeId,
      status: "error",
    });
    throw new NonRetriableError("Gemini node: User prompt is missing");
  }

  const systemPrompt = data.systemPrompt
    ? Handlebars.compile(data.systemPrompt)(context)
    : "You are a helpful assistant.";
  const userPrompt = Handlebars.compile(data.userPrompt)(context);

  const credential = await step.run(`gemini-${nodeId}-get-credential`, () => {
    return resolveCredentialSecret({
      credentialId: data.credentialId!,
      ownerId,
      expectedType: CredentialType.GEMINI,
    });
  });

  if (!credential.ok) {
    await step.realtime.publish(`gemini-${nodeId}-error-credential`, geminiChannel.status, {
      nodeId,
      status: "error",
    });
    throw new NonRetriableError(`Gemini node: ${credential.message}`);
  }

  const google = createGoogleGenerativeAI({
    apiKey: credential.secret,
  });

  try {
    const result = await step.run(`gemini-${nodeId}-execute`, async () => {
      let lastError: unknown;

      for (const modelName of GEMINI_FALLBACK_MODELS) {
        try {
          const response = await generateText({
            model: google(modelName),
            system: systemPrompt,
            prompt: userPrompt,
            maxRetries: 0,
            abortSignal: AbortSignal.timeout(25_000),
            experimental_telemetry: {
              isEnabled: true,
              recordInputs: true,
              recordOutputs: true,
            },
          });

          const text = response.text || "";

          return {
            ...context,
            [data.variableName!]: {
              text,
            },
          };
        } catch (error) {
          lastError = error;
          if (!isRetryableGeminiError(error)) {
            throw error;
          }
        }
      }

      throw lastError;
    });

    // Durable publish for "success" — memoized, won't re-fire on retry
    await step.realtime.publish(`gemini-${nodeId}-success`, geminiChannel.status, {
      nodeId,
      status: "success",
    });

    return result;
  } catch (error) {
    // Durable publish for "error" — memoized
    await step.realtime.publish(`gemini-${nodeId}-error-catch`, geminiChannel.status, {
      nodeId,
      status: "error",
    });
    throw error;
  }
};
