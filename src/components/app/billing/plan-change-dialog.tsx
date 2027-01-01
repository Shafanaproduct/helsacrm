/**
 * Upgrade / downgrade dialog.
 *
 * Step 1 — pick a plan (monthly / yearly)
 * Step 2 — review the change: direction, proration, what you gain or lose,
 *          and whether the gateway will ask for payment
 * Step 3 — confirm → applied locally, scheduled for renewal, or redirected to
 *          the hosted checkout page (which returns to /billing?checkout=)
 */

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowDownRight, ArrowUpRight, Check, ExternalLink, Loader2, Minus } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { beginPlanChange, previewPlanChange } from "@/lib/billing/plan-change.functions";

import { IdrEstimate } from "@/components/app/billing/idr-estimate";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
export type CatalogPlan = {
  code: string;
  name: string;
  price_cents: number;
  currency: string;
  interval: string;
  tier: string;
  highlight: boolean;
};

export function PlanChangeDialog({
  open,
  onOpenChange,
  plans,
  currentCode,
  organizationId,
  workspaceId,
  initialPlanCode,
  onApplied,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  plans: CatalogPlan[];
  currentCode: string | null;
  organizationId: string;
  workspaceId?: string | null;
  initialPlanCode?: string | undefined;
  onApplied: () => void;
}) {
  const zonedDate = useZonedDateFormatter();
  const [interval, setBillingInterval] = useState<"month" | "year">("month");
  const [selected, setSelected] = useState<string | null>(initialPlanCode ?? null);
  const [atPeriodEnd, setAtPeriodEnd] = useState<boolean | null>(null);

  const previewFn = useServerFn(previewPlanChange);
  const beginFn = useServerFn(beginPlanChange);

  useEffect(() => {
    if (!open) return;
    setSelected(initialPlanCode ?? null);
    setAtPeriodEnd(null);
    const p = plans.find((x) => x.code === initialPlanCode);
    if (p?.interval === "year") setBillingInterval("year");
  }, [open, initialPlanCode, plans]);

  const previewQ = useQuery({
    queryKey: ["plan-change-preview", organizationId, workspaceId, selected],
    queryFn: () =>
      previewFn({
        data: {
          organization_id: organizationId,
          workspace_id: workspaceId ?? null,
          plan_code: selected!,
        },
      }),
    enabled: open && !!selected,
  });
  const preview = previewQ.data;

  const effectiveAtPeriodEnd = atPeriodEnd ?? preview?.recommended_at_period_end ?? false;
  // Paid plan with no gateway to sell it: only the platform team can activate it.
  const manualActivationNeeded =
    !!preview && !preview.requires_checkout && Number(preview.target_plan.price_cents ?? 0) > 0;

  const beginMut = useMutation({
    mutationFn: () =>
      beginFn({
        data: {
          organization_id: organizationId,
          workspace_id: workspaceId ?? null,
          plan_code: selected!,
          at_period_end: effectiveAtPeriodEnd,
          return_url: `${window.location.origin}/billing`,
          cancel_url: `${window.location.origin}/billing`,
        },
      }),
    onSuccess: (res) => {
      if (res.mode === "checkout") {
        toast.info("Mengalihkan ke halaman pembayaran aman");
        window.location.assign(res.url);
        return;
      }
      onOpenChange(false);
      toast.success(
        res.mode === "scheduled"
          ? `Perubahan dijadwalkan${res.effective_date ? ` pada ${zonedDate(res.effective_date, { dateStyle: "short" })}` : " pada tanggal perpanjangan Anda"}.`
          : "Paket Anda telah diperbarui.",
      );
      onApplied();
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const items = useMemo(() => plans.filter((p) => p.interval === interval), [plans, interval]);

  const dirIcon =
    preview?.direction === "upgrade" ? (
      <ArrowUpRight className="size-4 text-whatsapp" />
    ) : preview?.direction === "downgrade" ? (
      <ArrowDownRight className="size-4 text-muted-foreground" />
    ) : (
      <Minus className="size-4 text-muted-foreground" />
    );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>{selected ? "Tinjau perubahan" : "Ubah paket"}</DialogTitle>
          <DialogDescription>
            {selected
              ? "Periksa perubahan, waktu berlakunya, dan biaya yang dikenakan hari ini."
              : "Pilih paket yang ingin Anda gunakan."}
          </DialogDescription>
        </DialogHeader>

        {!selected ? (
          <>
            <div className="mx-auto inline-flex items-center rounded-control border border-border p-1 text-sm">
              {(["month", "year"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setBillingInterval(v)}
                  className={`rounded-control px-4 py-1 ${interval === v ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
                >
                  {v === "month" ? "Bulanan" : "Tahunan"}
                </button>
              ))}
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {items.map((p) => {
                const isCurrent = p.code === currentCode;
                return (
                  <button
                    key={p.code}
                    type="button"
                    disabled={isCurrent}
                    onClick={() => setSelected(p.code)}
                    className={`rounded-control border p-4 text-left transition disabled:opacity-60 ${
                      p.highlight ? "border-accent" : "border-border"
                    } ${isCurrent ? "" : "hover:border-border-strong"}`}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-medium">{p.name}</div>
                        <div className="text-xs capitalize text-muted-foreground">{p.tier}</div>
                      </div>
                      {isCurrent ? (
                        <Badge variant="outline">Saat ini</Badge>
                      ) : p.highlight ? (
                        <Badge variant="secondary">Populer</Badge>
                      ) : null}
                    </div>
                    <div className="mt-2 text-sm">
                      <IdrEstimate cents={p.price_cents} currency={p.currency} /> /{" "}
                      {p.interval === "year" ? "tahun" : "bulan"}
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        ) : previewQ.isLoading ? (
          <div className="flex items-center gap-2 p-6 text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Menghitung perubahan
          </div>
        ) : previewQ.isError ? (
          <p className="p-4 text-sm text-destructive">{(previewQ.error as Error).message}</p>
        ) : preview ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3 rounded-control border border-border bg-surface p-4">
              <span className="text-sm text-muted-foreground">
                {preview.current_plan?.name ?? "Tidak ada paket"}
              </span>
              {dirIcon}
              <span className="font-medium">{preview.target_plan.name}</span>
              <Badge
                variant={preview.direction === "downgrade" ? "outline" : "secondary"}
                className="capitalize"
              >
                {preview.direction}
              </Badge>
              <span className="ml-auto text-sm">
                <IdrEstimate
                  cents={preview.target_plan.price_cents}
                  currency={preview.target_plan.currency}
                />{" "}
                / {preview.target_plan.interval === "year" ? "tahun" : "bulan"}
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-control border border-border p-4 text-sm">
                <p className="font-medium">Penagihan</p>
                {preview.proration_credit_cents > 0 && (
                  <p className="mt-1 text-muted-foreground">
                    Sisa kredit dari periode saat ini:{" "}
                    <IdrEstimate
                      cents={preview.proration_credit_cents}
                      currency={preview.currency}
                    />
                  </p>
                )}
                <p className="mt-1 text-muted-foreground">
                  {effectiveAtPeriodEnd ? (
                    "Tidak ada biaya hari ini — harga baru berlaku pada perpanjangan berikutnya."
                  ) : preview.requires_checkout ? (
                    <>
                      Jumlah yang harus dibayar hari ini:{" "}
                      <IdrEstimate
                        cents={preview.amount_due_now_cents}
                        currency={preview.currency}
                      />
                    </>
                  ) : manualActivationNeeded ? (
                    "Pembayaran online belum tersedia untuk paket ini. Hubungi administrator platform untuk mengaktifkan paket berbayar."
                  ) : (
                    "Tidak perlu pembayaran — hak akses diperbarui langsung."
                  )}
                </p>
                {preview.checkout_provider && !effectiveAtPeriodEnd && (
                  <p className="mt-1 text-xs text-muted-foreground capitalize">
                    melalui {preview.checkout_provider}
                  </p>
                )}
              </div>
              <div className="rounded-control border border-border p-4 text-sm">
                <p className="font-medium">Mulai berlaku</p>
                <p className="mt-1 text-muted-foreground">
                  {effectiveAtPeriodEnd && preview.effective_date
                    ? zonedDate(preview.effective_date, { dateStyle: "short" })
                    : effectiveAtPeriodEnd
                      ? "Pada perpanjangan berikutnya"
                      : "Segera"}
                </p>
                <div className="mt-3 flex gap-2">
                  <Button
                    size="sm"
                    variant={!effectiveAtPeriodEnd ? "default" : "outline"}
                    onClick={() => setAtPeriodEnd(false)}
                  >
                    Sekarang
                  </Button>
                  <Button
                    size="sm"
                    variant={effectiveAtPeriodEnd ? "default" : "outline"}
                    onClick={() => setAtPeriodEnd(true)}
                    disabled={!preview.current_plan}
                  >
                    Saat perpanjangan
                  </Button>
                </div>
              </div>
            </div>

            {(preview.gains.length > 0 || preview.losses.length > 0) && (
              <div className="grid gap-3 sm:grid-cols-2">
                {preview.gains.length > 0 && (
                  <ul className="space-y-1 text-sm">
                    {preview.gains.map((g) => (
                      <li
                        key={g}
                        className="flex items-start gap-2 capitalize text-muted-foreground"
                      >
                        <Check className="mt-0.5 size-4 shrink-0 text-whatsapp" /> {g}
                      </li>
                    ))}
                  </ul>
                )}
                {preview.losses.length > 0 && (
                  <ul className="space-y-1 text-sm">
                    {preview.losses.map((l) => (
                      <li
                        key={l}
                        className="flex items-start gap-2 capitalize text-muted-foreground"
                      >
                        <Minus className="mt-0.5 size-4 shrink-0 text-destructive" /> Anda
                        kehilangan {l}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        ) : null}

        <DialogFooter>
          {selected && (
            <Button
              variant="outline"
              onClick={() => setSelected(null)}
              disabled={beginMut.isPending}
            >
              Kembali
            </Button>
          )}
          <Button
            disabled={
              !selected || previewQ.isLoading || beginMut.isPending || preview?.direction === "same"
            }
            onClick={() => beginMut.mutate()}
          >
            {beginMut.isPending && <Loader2 className="mr-1 size-4 animate-spin" />}
            {preview?.requires_checkout && !effectiveAtPeriodEnd ? (
              <>
                Lanjutkan ke pembayaran <ExternalLink className="ml-1 size-3.5" />
              </>
            ) : effectiveAtPeriodEnd ? (
              "Jadwalkan perubahan"
            ) : (
              "Konfirmasi perubahan"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
