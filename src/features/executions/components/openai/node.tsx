"use client"
import { Node, NodeProps, useReactFlow } from "@xyflow/react"
import dynamic from "next/dynamic"
import { memo, useState } from "react"
import { BaseExecutionNode } from "../base-execution-node"
import type { OpenAiFormValues } from "./dialog"
import { useNodeStatus } from "../../hooks/use-node-status"
import { OPENAI_CHANNEL_NAME } from "@/inngest/channels/constants"
import { fetchOpenAiRealtimeToken } from "./actions"

const OpenAiDialog = dynamic(
  () => import("./dialog").then((mod) => mod.OpenAiDialog),
  { ssr: false }
)

type OpenAiNodeData = {
  variableName?: string;
  credentialId?: string;
  systemPrompt?: string;
  userPrompt?: string;
}

type OpenAiNodeType = Node<OpenAiNodeData>;

export const OpenAiNode = memo((props: NodeProps<OpenAiNodeType>) => {
  const [dialogOpen, setDialogOpen] = useState(false);
  const { setNodes } = useReactFlow();
  const handleOpenSettings = () => setDialogOpen(true)

  const handleSubmit = (values: OpenAiFormValues) => {
    setNodes((nodes) => nodes.map((node) => {
      if (node.id === props.id) {
        return {
          ...node,
          data: {
            ...node.data,
            ...values
          }
        }
      }
      return node
    }))
  }

  const nodeStatus = useNodeStatus({
    nodeId: props.id,
    channel: OPENAI_CHANNEL_NAME,
    topic: "status",
    refreshToken: fetchOpenAiRealtimeToken,
  });

  const nodeData = props.data;
  const description = nodeData?.userPrompt
    ? `gpt-4: ${nodeData.userPrompt.slice(0, 50)}...`
    : "Not configured"

  return (
    <>
      <OpenAiDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onSubmit={handleSubmit}
        defaultValues={nodeData}
      />
      <BaseExecutionNode
        {...props}
        id={props.id}
        icon="/logos/openai.svg"
        name="OpenAI"
        status={nodeStatus}
        description={description}
        onSetting={handleOpenSettings}
        onDoubleClick={handleOpenSettings}
      />
    </>
  )
})

OpenAiNode.displayName = "OpenAiNode"
