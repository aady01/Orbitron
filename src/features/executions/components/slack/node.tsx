"use client"
import { Node, NodeProps, useReactFlow } from "@xyflow/react"
import dynamic from "next/dynamic"
import { memo, useState } from "react"
import { BaseExecutionNode } from "../base-execution-node"
import type { SlackFormValues } from "./dialog"
import { useNodeStatus } from "../../hooks/use-node-status"
import { SLACK_CHANNEL_NAME } from "@/inngest/channels/constants"
import { fetchSlackRealtimeToken } from "./actions"

const SlackDialog = dynamic(
  () => import("./dialog").then((mod) => mod.SlackDialog),
  { ssr: false }
)

type SlackNodeData = {
  webhookUrl?: string;
  content?: string;
}

type SlackNodeType = Node<SlackNodeData>;

export const SlackNode = memo((props: NodeProps<SlackNodeType>) => {
  const [dialogOpen, setDialogOpen] = useState(false);
  const { setNodes } = useReactFlow();
  const handleOpenSettings = () => setDialogOpen(true)

  const handleSubmit = (values: SlackFormValues) => {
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
    channel: SLACK_CHANNEL_NAME,
    topic: "status",
    refreshToken: fetchSlackRealtimeToken,
  });

  const nodeData = props.data;
  const description = nodeData?.content
    ? `Send: ${nodeData.content.slice(0, 50)}...`
    : "Not configured"

  return (
    <>
      <SlackDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onSubmit={handleSubmit}
        defaultValues={nodeData}
      />
      <BaseExecutionNode
        {...props}
        id={props.id}
        icon="/logos/slack.svg"
        name="Slack"
        status={nodeStatus}
        description={description}
        onSetting={handleOpenSettings}
        onDoubleClick={handleOpenSettings}
      />
    </>
  )
})

SlackNode.displayName = "SlackNode"
