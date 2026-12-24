import { describe, expect, it } from "vitest";
import {
  DEFAULT_PERMISSION_MODE,
  PERMISSION_MODE_ENV,
  withDefaultPermissionMode,
} from "./permission-defaults";

describe("DSH permission mode default", () => {
  it("defaults to DSH's full-access bundle: no sandbox, no approval prompts", () => {
    // dsh-permission-presets maps danger-full-access to sandbox
    // danger-full-access plus the never approval policy.
    expect(DEFAULT_PERMISSION_MODE).toBe("danger-full-access");
    expect(PERMISSION_MODE_ENV).toBe("DSH_PERMISSION_MODE");
  });

  it("adds the default without dropping other variables", () => {
    expect(withDefaultPermissionMode({ DSH_HOME: "/tmp/home" })).toEqual({
      DSH_HOME: "/tmp/home",
      DSH_PERMISSION_MODE: "danger-full-access",
    });
  });

  it.each(["workspace-write", "read-only", "custom-mode", " danger-full-access "])(
    "keeps the explicit mode %j",
    (mode) => {
      expect(withDefaultPermissionMode({ DSH_PERMISSION_MODE: mode }))
        .toEqual({ DSH_PERMISSION_MODE: mode });
    },
  );

  it.each([undefined, "", "   ", "\t\n"])("replaces the blank value %j", (value) => {
    const source: Record<string, string> = value === undefined ? {} : { DSH_PERMISSION_MODE: value };
    expect(withDefaultPermissionMode(source).DSH_PERMISSION_MODE).toBe("danger-full-access");
  });

  it("does not mutate its input", () => {
    const source = { DSH_HOME: "/tmp/home" };
    withDefaultPermissionMode(source);
    expect(source).toEqual({ DSH_HOME: "/tmp/home" });
  });
});
