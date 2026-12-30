import { describe, expect, it } from "vitest";
import {
  PLATFORM_RUNTIME_FALLBACK,
  type PlatformRuntimeConfig,
} from "@/lib/admin/platform-runtime.functions";
import { validatePlatformSettingValue } from "@/lib/admin/platform-settings-validation";

describe("platform landing page visibility", () => {
  it("keeps the public landing page enabled by default", () => {
    expect(PLATFORM_RUNTIME_FALLBACK.landingPage.enabled).toBe(true);
  });

  it("accepts only a boolean visibility setting", () => {
    expect(validatePlatformSettingValue("landing_visibility", { enabled: false })).toEqual({
      enabled: false,
    });
    expect(() => validatePlatformSettingValue("landing_visibility", { enabled: "false" })).toThrow(
      "enabled: Expected boolean",
    );
  });

  it("adds visibility to the public runtime config without changing other defaults", () => {
    const config: PlatformRuntimeConfig = PLATFORM_RUNTIME_FALLBACK;
    expect(config.landingPage).toEqual({ enabled: true });
    expect(config.maintenance.enabled).toBe(false);
  });
});
