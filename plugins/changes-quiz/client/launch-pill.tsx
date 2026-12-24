import { type PluginComposerPillItemProps, useWorkspaceLayout } from "@getpaseo/plugin/client";
import { ComposerPill } from "@getpaseo/plugin/client/ui";
import { openLauncher } from "./launcher-panel";

export function LaunchPill({ workspaceId, agentId }: PluginComposerPillItemProps) {
  const layout = useWorkspaceLayout(workspaceId);
  return <ComposerPill icon="ListChecks" label="Changes Quiz" onPress={() => openLauncher(layout, agentId)} />;
}
