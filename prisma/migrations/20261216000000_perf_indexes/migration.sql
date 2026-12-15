-- Performance indexes for the queries used by the dashboard and workflow engine.
-- IF NOT EXISTS keeps this safe to apply on databases that already have some indexes.

CREATE INDEX IF NOT EXISTS "Session_userId_idx" ON "session"("userId");
CREATE INDEX IF NOT EXISTS "Account_userId_idx" ON "account"("userId");
CREATE INDEX IF NOT EXISTS "Verification_identifier_idx" ON "verification"("identifier");

CREATE INDEX IF NOT EXISTS "Credential_userId_updatedAt_idx" ON "Credential"("userId", "updatedAt");
CREATE INDEX IF NOT EXISTS "Workflow_userId_updatedAt_idx" ON "Workflow"("userId", "updatedAt");

CREATE INDEX IF NOT EXISTS "Node_workflowId_idx" ON "Node"("workflowId");
CREATE INDEX IF NOT EXISTS "Node_credentialId_idx" ON "Node"("credentialId");

CREATE INDEX IF NOT EXISTS "Connection_workflowId_idx" ON "Connection"("workflowId");
CREATE INDEX IF NOT EXISTS "Connection_fromNodeId_idx" ON "Connection"("fromNodeId");
CREATE INDEX IF NOT EXISTS "Connection_toNodeId_idx" ON "Connection"("toNodeId");

CREATE INDEX IF NOT EXISTS "Execution_workflowId_startedAt_idx" ON "Execution"("workflowId", "startedAt" DESC);
