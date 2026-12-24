import {
  type PluginWorkspaceLayout,
  type PluginWorkspacePanelProps,
  useRpc,
  useWorkspace,
  useWorkspaceLayout,
} from "@getpaseo/plugin/client";
import { ExternalLink, Loading } from "@getpaseo/plugin/client/ui";
import { useMutation } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { Pressable, ScrollView, Text } from "react-native";
import { z } from "zod";
import { openReviewRpc, rememberTabRpc } from "../shared/open-review";

export const launcherParams = z.object({ agentId: z.string().optional() });

export function openLauncher(layout: PluginWorkspaceLayout, agentId?: string) {
  layout.open({ panelId: "launcher", params: { agentId } });
}

function browserTabIds(layout: PluginWorkspaceLayout) {
  return layout
    .get()
    .tabs.filter((tab) => tab.panelId === "paseo/browser")
    .map((tab) => tab.id);
}

export function LauncherPanel({
  theme,
  layout: screen,
  navigation,
  workspaceId,
  params,
  revision,
  tab,
}: PluginWorkspacePanelProps<z.infer<typeof launcherParams>>) {
  const directory = useWorkspace(workspaceId, (workspace) => workspace.directory);
  const layout = useWorkspaceLayout(workspaceId);
  const openReview = useRpc(openReviewRpc);
  const rememberTab = useRpc(rememberTabRpc);
  // Bumped by a newer start and by unmounting; an older start then does nothing.
  const latestAttempt = useRef(0);
  const startedRevision = useRef<number>(undefined);

  const launch = useMutation({
    /** Resolves to a URL only when it has to be shown as a link. */
    mutationFn: async ({ directory, attempt }: { directory: string; attempt: number }) => {
      const { agentId } = params;
      const { url, tabId } = await openReview({ workspaceId, directory, agentId });
      if (attempt !== latestAttempt.current) return null;
      if (tabId && layout.get().tabs.some((open) => open.id === tabId)) {
        layout.focus(tabId);
      } else if (navigation?.openBrowser) {
        const before = new Set(browserTabIds(layout));
        navigation.openBrowser({ url, workspaceId });
        const opened = browserTabIds(layout).find((id) => !before.has(id));
        // Without it, the next press opens a second tab; that is no reason to fail this one.
        if (opened) rememberTab({ workspaceId, agentId, tabId: opened }).catch(console.warn);
      } else {
        return url;
      }
      layout.close(tab.id);
      return null;
    },
  });
  const { mutate } = launch;
  const start = useCallback(
    (directory: string) => mutate({ directory, attempt: ++latestAttempt.current }),
    [mutate],
  );

  useEffect(
    () => () => {
      latestAttempt.current += 1;
    },
    [],
  );
  useEffect(() => {
    if (directory === null || startedRevision.current === revision) return;
    startedRevision.current = revision;
    start(directory);
  }, [directory, revision, start]);

  const styles = useMemo(
    () => ({
      screen: { flex: 1, backgroundColor: theme.colors.surface0 },
      content: { padding: screen.compact ? 16 : 24, gap: 12, alignItems: "flex-start" as const },
      text: { color: theme.colors.foreground },
      note: { color: theme.colors.foregroundMuted },
      link: { color: theme.colors.accent },
      button: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 6, backgroundColor: theme.colors.accent },
      buttonText: { color: theme.colors.accentForeground },
    }),
    [theme, screen.compact],
  );

  if (directory === null || (!launch.error && !launch.data)) return <Loading />;
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {launch.error ? (
        <>
          <Text selectable style={styles.text}>
            {launch.error.message}
          </Text>
          <Pressable accessibilityRole="button" style={styles.button} onPress={() => start(directory)}>
            <Text style={styles.buttonText}>Retry</Text>
          </Pressable>
        </>
      ) : launch.data ? (
        <>
          <ExternalLink href={launch.data}>
            <Text style={styles.link}>Open Changes Quiz</Text>
          </ExternalLink>
          <Text style={styles.note}>This link works only on the machine that runs the Paseo daemon.</Text>
        </>
      ) : null}
    </ScrollView>
  );
}
