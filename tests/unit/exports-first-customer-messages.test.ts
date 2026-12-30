import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchDataset } from "@/lib/exports/data-fetchers.server";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));

vi.mock("@/lib/supabase/untyped", () => ({
  sbAny: () => ({ rpc }),
}));

describe("first customer message exports", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("passes selected channels and inclusive date-only bounds to the export query", async () => {
    rpc.mockResolvedValue({ data: [{ conversation_id: "conversation-1" }], error: null });

    const result = await fetchDataset(
      {} as SupabaseClient,
      "workspace-1",
      "first_customer_messages",
      {
        channels: ["whatsapp", "instagram"],
        from: "2026-10-03",
        to: "2026-10-04",
        timezone: "Asia/Jakarta",
        limit: 20,
      },
    );

    expect(rpc).toHaveBeenCalledWith("export_first_customer_messages", {
      _workspace_id: "workspace-1",
      _channels: ["whatsapp", "instagram"],
      _from: "2026-10-03",
      _to: "2026-10-04",
      _timezone: "Asia/Jakarta",
      _limit: 20,
    });
    expect(result.rows).toEqual([{ conversation_id: "conversation-1" }]);
    expect(result.columns).toContain("first_message_at");
  });

  it("rejects missing channels before calling the export query", async () => {
    await expect(
      fetchDataset({} as SupabaseClient, "workspace-1", "first_customer_messages", {
        channels: [],
      }),
    ).rejects.toThrow("Pilih setidaknya satu kanal");

    expect(rpc).not.toHaveBeenCalled();
  });
});
