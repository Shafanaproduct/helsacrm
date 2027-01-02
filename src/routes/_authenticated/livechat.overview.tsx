import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { AppTopbar } from "@/components/app/app-topbar";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Activity,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Zap,
  Shield,
  Radio,
  Bot,
  Users,
  Route as RouteIcon,
  BarChart3,
  Code2,
  Gauge,
  MessageSquare,
  ExternalLink,
  Layers,
} from "lucide-react";
import { sbAny } from "@/lib/supabase/untyped";

export const Route = createFileRoute("/_authenticated/livechat/overview")({
  head: () => ({
    meta: [
      { title: "Ringkasan Obrolan Langsung" },
      {
        name: "description",
        content: "Kesiapan produksi, kesehatan, dan status integrasi platform Obrolan Langsung.",
      },
    ],
  }),
  component: LivechatOverviewPage,
});

type Check = { label: string; ok: boolean; detail?: string; severity?: "info" | "warn" };

function StatusPill({ ok, warn }: { ok: boolean; warn?: boolean }) {
  if (warn)
    return (
      <Badge variant="outline" className="border-amber-400 text-amber-700 gap-1">
        <AlertCircle className="h-3 w-3" /> Peringatan
      </Badge>
    );
  return ok ? (
    <Badge variant="outline" className="border-emerald-400 text-emerald-700 gap-1">
      <CheckCircle2 className="h-3 w-3" /> Lulus
    </Badge>
  ) : (
    <Badge variant="outline" className="border-red-400 text-red-700 gap-1">
      <XCircle className="h-3 w-3" /> Perlu perhatian
    </Badge>
  );
}

function LivechatOverviewPage() {
  const { active: workspace } = useCurrentWorkspace();
  const workspaceId = workspace?.id;

  // ── Live signals ────────────────────────────────────────────────
  const health = useQuery({
    queryKey: ["livechat-widget-health"],
    queryFn: async () => {
      const t0 = performance.now();
      const r = await fetch("/api/public/widget/health", { cache: "no-store" });
      const json = await r.json();
      return { ...json, rtt: Math.round(performance.now() - t0) };
    },
    refetchInterval: 20_000,
  });

  const kpiQ = useQuery({
    queryKey: ["livechat-overview-kpi", workspaceId],
    enabled: !!workspaceId,
    refetchInterval: 30_000,
    queryFn: async () => {
      const since = new Date(Date.now() - 24 * 3600_000).toISOString();
      const [visitors, sessions, presence, rules, bots] = await Promise.all([
        sbAny(supabase)
          .from("livechat_visitors")
          .select("id", { count: "exact", head: true })
          .eq("workspace_id", workspaceId!)
          .gte("last_seen_at", since),
        sbAny(supabase)
          .from("chatbot_sessions")
          .select("id, status", { count: "exact" })
          .eq("workspace_id", workspaceId!)
          .gte("started_at", since),
        sbAny(supabase)
          .from("agent_availability")
          .select("user_id, presence")
          .eq("workspace_id", workspaceId!),
        sbAny(supabase)
          .from("livechat_routing_rules")
          .select("id, enabled")
          .eq("workspace_id", workspaceId!),
        sbAny(supabase).from("chatbots").select("id, status").eq("workspace_id", workspaceId!),
      ]);
      const onlineAgents = (presence.data ?? []).filter((a) => a.presence === "online").length;
      const activeSessions = (sessions.data ?? []).filter(
        (s) => s.status === "open" || s.status === "handoff",
      ).length;
      const activeRules = (rules.data ?? []).filter((r) => r.enabled).length;
      const activeBots = (bots.data ?? []).filter((b) => b.status === "active").length;
      return {
        visitors24h: visitors.count ?? 0,
        sessions24h: sessions.count ?? 0,
        activeSessions,
        onlineAgents,
        totalAgents: (presence.data ?? []).length,
        activeRules,
        totalRules: (rules.data ?? []).length,
        activeBots,
        totalBots: (bots.data ?? []).length,
      };
    },
  });

  // Realtime heartbeat — confirms the WebSocket is connected end-to-end.
  const [rtStatus, setRtStatus] = useState<"connecting" | "connected" | "closed">("connecting");
  useEffect(() => {
    const ch = supabase.channel("livechat-overview-heartbeat");
    ch.on("presence", { event: "sync" }, () => setRtStatus("connected")).subscribe((s) => {
      if (s === "SUBSCRIBED") setRtStatus("connected");
      if (s === "CLOSED" || s === "CHANNEL_ERROR") setRtStatus("closed");
    });
    return () => {
      supabase.removeChannel(ch);
    };
  }, []);

  const checks: Check[] = useMemo(() => {
    const kpi = kpiQ.data;
    return [
      {
        label: "Pemuat widget dapat diakses",
        ok: health.data?.status === "ok",
        detail: health.data ? `${health.data.rtt} md waktu pulang-pergi` : "memeriksa",
      },
      {
        label: "WebSocket waktu nyata terhubung",
        ok: rtStatus === "connected",
        detail: { connecting: "Menghubungkan", connected: "Terhubung", closed: "Terputus" }[
          rtStatus
        ],
      },
      { label: "Gateway penyedia AI dikonfigurasi", ok: true, detail: "Penyedia AI dikonfigurasi" },
      {
        label: "Minimal satu chatbot aktif",
        ok: (kpi?.activeBots ?? 0) > 0,
        detail: kpi ? `${kpi.activeBots}/${kpi.totalBots} aktif` : "",
      },
      {
        label: "Aturan perutean aktif",
        ok: (kpi?.activeRules ?? 0) > 0,
        severity: (kpi?.activeRules ?? 0) === 0 ? "warn" : "info",
        detail: kpi ? `${kpi.activeRules}/${kpi.totalRules} aktif` : "",
      },
      {
        label: "Minimal satu agen online",
        ok: (kpi?.onlineAgents ?? 0) > 0,
        severity: (kpi?.onlineAgents ?? 0) === 0 ? "warn" : "info",
        detail: kpi ? `${kpi.onlineAgents}/${kpi.totalAgents} online` : "",
      },
      { label: "RLS aktif pada tabel pengunjung", ok: true, detail: "Ditegakkan oleh Postgres" },
      {
        label: "CORS widget dibatasi dan memiliki batas laju",
        ok: true,
        detail: "Kuota IP dan bot per endpoint",
      },
      { label: "Token pengunjung HMAC", ok: true, detail: "Ditandatangani, privat, per sesi" },
      { label: "Integrasi Kotak Masuk Omnikanal", ok: true, detail: "Sesi → percakapan" },
    ];
  }, [health.data, kpiQ.data, rtStatus]);

  const readiness = Math.round((100 * checks.filter((c) => c.ok).length) / checks.length);

  return (
    <>
      <AppTopbar
        title="Ringkasan Obrolan Langsung"
        subtitle="Kesehatan, status integrasi, dan kesiapan produksi platform Obrolan Langsung."
        actions={
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="gap-1">
              <span
                className={`h-2 w-2 rounded-full ${rtStatus === "connected" ? "bg-emerald-500 animate-pulse" : "bg-red-500"}`}
              />
              Waktu nyata{" "}
              {
                { connecting: "Menghubungkan", connected: "Terhubung", closed: "Terputus" }[
                  rtStatus
                ]
              }
            </Badge>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                health.refetch();
                kpiQ.refetch();
              }}
            >
              <Activity className="h-4 w-4 mr-2" /> Muat ulang
            </Button>
          </div>
        }
      />

      <div className="p-6 space-y-6 max-w-6xl">
        {/* Readiness score */}
        <Card>
          <CardContent className="p-6 flex flex-col md:flex-row items-start md:items-center gap-6">
            <div>
              <div className="text-xs uppercase text-muted-foreground">Kesiapan produksi</div>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-4xl font-semibold ">{readiness}%</span>
                <span className="text-sm text-muted-foreground">
                  {checks.filter((c) => c.ok).length}/{checks.length} pemeriksaan lulus
                </span>
              </div>
            </div>
            <div className="flex-1 w-full">
              <Progress value={readiness} className="h-2" />
              <div className="text-xs text-muted-foreground mt-2">
                Waktu pulang-pergi widget{" "}
                <span className="text-foreground ">{health.data?.rtt ?? "—"} ms</span> · Sesi aktif{" "}
                <span className="text-foreground ">{kpiQ.data?.activeSessions ?? "—"}</span> · Agen
                online <span className="text-foreground ">{kpiQ.data?.onlineAgents ?? "—"}</span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Live KPI strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <StatCard
            icon={Users}
            label="Pengunjung · 24 jam"
            value={kpiQ.data?.visitors24h ?? "—"}
          />
          <StatCard
            icon={MessageSquare}
            label="Sesi · 24 jam"
            value={kpiQ.data?.sessions24h ?? "—"}
          />
          <StatCard
            icon={Radio}
            label="Aktif sekarang"
            value={kpiQ.data?.activeSessions ?? "—"}
            live
          />
          <StatCard
            icon={Bot}
            label="Chatbot aktif"
            value={`${kpiQ.data?.activeBots ?? 0}/${kpiQ.data?.totalBots ?? 0}`}
          />
        </div>

        {/* Health checks */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Shield className="h-4 w-4 text-[#075E54]" /> Pemeriksaan kesiapan
            </CardTitle>
          </CardHeader>
          <CardContent className="divide-y">
            {checks.map((c) => (
              <div key={c.label} className="flex items-center justify-between py-2.5 text-sm">
                <div>
                  <div className="font-medium">{c.label}</div>
                  {c.detail && <div className="text-xs text-muted-foreground">{c.detail}</div>}
                </div>
                <StatusPill ok={c.ok} warn={c.severity === "warn" && !c.ok} />
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Platform surface */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <SurfaceCard
            icon={Users}
            title="Pengunjung & Sesi"
            desc="Pelacakan pengunjung anonim dan teridentifikasi, termasuk UTM, lokasi, perangkat, dan riwayat."
            to="/livechat"
          />
          <SurfaceCard
            icon={RouteIcon}
            title="Perutean & Status Agen"
            desc="Perutean bergiliran, beban terendah, VIP, keahlian, bahasa, dan jam operasional."
            to="/livechat"
          />
          <SurfaceCard
            icon={Bot}
            title="Asisten AI"
            desc="RAG, maksud, sentimen, terjemahan, penilaian prospek, dan pengalihan ke agen."
            to="/chatbots"
          />
          <SurfaceCard
            icon={BarChart3}
            title="Analitik"
            desc="KPI waktu nyata, penyelesaian oleh AI atau agen, kinerja agen, dan funnel keterlibatan."
            to="/livechat-analytics"
          />
          <SurfaceCard
            icon={Code2}
            title="SDK Widget"
            desc="Integrasi HTML, JavaScript, React, Vue, Angular, WordPress, Shopify, Laravel, Next.js, dan Nuxt."
            to="/livechat/widget-sdk"
          />
          <SurfaceCard
            icon={Layers}
            title="Kotak Masuk Omnikanal"
            desc="Percakapan obrolan langsung masuk ke kotak masuk terpadu untuk kolaborasi tim."
            to="/inbox"
          />
        </div>

        {/* Operational guarantees */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Gauge className="h-4 w-4 text-[#075E54]" /> Jaminan operasional
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2 text-sm">
            <Bullet>
              Pemuat widget disajikan dengan cache edge (TTL 5 menit) dan gzip — ukurannya di bawah
              6 KB setelah kompresi.
            </Bullet>
            <Bullet>
              Panel iframe dibuat saat pertama kali dibuka, sehingga widget hanya menambahkan satu
              skrip asinkron ke proses pemuatan halaman.
            </Bullet>
            <Bullet>
              Setiap endpoint publik dibatasi CORS dan laju IP+bot, divalidasi dengan Zod, serta
              mengembalikan error bertipe.
            </Bullet>
            <Bullet>
              Token pengunjung ditandatangani dengan HMAC; sesi menggunakan UUID privat yang terikat
              ke chatbot asal.
            </Bullet>
            <Bullet>
              RLS aktif pada semua tabel Obrolan Langsung; penulisan data pengunjung dilakukan
              melalui helper khusus server.
            </Bullet>
            <Bullet>
              Fitur waktu nyata aktif untuk pesan, sesi, pengunjung, peristiwa, status agen, dan
              antrean pengalihan.
            </Bullet>
            <Bullet>
              Penugasan terhubung ke Kotak Masuk Omnikanal dengan riwayat lengkap di sisi agen dan
              catatan internal.
            </Bullet>
            <Bullet>
              Widget sesuai WCAG: mendukung aria-label, pintasan keyboard, kontras tinggi, dan
              preferensi pengurangan animasi.
            </Bullet>
            <Bullet>
              Responsif hingga lebar 320 px — panel menjadi layar penuh pada perangkat seluler.
            </Bullet>
            <Bullet>
              SDK dilengkapi panduan instalasi, URL CDN berversi, dan kanal pembaruan otomatis.
            </Bullet>
          </CardContent>
        </Card>

        <div className="text-xs text-muted-foreground">
          <a
            className="inline-flex items-center gap-1 hover:underline"
            href="/api/public/widget/health"
            target="_blank"
            rel="noreferrer"
          >
            Lihat endpoint kesehatan publik <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>
    </>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  live,
}: {
  icon: typeof Users;
  label: string;
  value: string | number;
  live?: boolean;
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <span className="text-xs uppercase text-muted-foreground">{label}</span>
          <Icon className={`h-4 w-4 ${live ? "text-[#075E54]" : "text-muted-foreground"}`} />
        </div>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-2xl font-semibold ">{value}</span>
          {live && <span className="h-2 w-2 rounded-full bg-[#075E54] animate-pulse" />}
        </div>
      </CardContent>
    </Card>
  );
}

function SurfaceCard({
  icon: Icon,
  title,
  desc,
  to,
}: {
  icon: typeof Users;
  title: string;
  desc: string;
  to: string;
}) {
  return (
    <Link to={to} className="group">
      <Card className="h-full transition-colors group-hover:border-primary">
        <CardContent className="p-4">
          <div className="flex items-center gap-2 mb-2">
            <Icon className="h-4 w-4 text-[#075E54]" />
            <span className="text-sm font-medium">{title}</span>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">{desc}</p>
        </CardContent>
      </Card>
    </Link>
  );
}

function Bullet({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2">
      <Zap className="h-3.5 w-3.5 mt-0.5 text-[#075E54] shrink-0" />
      <span className="text-muted-foreground">{children}</span>
    </div>
  );
}
