import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

const review = { workspaceId: z.string(), agentId: z.string().optional() };

export const openReviewRpc = defineRpc({
  name: "changes-quiz.open",
  input: z.object({ ...review, directory: z.string() }),
  output: z.object({ url: z.string(), tabId: z.string().optional() }),
});

export const rememberTabRpc = defineRpc({
  name: "changes-quiz.remember-tab",
  input: z.object({ ...review, tabId: z.string() }),
  output: z.object({}),
});
