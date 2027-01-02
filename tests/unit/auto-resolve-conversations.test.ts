import { describe, expect, it } from "vitest";
import {
  isConversationEligibleForAutoResolve,
  normalizeAutoResolveSettings,
} from "@/lib/inbox/auto-resolve.server";

describe("auto-resolve conversations", () => {
  it("defaults to disabled with a 6-hour timeout", () => {
    expect(normalizeAutoResolveSettings(undefined)).toEqual({
      enabled: false,
      timeout_minutes: 360,
      require_agent_response: true,
    });
  });

  it("accepts valid settings and clamps invalid timeout values", () => {
    expect(
      normalizeAutoResolveSettings({
        enabled: true,
        timeout_minutes: 720,
        require_agent_response: true,
      }),
    ).toEqual({
      enabled: true,
      timeout_minutes: 720,
      require_agent_response: true,
    });
    expect(
      normalizeAutoResolveSettings({ enabled: true, timeout_minutes: 5 }),
    ).toEqual({
      enabled: true,
      timeout_minutes: 360,
      require_agent_response: true,
    });
  });

  it("does not resolve before 6 hours or after a customer reply", () => {
    const now = Date.parse("2027-01-02T12:00:00.000Z");
    const base = {
      status: "open",
      is_archived: false,
      last_message_from: "agent",
      last_message_at: "2027-01-02T06:00:01.000Z",
    };
    expect(isConversationEligibleForAutoResolve(base, 360, now)).toBe(false);

    expect(
      isConversationEligibleForAutoResolve(
        { ...base, last_message_at: "2027-01-02T06:00:00.000Z" },
        360,
        now,
      ),
    ).toBe(true);

    expect(
      isConversationEligibleForAutoResolve(
        { ...base, last_message_from: "contact" },
        360,
        now,
      ),
    ).toBe(false);
  });

  it("excludes archived, resolved, pending, and snoozed conversations", () => {
    const now = Date.parse("2027-01-02T12:00:00.000Z");
    for (const status of ["resolved", "pending", "snoozed"]) {
      expect(
        isConversationEligibleForAutoResolve(
          {
            status,
            is_archived: false,
            last_message_from: "bot",
            last_message_at: "2027-01-01T00:00:00.000Z",
          },
          360,
          now,
        ),
      ).toBe(false);
    }
    expect(
      isConversationEligibleForAutoResolve(
        {
          status: "open",
          is_archived: true,
          last_message_from: "agent",
          last_message_at: "2027-01-01T00:00:00.000Z",
        },
        360,
        now,
      ),
    ).toBe(false);
  });
});
