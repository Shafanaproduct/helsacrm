import type { SupabaseClient } from "@supabase/supabase-js";
import { sbAny } from "@/lib/supabase/untyped";

export type AutoResolveSettings = {
  enabled: boolean;
  timeout_minutes: number;
  require_agent_response: true;
};

export const DEFAULT_AUTO_RESOLVE_SETTINGS: AutoResolveSettings = {
  enabled: false,
  timeout_minutes: 360,
  require_agent_response: true,
};

export function normalizeAutoResolveSettings(value: unknown): AutoResolveSettings {
  const v =
    value && typeof value === "object" ? (value as Partial<AutoResolveSettings>) : {};
  const timeout = Number(v.timeout_minutes);
  return {
    enabled: v.enabled === true,
    timeout_minutes:
      Number.isInteger(timeout) && timeout >= 60 && timeout <= 43_200
        ? timeout
        : DEFAULT_AUTO_RESOLVE_SETTINGS.timeout_minutes,
    require_agent_response: true,
  };
}

export type AutoResolveScanResult = {
  settings_scanned: number;
  eligible: number;
  resolved: number;
};

export function isConversationEligibleForAutoResolve(
  conversation: {
    status: string;
    is_archived: boolean;
    last_message_from: string | null;
    last_message_at: string | null;
  },
  timeoutMinutes: number,
  nowMs: number = Date.now(),
): boolean {
  if (conversation.status !== "open" || conversation.is_archived) return false;
  if (!["agent", "bot"].includes(conversation.last_message_from ?? "")) return false;
  if (!conversation.last_message_at) return false;
  const lastMessageMs = new Date(conversation.last_message_at).getTime();
  if (!Number.isFinite(lastMessageMs)) return false;
  return lastMessageMs <= nowMs - timeoutMinutes * 60_000;
}

export async function scanAndResolveInactiveConversations(
  supabaseAdmin: SupabaseClient,
): Promise<AutoResolveScanResult> {
  const db = sbAny(supabaseAdmin);
  const { data: settingRows, error: settingsError } = await db
    .from("settings")
    .select("workspace_id,value")
    .eq("scope", "workspace")
    .eq("key", "auto_resolve_conversations");

  if (settingsError) throw new Error(settingsError.message);

  let eligible = 0;
  let resolved = 0;
  let settingsScanned = 0;
  const now = Date.now();

  for (const row of settingRows ?? []) {
    const workspaceId = String(row.workspace_id ?? "");
    if (!workspaceId) continue;
    const settings = normalizeAutoResolveSettings(row.value);
    if (!settings.enabled) continue;
    settingsScanned += 1;

    const cutoff = new Date(now - settings.timeout_minutes * 60_000).toISOString();
    const { data: candidates, error: candidatesError } = await db
      .from("conversations")
      .select("id")
      .eq("workspace_id", workspaceId)
      .eq("status", "open")
      .eq("is_archived", false)
      .in("last_message_from", ["agent", "bot"])
      .not("last_message_at", "is", null)
      .lte("last_message_at", cutoff);

    if (candidatesError) throw new Error(candidatesError.message);

    const ids = (candidates ?? []).map((c: { id: string }) => c.id);
    eligible += ids.length;
    if (ids.length === 0) continue;

    const { data: updated, error: updateError } = await db
      .from("conversations")
      .update({
        status: "resolved",
        resolved_at: new Date(now).toISOString(),
        updated_at: new Date(now).toISOString(),
      })
      .in("id", ids)
      .eq("workspace_id", workspaceId)
      .eq("status", "open")
      .eq("is_archived", false)
      .in("last_message_from", ["agent", "bot"])
      .not("last_message_at", "is", null)
      .lte("last_message_at", cutoff)
      .select("id");

    if (updateError) throw new Error(updateError.message);
    resolved += (updated ?? []).length;
  }

  return {
    settings_scanned: settingsScanned,
    eligible,
    resolved,
  };
}
