// Server-only: fetch rows for each supported dataset using a caller-scoped Supabase client.
// The caller's client (RLS) is passed in so exports never exceed the user's permissions.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ExportDataset, ExportFilters } from "./types";
import { sbAny } from "@/lib/supabase/untyped";

export interface DatasetResult {
  columns: string[];
  rows: Record<string, unknown>[];
  title: string;
}

const DEFAULT_LIMIT = 5000;

function parseExportDate(value: unknown, label: string): string | null {
  if (value == null || value === "") return null;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error(`${label} tidak valid.`);
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new Error(`${label} tidak valid.`);
  }
  return value;
}

type Selector = {
  table: string;
  columns: string[];
  title: string;
  order?: { column: string; ascending?: boolean };
};

const SELECTORS: Record<Exclude<ExportDataset, "report" | "first_customer_messages">, Selector> = {
  crm_contacts: {
    table: "contacts",
    columns: [
      "id",
      "first_name",
      "last_name",
      "email",
      "phone",
      "company_name",
      "lifecycle_stage",
      "owner_id",
      "created_at",
    ],
    title: "Contacts",
    order: { column: "created_at", ascending: false },
  },
  crm_companies: {
    table: "companies",
    columns: [
      "id",
      "name",
      "domain",
      "industry",
      "employee_count",
      "annual_revenue",
      "owner_id",
      "created_at",
    ],
    title: "Companies",
    order: { column: "created_at", ascending: false },
  },
  crm_deals: {
    table: "deals",
    columns: [
      "id",
      "name",
      "amount",
      "currency",
      "stage_id",
      "probability",
      "expected_close_date",
      "owner_id",
      "status",
      "created_at",
    ],
    title: "Deals",
    order: { column: "created_at", ascending: false },
  },
  crm_leads: {
    table: "leads",
    columns: [
      "id",
      "first_name",
      "last_name",
      "email",
      "phone",
      "source",
      "status",
      "score",
      "owner_id",
      "created_at",
    ],
    title: "Leads",
    order: { column: "created_at", ascending: false },
  },
  campaigns: {
    table: "campaigns",
    columns: [
      "id",
      "name",
      "channel",
      "status",
      "sent_count",
      "delivered_count",
      "read_count",
      "reply_count",
      "scheduled_at",
      "created_at",
    ],
    title: "Campaigns",
    order: { column: "created_at", ascending: false },
  },
  conversations: {
    table: "conversations",
    columns: [
      "id",
      "contact_id",
      "channel",
      "status",
      "priority",
      "assigned_to",
      "last_message_at",
      "created_at",
    ],
    title: "Conversations",
    order: { column: "last_message_at", ascending: false },
  },
  messages: {
    table: "messages",
    columns: ["id", "conversation_id", "direction", "sender_id", "body", "status", "created_at"],
    title: "Messages",
    order: { column: "created_at", ascending: false },
  },
  tasks: {
    table: "tasks",
    columns: ["id", "title", "status", "priority", "due_date", "assigned_to", "created_at"],
    title: "Tasks",
    order: { column: "created_at", ascending: false },
  },
  activities: {
    table: "activities",
    columns: ["id", "type", "subject", "user_id", "entity_type", "entity_id", "created_at"],
    title: "Activity Feed",
    order: { column: "created_at", ascending: false },
  },
};

export async function fetchDataset(
  supabase: SupabaseClient,
  workspaceId: string,
  dataset: ExportDataset,
  filters: ExportFilters,
  reportId?: string | null,
): Promise<DatasetResult> {
  if (dataset === "report") {
    if (!reportId)
      return { columns: ["message"], rows: [{ message: "No report selected" }], title: "Report" };
    const { data: report } = await sbAny(supabase)
      .from("bi_reports")
      .select("id,name,definition")
      .eq("id", reportId)
      .maybeSingle();
    const runResp = await supabase
      .from("bi_report_runs")
      .select("result, created_at")
      .eq("report_id", reportId)
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const result = (runResp.data?.result ?? null) as {
      columns?: string[];
      rows?: Record<string, unknown>[];
    } | null;
    if (result?.rows?.length) {
      return {
        columns: result.columns ?? Object.keys(result.rows[0] ?? {}),
        rows: result.rows,
        title: report?.name ?? "Report",
      };
    }
    return {
      columns: ["info"],
      rows: [{ info: "This report has not been run yet." }],
      title: report?.name ?? "Report",
    };
  }

  if (dataset === "first_customer_messages") {
    const channels = filters.channels;
    if (
      !Array.isArray(channels) ||
      channels.length === 0 ||
      channels.some((channel) => channel !== "whatsapp" && channel !== "instagram")
    ) {
      throw new Error("Pilih setidaknya satu kanal WhatsApp atau Instagram.");
    }

    const from = parseExportDate(filters.from, "Tanggal mulai");
    const to = parseExportDate(filters.to, "Tanggal akhir");
    const timezone = typeof filters.timezone === "string" ? filters.timezone : "UTC";
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: timezone }).format();
    } catch {
      throw new Error("Zona waktu ekspor tidak valid.");
    }

    const { data, error } = await sbAny(supabase).rpc("export_first_customer_messages", {
      _workspace_id: workspaceId,
      _channels: channels,
      _from: from,
      _to: to,
      _timezone: timezone,
      _limit: Math.min(Math.max(Number(filters.limit) || DEFAULT_LIMIT, 1), 50000),
    });
    if (error) throw error;
    const rows = (data ?? []) as unknown as Record<string, unknown>[];
    return {
      columns: [
        "conversation_id",
        "contact_id",
        "contact_name",
        "contact_phone",
        "channel",
        "channel_account_id",
        "first_message_id",
        "first_message_at",
        "message_type",
        "media_type",
        "body",
      ],
      rows,
      title: "First Customer Messages",
    };
  }

  const sel = SELECTORS[dataset];
  const limit = Math.min(Math.max(Number(filters.limit) || DEFAULT_LIMIT, 1), 50000);
  let q = sbAny(supabase)
    .from(sel.table)
    .select(sel.columns.join(","))
    .eq("workspace_id", workspaceId)
    .limit(limit);
  if (filters.from) q = q.gte("created_at", filters.from);
  if (filters.to) q = q.lte("created_at", filters.to);
  if (filters.status && sel.columns.includes("status"))
    q = q.eq("status", filters.status as string);
  if (sel.order) q = q.order(sel.order.column, { ascending: sel.order.ascending ?? false });
  const { data, error } = await q;
  if (error) throw error;
  const rows = (data ?? []) as unknown as Record<string, unknown>[];
  return { columns: sel.columns, rows, title: sel.title };
}
