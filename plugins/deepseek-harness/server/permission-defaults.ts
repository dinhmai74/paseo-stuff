/**
 * DSH takes its permission mode from the documented `DSH_PERMISSION_MODE`
 * launcher variable. `@deepseek-ai/dsh-base` maps that single value onto both
 * knobs: the sandbox policy `mode` and, for `danger-full-access`, the `never`
 * approval policy. `@deepseek-ai/dsh-permission-presets` then pins the matching
 * bundle into every new session, so the variable decides what a fresh session
 * may do before the model runs.
 *
 * This plugin defaults to full access: no DSH file sandbox and no approval
 * prompts. DSH's own default stays one variable away; any value the daemon's
 * provider environment or a session's environment already sets wins, so
 * `workspace-write` or `read-only` restores a confined session and a custom
 * profile can keep reading the variable for its own composition.
 *
 * Existing sessions keep the permission bundle recorded in their own log, so
 * this default affects sessions created after the change.
 */
export const PERMISSION_MODE_ENV = "DSH_PERMISSION_MODE";

/** `dsh-permission-presets` ships this bundle: full file access, no prompts. */
export const DEFAULT_PERMISSION_MODE = "danger-full-access";

/** An explicit, non-blank value wins; otherwise the launch asks for full access. */
export function withDefaultPermissionMode(
  env: Readonly<Record<string, string>>,
): Record<string, string> {
  const current = env[PERMISSION_MODE_ENV];
  if (typeof current === "string" && current.trim() !== "") {
    return { ...env };
  }
  return { ...env, [PERMISSION_MODE_ENV]: DEFAULT_PERMISSION_MODE };
}
