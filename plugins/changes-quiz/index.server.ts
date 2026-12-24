import type { PluginServerContext } from "@getpaseo/plugin/server";
import { ReviewServers } from "./server/review-servers";
import { openReviewRpc, rememberTabRpc } from "./shared/open-review";

export default function contribute(server: PluginServerContext) {
  const reviews = new ReviewServers();
  server.handle(openReviewRpc, (input) => reviews.open(input));
  server.handle(rememberTabRpc, (input) => {
    reviews.rememberTab(input);
    return {};
  });
  server.addHook("agent.archive.after", async ({ agent }) => reviews.stopAgent(agent.id));
  server.addHook("workspace.archive.after", async ({ workspace }) => reviews.stopWorkspace(workspace.id));
  return () => reviews.stopAll();
}
