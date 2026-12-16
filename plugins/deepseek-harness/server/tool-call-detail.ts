import type {
  AcpToolCallSnapshot,
  AcpTransformer,
} from "@getpaseo/plugin/server/acp";
import type { ProviderToolCallDetail } from "@getpaseo/plugin/server/provider";

type Fields = Readonly<Record<string, unknown>>;

// Paseo 0.20 snapshots carry the call's ACP `content` and accept a `detail` row; the plugin's
// minimum SDK types predate both. On an older Paseo, `detail` is ignored and the row stays as before.
export type DshToolCallSnapshot = AcpToolCallSnapshot & {
  content?: unknown;
  detail?: ProviderToolCallDetail;
};

// dsh-acp reports every tool call with ACP kind "other" and the tool name as its title,
// so Paseo's kind-based rows fall back to raw JSON. dsh's argument names (file_path,
// old_string, workdir) also differ from the ones Paseo's standard rows read, so a kind
// alone is not enough: the row is built here from the dsh arguments.
const DETAIL_BUILDERS: Readonly<
  Record<string, (input: Fields, text: string | undefined) => ProviderToolCallDetail | undefined>
> = {
  bash: (input, text) =>
    withString(input.command, (command) => ({
      type: "shell",
      command,
      cwd: optionalString(input.workdir),
      output: text,
    })),
  read: (input, text) =>
    withString(input.file_path, (filePath) => ({
      type: "read",
      filePath,
      content: text,
      offset: optionalNumber(input.offset),
      limit: optionalNumber(input.limit),
    })),
  read_image: (input) =>
    withString(input.file_path, (filePath) => ({ type: "read", filePath })),
  write: (input) =>
    withString(input.file_path, (filePath) => ({
      type: "write",
      filePath,
      content: optionalString(input.content),
    })),
  edit: (input) =>
    withString(input.file_path, (filePath) => ({
      type: "edit",
      filePath,
      oldString: optionalString(input.old_string),
      newString: optionalString(input.new_string),
    })),
  grep: (input, text) => searchDetail("grep", input, text),
  glob: (input, text) => searchDetail("glob", input, text),
  web_search: (input, text) => {
    const queries = Array.isArray(input.queries)
      ? input.queries.filter((query): query is string => typeof query === "string")
      : [];
    return withString(queries.join(" | "), (query) => ({
      type: "search",
      query,
      toolName: "web_search",
      content: text,
    }));
  },
  web_fetch: (input, text) =>
    withString(input.url, (url) => ({
      type: "fetch",
      url,
      prompt: optionalString(input.prompt),
      result: text,
    })),
};

/** Builds Paseo's typed row for a dsh built-in tool call; other calls keep Paseo's standard row. */
export function dshToolCallDetail(
  call: DshToolCallSnapshot,
): ProviderToolCallDetail | undefined {
  if (call.detail !== undefined || (call.kind !== undefined && call.kind !== "other")) {
    return undefined;
  }
  const build = DETAIL_BUILDERS[call.name ?? call.title];
  const input = asFields(call.input);
  if (build === undefined || input === undefined) return undefined;
  return build(input, contentText(call.content));
}

export const dshToolCallTransformer: AcpTransformer = {
  toolCall(call: DshToolCallSnapshot) {
    const detail = dshToolCallDetail(call);
    return detail === undefined ? call : { ...call, detail };
  },
};

function searchDetail(
  toolName: "grep" | "glob",
  input: Fields,
  text: string | undefined,
): ProviderToolCallDetail | undefined {
  return withString(input.pattern, (query) => ({
    type: "search",
    query,
    toolName,
    content: text,
    filePaths: typeof input.path === "string" ? [input.path] : undefined,
  }));
}

function contentText(content: unknown): string | undefined {
  if (!Array.isArray(content)) return undefined;
  const parts = content.flatMap((block) => {
    const outer = asFields(block);
    const inner = asFields(outer?.content);
    return outer?.type === "content" && inner?.type === "text" && typeof inner.text === "string"
      ? [inner.text]
      : [];
  });
  return parts.length > 0 ? parts.join("\n") : undefined;
}

function asFields(value: unknown): Fields | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Fields)
    : undefined;
}

function withString<T>(value: unknown, build: (text: string) => T): T | undefined {
  return typeof value === "string" && value.length > 0 ? build(value) : undefined;
}

function optionalString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function optionalNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}
