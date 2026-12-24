import type { PluginClientContext } from "@getpaseo/plugin/client";
import { LaunchPill } from "./client/launch-pill";
import { LauncherPanel, launcherParams, openLauncher } from "./client/launcher-panel";

export default function contribute(client: PluginClientContext) {
  client.addWorkspacePanel({
    id: "launcher",
    title: "Changes Quiz",
    icon: "ListChecks",
    params: launcherParams,
    identity: (params) => params.agentId ?? "",
    Component: LauncherPanel,
  });
  client.addComposerPillItem({ id: "open", title: "Changes Quiz", Component: LaunchPill });
  client.addCommandCenterItem({
    id: "open",
    title: "Open Changes Quiz",
    icon: "ListChecks",
    keywords: ["review", "diff", "quiz"],
    context: "workspace",
    onSelect({ workspaceLayout }) {
      const { tabs, focusedTabId } = workspaceLayout.get();
      const focused = tabs.find((tab) => tab.id === focusedTabId);
      openLauncher(workspaceLayout, focused?.panelId === "paseo/agent" ? String(focused.params.agentId) : undefined);
    },
  });
  return () => {};
}
