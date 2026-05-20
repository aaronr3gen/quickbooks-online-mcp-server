#!/usr/bin/env node

import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { QuickbooksMCPServer } from "./server/qbo-mcp-server.js";
import { RegisterTool } from "./helpers/register-tool.js";
import { ControlledJournalWorkflowTools } from "./tools/controlled-journal-workflow.tool.js";
import { ControlledMasterDataTools } from "./tools/controlled-master-data.tool.js";

const main = async () => {
  const server = QuickbooksMCPServer.GetServer();

  for (const tool of ControlledJournalWorkflowTools) {
    RegisterTool(server, tool);
  }

  for (const tool of ControlledMasterDataTools) {
    RegisterTool(server, tool);
  }

  const transport = new StdioServerTransport();
  await server.connect(transport);
};

main().catch((error) => {
  console.error("Error:", error);
  process.exit(1);
});
