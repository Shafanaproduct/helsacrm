import { requireWorkspaceRole } from "@/lib/rbac";
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { AppTopbar } from "@/components/app/app-topbar";
import { TimePicker } from "@/shared/components";
import {
  Building2,
  MapPin,
  Globe,
  Clock,
  Palette,
  ScrollText,
  ShieldAlert,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import {
  useActiveOrganization,
  useOrgRole,
  useOrgMembers,
  useUpdateOrganization,
  useTransferOwnership,
  useDeleteOrganization,
  useOrgAuditLog,
  type OrganizationRow,
} from "@/hooks/use-organization";
import { supabase } from "@/integrations/supabase/client";
import { useNavigate } from "@tanstack/react-router";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { AlertTriangle } from "lucide-react";
import { Autocomplete, type AutocompleteOption } from "@/shared/components/autocomplete";
import {
  WORLD_TIMEZONES,
  WORLD_CURRENCIES,
  WORLD_LANGUAGES,
  timezoneOffsetLabel,
} from "@/lib/i18n/locale-data";
import { useRef } from "react";
import { Upload, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  validateBrandingFile,
  uploadBrandingAsset,
  isBrandingAssetUrl,
  removeBrandingAsset,
  BRANDING_ACCEPT,
} from "@/lib/branding/upload";

const INDUSTRY_OPTIONS: AutocompleteOption[] = [
  { value: "Technology/Software", label: "Teknologi/Perangkat Lunak" },
  { value: "Retail & E-commerce", label: "Ritel & E-commerce" },
  { value: "Healthcare", label: "Kesehatan" },
  { value: "Finance & Banking", label: "Keuangan & Perbankan" },
  { value: "Insurance", label: "Asuransi" },
  { value: "Real Estate", label: "Properti" },
  { value: "Education", label: "Pendidikan" },
  { value: "Hospitality & Travel", label: "Perhotelan & Wisata" },
  { value: "Food & Beverage", label: "Makanan & Minuman" },
  { value: "Manufacturing", label: "Manufaktur" },
  { value: "Professional Services", label: "Jasa Profesional" },
  { value: "Marketing & Advertising", label: "Pemasaran & Periklanan" },
  { value: "Non-profit", label: "Nirlaba" },
  { value: "Construction", label: "Konstruksi" },
  { value: "Transportation & Logistics", label: "Transportasi & Logistik" },
  { value: "Media & Entertainment", label: "Media & Hiburan" },
  { value: "Legal", label: "Hukum" },
  { value: "Agriculture", label: "Pertanian" },
  { value: "Energy & Utilities", label: "Energi & Utilitas" },
  { value: "Telecommunications", label: "Telekomunikasi" },
  { value: "Automotive", label: "Otomotif" },
  { value: "Beauty & Wellness", label: "Kecantikan & Kebugaran" },
  { value: "Fitness & Sports", label: "Kebugaran & Olahraga" },
  { value: "Consumer Goods", label: "Barang Konsumen" },
  { value: "Fashion & Apparel", label: "Mode & Pakaian" },
  { value: "Pharmaceuticals", label: "Farmasi" },
  { value: "Government & Public Sector", label: "Pemerintahan & Sektor Publik" },
  { value: "Human Resources & Staffing", label: "Sumber Daya Manusia & Kepegawaian" },
  { value: "Consulting", label: "Konsultasi" },
  { value: "Events & Entertainment Services", label: "Acara & Jasa Hiburan" },
  { value: "Arts & Crafts", label: "Seni & Kerajinan" },
  { value: "Pet Care & Veterinary", label: "Perawatan Hewan & Kedokteran Hewan" },
  { value: "Logistics & Supply Chain", label: "Logistik & Rantai Pasok" },
  { value: "Aerospace & Defense", label: "Dirgantara & Pertahanan" },
  { value: "Mining & Metals", label: "Pertambangan & Logam" },
  { value: "Other", label: "Lainnya" },
];

export const Route = createFileRoute("/_authenticated/organization")({
  beforeLoad: requireWorkspaceRole("owner", "admin"),
  component: OrganizationPage,
});

type SectionId = "profile" | "contact" | "locale" | "hours" | "brand" | "activity" | "danger";

const SECTIONS: { id: SectionId; icon: typeof Building2 }[] = [
  { id: "profile", icon: Building2 },
  { id: "contact", icon: MapPin },
  { id: "locale", icon: Globe },
  { id: "hours", icon: Clock },
  { id: "brand", icon: Palette },
  { id: "activity", icon: ScrollText },
  { id: "danger", icon: ShieldAlert },
];

const DAYS = [
  { id: 1, short: "Sen" },
  { id: 2, short: "Sel" },
  { id: 3, short: "Rab" },
  { id: 4, short: "Kam" },
  { id: 5, short: "Jum" },
  { id: 6, short: "Sab" },
  { id: 0, short: "Min" },
];

function OrganizationPage() {
  const { t } = useTranslation();
  const [active, setActive] = useState<SectionId>("profile");
  const {
    active: org,
    activeId,
    isLoading,
    isError,
    error,
    refetch,
    isMissingContext,
  } = useActiveOrganization();

  const { data: role } = useOrgRole(org?.id);
  const canEdit = role === "owner" || role === "admin";
  const roleLabel =
    role === "owner"
      ? t("organizationPage.roles.owner")
      : role === "admin"
        ? t("organizationPage.roles.admin")
        : t("organizationPage.roles.member");
  const sectionLabels: Record<SectionId, string> = {
    profile: t("organizationPage.sections.profile"),
    contact: t("organizationPage.sections.contact"),
    locale: t("organizationPage.sections.locale"),
    hours: t("organizationPage.sections.hours"),
    brand: t("organizationPage.sections.brand"),
    activity: t("organizationPage.sections.activity"),
    danger: t("organizationPage.sections.danger"),
  };

  return (
    <>
      <AppTopbar
        title={t("organizationPage.title")}
        subtitle={org ? `${org.name} · ${roleLabel}` : t("organizationPage.loading")}
      />
      <main className="p-6 max-w-7xl w-full mx-auto flex flex-col md:flex-row gap-6">
        <nav className="md:w-56 space-y-1 shrink-0">
          {SECTIONS.map((s) => (
            <button
              key={s.id}
              onClick={() => setActive(s.id)}
              className={`w-full flex items-center gap-2 px-3 py-2 rounded-control text-sm font-medium text-left transition-colors ${
                active === s.id
                  ? "bg-primary text-primary-foreground"
                  : "hover:bg-muted text-foreground/80"
              }`}
            >
              <s.icon className="w-4 h-4" /> {sectionLabels[s.id]}
            </button>
          ))}
        </nav>

        <div className="flex-1 rounded-control border border-border bg-surface shadow-sm p-6 min-h-[400px]">
          {isLoading ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin" />{" "}
              {t("organizationPage.loadingOrganization")}
            </div>
          ) : isError ? (
            <div className="space-y-3" role="alert">
              <p className="text-sm font-medium text-destructive">
                {t("organizationPage.couldNotLoad")}
              </p>
              <p className="text-xs text-muted-foreground break-words">
                {(error as Error | null)?.message ?? t("organizationPage.unknownError")}
              </p>
              <button
                onClick={() => void refetch()}
                className="rounded-control border border-border px-3 py-1.5 text-sm hover:bg-muted"
              >
                {t("organizationPage.retry")}
              </button>
            </div>
          ) : isMissingContext ? (
            <div className="space-y-3" role="alert">
              <p className="text-sm font-medium text-destructive">
                {t("organizationPage.missingContext")}
              </p>
              <p className="text-sm text-muted-foreground">
                {activeId
                  ? t("organizationPage.unavailableOrganization")
                  : t("organizationPage.noOrganizationMembership")}
              </p>
              <button
                onClick={() => void refetch()}
                className="rounded-control border border-border px-3 py-1.5 text-sm hover:bg-muted"
              >
                {t("organizationPage.retry")}
              </button>
            </div>
          ) : !org ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin" />{" "}
              {t("organizationPage.loadingOrganization")}
            </div>
          ) : (
            <>
              {active === "profile" && <ProfileSection org={org} canEdit={canEdit} />}
              {active === "contact" && <ContactSection org={org} canEdit={canEdit} />}
              {active === "locale" && <LocaleSection org={org} canEdit={canEdit} />}
              {active === "hours" && <HoursSection org={org} canEdit={canEdit} />}
              {active === "brand" && <BrandSection org={org} canEdit={canEdit} />}
              {active === "activity" && <ActivitySection orgId={org.id} />}
              {active === "danger" && <DangerSection org={org} role={role} />}
            </>
          )}
        </div>
      </main>
    </>
  );
}

/* ------------------------------ Sections ------------------------------ */

function ProfileSection({ org, canEdit }: { org: OrganizationRow; canEdit: boolean }) {
  const { t } = useTranslation();
  const [form, setForm] = useState({
    name: org.name,
    industry: org.industry ?? "",
    logo_url: org.logo_url ?? "",
  });
  const mut = useUpdateOrganization(org.id);

  // Preserve a legacy/unlisted industry value already saved on the org —
  // don't silently drop it just because it's not one of our canonical
  // options. The column is plain text, not a DB enum, so this stays a
  // UI-only constraint.
  const industryOptions = useMemo(() => {
    const current = org.industry?.trim();
    if (current && !INDUSTRY_OPTIONS.some((o) => o.value === current)) {
      return [{ value: current, label: current }, ...INDUSTRY_OPTIONS];
    }
    return INDUSTRY_OPTIONS;
  }, [org.industry]);

  async function save() {
    try {
      await mut.mutateAsync({
        name: form.name.trim(),
        industry: form.industry.trim() || null,
        logo_url: form.logo_url.trim() || null,
      });
      toast.success(t("organizationPage.organizationUpdated"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("organizationPage.updateFailed"));
    }
  }

  return (
    <div className="space-y-5 max-w-xl">
      <h2 className="font-bold text-xl">{t("organizationPage.profileTitle")}</h2>

      <LogoUpload
        label={t("organizationPage.logo")}
        logoUrl={form.logo_url}
        fallback={form.name.slice(0, 1).toUpperCase()}
        scope={{ kind: "org", orgId: org.id }}
        slot="logo"
        disabled={!canEdit}
        onChange={(v) => setForm({ ...form, logo_url: v })}
      />

      <Field
        label={t("organizationPage.businessName")}
        value={form.name}
        onChange={(v) => setForm({ ...form, name: v })}
        disabled={!canEdit}
      />
      <div>
        <label className="text-xs font-medium text-muted-foreground">
          {t("organizationPage.industry")}
        </label>
        <div className="mt-1">
          <Autocomplete
            options={industryOptions}
            value={form.industry || null}
            onValueChange={(v) => setForm({ ...form, industry: v ?? "" })}
            disabled={!canEdit}
            placeholder={t("organizationPage.selectIndustry")}
            searchPlaceholder={t("organizationPage.searchIndustries")}
          />
        </div>
      </div>
      <Field label={t("organizationPage.slug")} value={org.slug} disabled readOnly />

      {canEdit && (
        <button
          onClick={save}
          disabled={mut.isPending}
          className="px-4 h-10 rounded-control bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-50"
        >
          {mut.isPending ? t("organizationPage.saving") : t("organizationPage.saveChanges")}
        </button>
      )}
    </div>
  );
}

function ContactSection({ org, canEdit }: { org: OrganizationRow; canEdit: boolean }) {
  const { t } = useTranslation();
  const [form, setForm] = useState({
    contact_email: org.contact_email ?? "",
    billing_email: org.billing_email ?? "",
    phone: org.phone ?? "",
    website: org.website ?? "",
    address: org.address ?? "",
  });
  const mut = useUpdateOrganization(org.id);

  async function save() {
    try {
      await mut.mutateAsync({
        contact_email: form.contact_email.trim() || null,
        billing_email: form.billing_email.trim() || null,
        phone: form.phone.trim() || null,
        website: form.website.trim() || null,
        address: form.address.trim() || null,
      });
      toast.success(t("organizationPage.contactUpdated"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("organizationPage.updateFailed"));
    }
  }

  return (
    <div className="space-y-5 max-w-xl">
      <h2 className="font-bold text-xl">{t("organizationPage.contactTitle")}</h2>
      <div className="grid gap-4 md:grid-cols-2">
        <Field
          label={t("organizationPage.contactEmail")}
          value={form.contact_email}
          onChange={(v) => setForm({ ...form, contact_email: v })}
          disabled={!canEdit}
          placeholder="hello@company.com"
        />
        <Field
          label={t("organizationPage.billingEmail")}
          value={form.billing_email}
          onChange={(v) => setForm({ ...form, billing_email: v })}
          disabled={!canEdit}
          placeholder="billing@company.com"
        />
        <Field
          label={t("organizationPage.phone")}
          value={form.phone}
          onChange={(v) => setForm({ ...form, phone: v })}
          disabled={!canEdit}
          placeholder="+1 555 010 0000"
        />
        <Field
          label={t("organizationPage.website")}
          value={form.website}
          onChange={(v) => setForm({ ...form, website: v })}
          disabled={!canEdit}
          placeholder="https://company.com"
        />
      </div>
      <TextArea
        label={t("organizationPage.address")}
        value={form.address}
        onChange={(v) => setForm({ ...form, address: v })}
        disabled={!canEdit}
      />

      {canEdit && (
        <button
          onClick={save}
          disabled={mut.isPending}
          className="px-4 h-10 rounded-control bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-50"
        >
          {mut.isPending ? t("organizationPage.saving") : t("organizationPage.saveChanges")}
        </button>
      )}
    </div>
  );
}

function LocaleSection({ org, canEdit }: { org: OrganizationRow; canEdit: boolean }) {
  const { t } = useTranslation();
  const [form, setForm] = useState({
    timezone: org.timezone,
    currency: org.currency,
    language: org.language,
  });
  const mut = useUpdateOrganization(org.id);

  const timezoneOptions = useMemo(
    () =>
      WORLD_TIMEZONES.map((z) => ({
        value: z,
        label: z.replace(/_/g, " "),
        description: timezoneOffsetLabel(z),
      })),
    [],
  );
  const currencyOptions = useMemo(
    () =>
      WORLD_CURRENCIES.map((c) => ({
        value: c.code,
        label: `${c.code} — ${c.label}`,
        description: c.symbol,
      })),
    [],
  );
  const languageOptions = useMemo(
    () => WORLD_LANGUAGES.map((l) => ({ value: l.code, label: `${l.label} (${l.native})` })),
    [],
  );

  // Preserve a value already saved in the DB even if it isn't in the canonical
  // list, so an older/freeform row doesn't silently disappear from the field.
  function withSavedFallback<T extends { value: string; label: string }>(
    options: T[],
    saved: string | null | undefined,
  ): T[] {
    return saved && !options.some((o) => o.value === saved)
      ? [{ value: saved, label: saved } as T, ...options]
      : options;
  }

  async function save() {
    try {
      await mut.mutateAsync(form);
      toast.success(t("organizationPage.localeUpdated"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("organizationPage.updateFailed"));
    }
  }

  return (
    <div className="space-y-5 max-w-xl">
      <h2 className="font-bold text-xl">{t("organizationPage.localeTitle")}</h2>
      <div className="grid gap-4 md:grid-cols-3">
        <div>
          <label className="text-xs font-medium text-muted-foreground">
            {t("organizationPage.timezone")}
          </label>
          <div className="mt-1">
            <Autocomplete
              options={withSavedFallback(timezoneOptions, form.timezone)}
              value={form.timezone}
              onValueChange={(v) => setForm({ ...form, timezone: v ?? "" })}
              placeholder={t("organizationPage.selectTimezone")}
              searchPlaceholder={t("organizationPage.searchTimezones")}
              clearable={false}
              disabled={!canEdit}
            />
          </div>
        </div>
        <div>
          <label className="text-xs font-medium text-muted-foreground">
            {t("organizationPage.currency")}
          </label>
          <div className="mt-1">
            <Autocomplete
              options={withSavedFallback(currencyOptions, form.currency)}
              value={form.currency}
              onValueChange={(v) => setForm({ ...form, currency: v ?? "" })}
              placeholder={t("organizationPage.selectCurrency")}
              searchPlaceholder={t("organizationPage.searchCurrencies")}
              clearable={false}
              disabled={!canEdit}
            />
          </div>
        </div>
        <div>
          <label className="text-xs font-medium text-muted-foreground">
            {t("organizationPage.language")}
          </label>
          <div className="mt-1">
            <Autocomplete
              options={withSavedFallback(languageOptions, form.language)}
              value={form.language}
              onValueChange={(v) => setForm({ ...form, language: v ?? "" })}
              placeholder={t("organizationPage.selectLanguage")}
              searchPlaceholder={t("organizationPage.searchLanguages")}
              clearable={false}
              disabled={!canEdit}
            />
          </div>
        </div>
      </div>
      {canEdit && (
        <button
          onClick={save}
          disabled={mut.isPending}
          className="px-4 h-10 rounded-control bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-50"
        >
          {mut.isPending ? t("organizationPage.saving") : t("organizationPage.saveChanges")}
        </button>
      )}
    </div>
  );
}

function HoursSection({ org, canEdit }: { org: OrganizationRow; canEdit: boolean }) {
  const { t } = useTranslation();
  const [workingDays, setWorkingDays] = useState<number[]>(org.working_days ?? [1, 2, 3, 4, 5]);
  const [hours, setHours] = useState<OrganizationRow["business_hours"]>(() => {
    const base: OrganizationRow["business_hours"] = {};
    DAYS.forEach((d) => {
      base[String(d.id)] = org.business_hours?.[String(d.id)] ?? { open: "09:00", close: "17:00" };
    });
    return base;
  });
  const mut = useUpdateOrganization(org.id);

  function toggleDay(d: number) {
    setWorkingDays((prev) =>
      prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort(),
    );
  }

  async function save() {
    try {
      await mut.mutateAsync({ working_days: workingDays, business_hours: hours });
      toast.success(t("organizationPage.businessHoursUpdated"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("organizationPage.updateFailed"));
    }
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h2 className="font-bold text-xl">{t("organizationPage.workingDays")}</h2>
        <p className="text-sm text-muted-foreground">
          {t("organizationPage.workingDaysDescription")}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {DAYS.map((d) => {
            const on = workingDays.includes(d.id);
            return (
              <button
                key={d.id}
                onClick={() => canEdit && toggleDay(d.id)}
                disabled={!canEdit}
                className={`px-3 h-9 rounded-control text-sm border transition-colors ${
                  on
                    ? "bg-primary text-primary-foreground border-primary"
                    : "border-input bg-surface text-foreground/70 hover:bg-muted"
                } disabled:opacity-60`}
              >
                {d.short}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <h2 className="font-bold text-xl">{t("organizationPage.businessHours")}</h2>
        <p className="text-sm text-muted-foreground">
          {t("organizationPage.timezoneDescription", { timezone: org.timezone })}
        </p>
        <div className="mt-3 space-y-2">
          {DAYS.map((d) => {
            const h = hours[String(d.id)] ?? { open: "09:00", close: "17:00" };
            const enabled = workingDays.includes(d.id);
            return (
              <div
                key={d.id}
                className={`flex items-center gap-3 rounded-control border border-border p-3 ${!enabled ? "opacity-50" : ""}`}
              >
                <span className="w-12 text-sm font-medium">{d.short}</span>
                <TimePicker
                  value={h.open}
                  disabled={!canEdit || !enabled}
                  onChange={(v) => setHours({ ...hours, [d.id]: { ...h, open: v ?? "" } })}
                  className="w-32"
                />
                <span className="text-xs text-muted-foreground">{t("organizationPage.to")}</span>
                <TimePicker
                  value={h.close}
                  disabled={!canEdit || !enabled}
                  onChange={(v) => setHours({ ...hours, [d.id]: { ...h, close: v ?? "" } })}
                  className="w-32"
                />
              </div>
            );
          })}
        </div>
      </div>

      {canEdit && (
        <button
          onClick={save}
          disabled={mut.isPending}
          className="px-4 h-10 rounded-control bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-50"
        >
          {mut.isPending ? t("organizationPage.saving") : t("organizationPage.saveChanges")}
        </button>
      )}
    </div>
  );
}

function BrandSection({ org, canEdit }: { org: OrganizationRow; canEdit: boolean }) {
  const { t } = useTranslation();
  const [brand, setBrand] = useState({
    primary_color: org.brand_settings?.primary_color ?? "#303030",
    accent_color: org.brand_settings?.accent_color ?? "#22C55E",
    logo_dark_url: org.brand_settings?.logo_dark_url ?? "",
  });
  const mut = useUpdateOrganization(org.id);

  async function save() {
    try {
      await mut.mutateAsync({ brand_settings: brand });
      toast.success(t("organizationPage.brandUpdated"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("organizationPage.updateFailed"));
    }
  }

  return (
    <div className="space-y-5 max-w-xl">
      <h2 className="font-bold text-xl">{t("organizationPage.brandTitle")}</h2>
      <p className="text-sm text-muted-foreground">{t("organizationPage.brandDescription")}</p>

      <div className="grid gap-4 md:grid-cols-2">
        <ColorField
          label={t("organizationPage.primaryColor")}
          value={brand.primary_color}
          onChange={(v) => setBrand({ ...brand, primary_color: v })}
          disabled={!canEdit}
        />
        <ColorField
          label={t("organizationPage.accentColor")}
          value={brand.accent_color}
          onChange={(v) => setBrand({ ...brand, accent_color: v })}
          disabled={!canEdit}
        />
      </div>

      <LogoUpload
        label={t("organizationPage.darkModeLogo")}
        logoUrl={brand.logo_dark_url}
        fallback={null}
        scope={{ kind: "org", orgId: org.id }}
        slot="logo-dark"
        disabled={!canEdit}
        onChange={(v) => setBrand({ ...brand, logo_dark_url: v })}
        previewClassName="bg-slate-900"
      />

      <div className="rounded-control border border-border p-4 flex items-center gap-4">
        <div className="w-12 h-12 rounded-control" style={{ background: brand.primary_color }} />
        <div className="w-12 h-12 rounded-control" style={{ background: brand.accent_color }} />
        <span className="text-xs text-muted-foreground">{t("organizationPage.preview")}</span>
      </div>

      {canEdit && (
        <button
          onClick={save}
          disabled={mut.isPending}
          className="px-4 h-10 rounded-control bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-50"
        >
          {mut.isPending ? t("organizationPage.saving") : t("organizationPage.saveChanges")}
        </button>
      )}
    </div>
  );
}

const ACTIVITY_PAGE_SIZE = 50;

function ActivitySection({ orgId }: { orgId: string }) {
  const { t } = useTranslation();
  const [limit, setLimit] = useState(ACTIVITY_PAGE_SIZE);
  const { data, isLoading, isFetching } = useOrgAuditLog(orgId, limit);
  const hasMore = (data?.length ?? 0) === limit;
  const activityActionLabels: Record<string, string> = {
    create: t("organizationPage.activityActions.create"),
    update: t("organizationPage.activityActions.update"),
    delete: t("organizationPage.activityActions.delete"),
    invite: t("organizationPage.activityActions.invite"),
    login: t("organizationPage.activityActions.login"),
  };
  return (
    <div>
      <h2 className="font-bold text-xl mb-1">{t("organizationPage.activityTitle")}</h2>
      <p className="text-sm text-muted-foreground mb-4">
        {t("organizationPage.activityDescription")}
      </p>
      {isLoading ? (
        <div className="text-sm text-muted-foreground">{t("organizationPage.loading")}</div>
      ) : !data || data.length === 0 ? (
        <div className="rounded-control border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          {t("organizationPage.noActivity")}
        </div>
      ) : (
        <>
          <ul className="divide-y divide-border rounded-control border border-border overflow-hidden">
            {data.map((row) => (
              <li key={row.id} className="p-3 flex items-start gap-3 text-sm">
                <span
                  className={`shrink-0 mt-0.5 px-2 py-0.5 rounded-control text-xs font-medium ${badgeForAction(row.action)}`}
                >
                  {activityActionLabels[row.action] ?? row.action}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="font-medium">
                    {row.resource_type === "organization"
                      ? t("organizationPage.title")
                      : row.resource_type}{" "}
                    <span className="text-muted-foreground font-normal">·</span>{" "}
                    <span className="text-muted-foreground font-mono text-xs">
                      {row.resource_id}
                    </span>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {new Date(row.created_at).toLocaleString("id-ID")}
                  </div>
                </div>
              </li>
            ))}
          </ul>
          {hasMore && (
            <div className="mt-4 flex justify-center">
              <button
                onClick={() => setLimit((n) => n + ACTIVITY_PAGE_SIZE)}
                disabled={isFetching}
                className="px-4 h-9 rounded-control border border-input bg-surface text-sm font-medium hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isFetching ? t("organizationPage.loading") : t("organizationPage.loadMore")}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function badgeForAction(a: string) {
  switch (a) {
    case "create":
      return "bg-success/10 text-success";
    case "delete":
      return "bg-destructive/10 text-destructive";
    case "update":
      return "bg-primary/10 text-primary";
    case "invite":
    case "login":
      return "bg-accent/10 text-accent-foreground";
    default:
      return "bg-muted text-muted-foreground";
  }
}

function DangerSection({
  org,
  role,
}: {
  org: OrganizationRow;
  role: "owner" | "admin" | "member" | null | undefined;
}) {
  const { t } = useTranslation();
  const isOwner = role === "owner";
  const { data: members } = useOrgMembers(org.id);
  const transferable = useMemo(() => (members ?? []).filter((m) => m.role !== "owner"), [members]);

  const [newOwnerId, setNewOwnerId] = useState<string>("");
  const [confirmName, setConfirmName] = useState("");
  const [confirmDelete, setConfirmDelete] = useState("");
  const [transferStep, setTransferStep] = useState<0 | 1 | 2>(0); // 0=idle, 1=review, 2=type-to-confirm
  const [transferConfirmText, setTransferConfirmText] = useState("");
  const [deleteStep, setDeleteStep] = useState<0 | 1 | 2>(0); // 0=idle, 1=warn, 2=type-to-confirm
  const [transferError, setTransferError] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const transferMut = useTransferOwnership(org.id);
  const deleteMut = useDeleteOrganization(org.id);
  const navigate = useNavigate();

  const selectedMember = transferable.find((m) => m.user_id === newOwnerId);
  const memberLabel = (member: (typeof transferable)[number]) => {
    const name = member.display_name?.trim() || member.full_name?.trim();
    if (name && member.email) return `${name} — ${member.email}`;
    return (
      name ||
      member.email ||
      t("organizationPage.memberFallback", { id: member.user_id.slice(0, 8) })
    );
  };
  const selectedMemberLabel = selectedMember
    ? memberLabel(selectedMember)
    : t("organizationPage.selectedMember");
  const transferPhrase = t("organizationPage.transferPhrase");
  const isBusy = transferMut.isPending || deleteMut.isPending;

  function openTransfer() {
    if (!newOwnerId) {
      toast.error(t("organizationPage.pickMember"));
      return;
    }
    setTransferError(null);
    setTransferConfirmText("");
    setTransferStep(1);
  }

  async function confirmTransfer() {
    setTransferError(null);
    try {
      await transferMut.mutateAsync(newOwnerId);
      toast.success(t("organizationPage.ownershipTransferred", { member: selectedMemberLabel }));
      setNewOwnerId("");
      setTransferConfirmText("");
      setTransferStep(0);
    } catch (e) {
      const msg = e instanceof Error ? e.message : t("organizationPage.transferFailed");
      setTransferError(msg);
      toast.error(msg);
    }
  }

  function openDelete() {
    if (confirmName !== org.name) {
      toast.error(t("organizationPage.typeNameToConfirm"));
      return;
    }
    setDeleteError(null);
    setConfirmDelete("");
    setDeleteStep(1);
  }

  async function confirmDeleteAction() {
    setDeleteError(null);
    try {
      await deleteMut.mutateAsync();
      toast.success(t("organizationPage.organizationDeleted"));
      setDeleteStep(0);
      await supabase.auth.getSession();
      navigate({ to: "/dashboard", replace: true });
    } catch (e) {
      const msg = e instanceof Error ? e.message : t("organizationPage.deleteFailed");
      setDeleteError(msg);
      toast.error(msg);
    }
  }

  if (!isOwner) {
    return (
      <div className="rounded-control border border-dashed border-border p-6 text-sm text-muted-foreground">
        {t("organizationPage.ownerOnly")}
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-xl">
      {/* Pengalihan kepemilikan */}
      <div className="rounded-control border border-border p-5">
        <h3 className="font-display font-semibold">{t("organizationPage.transferOwnership")}</h3>
        <p className="text-sm text-muted-foreground mt-1">
          {t("organizationPage.transferDescription")}
        </p>
        <div className="mt-4 space-y-3">
          <Select
            label={t("organizationPage.newOwner")}
            value={newOwnerId}
            onChange={setNewOwnerId}
            disabled={isBusy}
            options={[
              { value: "", label: t("organizationPage.selectMember") },
              ...transferable.map((m) => ({
                value: m.user_id,
                label: memberLabel(m),
              })),
            ]}
          />
          <button
            onClick={openTransfer}
            disabled={isBusy || !newOwnerId}
            className="px-4 h-10 rounded-control border border-input bg-surface text-sm font-medium hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {transferMut.isPending
              ? t("organizationPage.transferring")
              : t("organizationPage.transferOwnership")}
          </button>
        </div>
      </div>

      {/* Hapus organisasi */}
      <div className="rounded-control border border-destructive/40 p-5 bg-destructive/5">
        <h3 className="font-display font-semibold text-destructive">
          {t("organizationPage.deleteOrganization")}
        </h3>
        <p className="text-sm text-muted-foreground mt-1">
          {t("organizationPage.deleteDescription")}
        </p>
        <div className="mt-4 space-y-3">
          <Field
            label={t("organizationPage.typeNameToEnable", { name: org.name })}
            value={confirmName}
            onChange={setConfirmName}
            placeholder={org.name}
            disabled={isBusy}
          />
          <button
            onClick={openDelete}
            disabled={isBusy || confirmName !== org.name}
            className="px-4 h-10 rounded-control bg-destructive text-destructive-foreground text-sm font-medium hover:bg-destructive/90 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {deleteMut.isPending
              ? t("organizationPage.deleting")
              : t("organizationPage.deletePermanently")}
          </button>
        </div>
      </div>

      {/* Pengalihan: Langkah 1 — Tinjau */}
      <AlertDialog
        open={transferStep === 1}
        onOpenChange={(o) => {
          if (!o && !transferMut.isPending) setTransferStep(0);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-500" />
              {t("organizationPage.reviewTransfer")}
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm">
                <p>
                  {t("organizationPage.aboutToTransfer", {
                    organization: org.name,
                    member: selectedMemberLabel,
                  })}
                </p>
                <ul className="list-disc pl-5 space-y-1 text-muted-foreground">
                  <li>{t("organizationPage.fullControl")}</li>
                  <li>{t("organizationPage.demotedToAdmin")}</li>
                  <li>{t("organizationPage.cannotReverse")}</li>
                </ul>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={transferMut.isPending}>
              {t("organizationPage.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                setTransferStep(2);
              }}
              disabled={transferMut.isPending}
            >
              {t("organizationPage.continue")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Pengalihan: Langkah 2 — Ketik untuk mengonfirmasi */}
      <AlertDialog
        open={transferStep === 2}
        onOpenChange={(o) => {
          if (!o && !transferMut.isPending) setTransferStep(0);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("organizationPage.confirmTransfer")}</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3 text-sm">
                <p>
                  {t("organizationPage.typePhraseToConfirm")}{" "}
                  <code className="px-1 py-0.5 rounded bg-muted font-mono">{transferPhrase}</code>
                </p>
                <Field
                  label=""
                  value={transferConfirmText}
                  onChange={setTransferConfirmText}
                  placeholder={transferPhrase}
                  disabled={transferMut.isPending}
                />
                {transferError && (
                  <p className="text-destructive text-sm" role="alert">
                    {transferError}
                  </p>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={transferMut.isPending}>
              {t("organizationPage.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void confirmTransfer();
              }}
              disabled={
                transferMut.isPending || transferConfirmText.trim().toLowerCase() !== transferPhrase
              }
            >
              {transferMut.isPending
                ? t("organizationPage.transferring")
                : t("organizationPage.transferTo", { member: selectedMemberLabel })}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Penghapusan: Langkah 1 — Peringatan */}
      <AlertDialog
        open={deleteStep === 1}
        onOpenChange={(o) => {
          if (!o && !deleteMut.isPending) setDeleteStep(0);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5" />
              {t("organizationPage.permanentlyDeleteQuestion", { organization: org.name })}
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm">
                <p>{t("organizationPage.deleteImmediately")}</p>
                <ul className="list-disc pl-5 space-y-1 text-muted-foreground">
                  <li>{t("organizationPage.allWorkspacesMembersInvitations")}</li>
                  <li>{t("organizationPage.allContactsDealsConversations")}</li>
                  <li>{t("organizationPage.allFilesMediaIntegrations")}</li>
                  <li>{t("organizationPage.allBillingHistoryAuditLogs")}</li>
                </ul>
                <p className="text-destructive font-medium pt-1">{t("organizationPage.noUndo")}</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMut.isPending}>
              {t("organizationPage.keepOrganization")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                setDeleteStep(2);
              }}
              disabled={deleteMut.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {t("organizationPage.understandContinue")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Penghapusan: Langkah 2 — Konfirmasi akhir */}
      <AlertDialog
        open={deleteStep === 2}
        onOpenChange={(o) => {
          if (!o && !deleteMut.isPending) setDeleteStep(0);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-destructive">
              {t("organizationPage.finalConfirmation")}
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3 text-sm">
                <p>{t("organizationPage.typeNameToDelete", { name: org.name })}</p>
                <Field
                  label=""
                  value={confirmDelete}
                  onChange={setConfirmDelete}
                  placeholder={org.name}
                  disabled={deleteMut.isPending}
                />
                {deleteError && (
                  <p className="text-destructive text-sm" role="alert">
                    {deleteError}
                  </p>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMut.isPending}>
              {t("organizationPage.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void confirmDeleteAction();
              }}
              disabled={deleteMut.isPending || confirmDelete !== org.name}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteMut.isPending
                ? t("organizationPage.deleting")
                : t("organizationPage.deleteForever")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/* ------------------------------ Inputs ------------------------------ */

function LogoUpload({
  label,
  logoUrl,
  fallback,
  scope,
  slot,
  disabled,
  onChange,
  previewClassName,
}: {
  label: string;
  logoUrl: string;
  fallback: string | null;
  scope: { kind: "org"; orgId: string };
  slot: string;
  disabled?: boolean;
  onChange: (v: string) => void;
  previewClassName?: string;
}) {
  const { t } = useTranslation();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [showUrlField, setShowUrlField] = useState(false);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const invalid = validateBrandingFile(file);
    if (invalid) {
      toast.error(invalid);
      return;
    }
    setUploading(true);
    try {
      const prevUrl = logoUrl;
      const url = await uploadBrandingAsset(file, scope, slot);
      onChange(url);
      if (isBrandingAssetUrl(prevUrl) && prevUrl !== url) {
        void removeBrandingAsset(prevUrl);
      }
      toast.success(t("organizationPage.logoUploaded"));
    } catch (e2) {
      toast.error(e2 instanceof Error ? e2.message : t("organizationPage.uploadFailed"));
    } finally {
      setUploading(false);
    }
  }

  async function handleRemove() {
    const prevUrl = logoUrl;
    onChange("");
    if (isBrandingAssetUrl(prevUrl)) {
      void removeBrandingAsset(prevUrl);
    }
  }

  return (
    <div>
      <label className="text-xs font-medium text-muted-foreground">{label}</label>
      <div className="mt-1 flex items-center gap-4">
        <div
          className={`w-16 h-16 rounded-control grid place-items-center text-accent-foreground font-display font-bold text-xl overflow-hidden shrink-0 ${
            previewClassName ?? "bg-gradient-accent"
          }`}
        >
          {logoUrl ? (
            <img src={logoUrl} alt={label} className="w-full h-full object-contain" />
          ) : (
            fallback
          )}
        </div>
        <div className="flex-1 space-y-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={disabled || uploading}
              className="px-3 h-9 rounded-control border border-input bg-surface text-sm font-medium hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-1.5"
            >
              {uploading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              {uploading ? t("organizationPage.uploading") : t("organizationPage.upload")}
            </button>
            {logoUrl && (
              <button
                type="button"
                onClick={handleRemove}
                disabled={disabled || uploading}
                className="px-3 h-9 rounded-control border border-input bg-surface text-sm font-medium hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-1.5"
              >
                <X className="w-3.5 h-3.5" /> {t("organizationPage.remove")}
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowUrlField((v) => !v)}
              disabled={disabled}
              className="text-xs text-muted-foreground hover:text-foreground underline disabled:opacity-50"
            >
              {showUrlField ? t("organizationPage.hideUrlField") : t("organizationPage.pasteUrl")}
            </button>
          </div>
          <input ref={fileRef} type="file" accept={BRANDING_ACCEPT} hidden onChange={handleFile} />
          {showUrlField && (
            <input
              value={logoUrl}
              onChange={(e) => onChange(e.target.value)}
              placeholder="https://contoh.com/logo.png"
              disabled={disabled}
              className="w-full h-9 px-3 rounded-control border border-input bg-surface text-sm"
            />
          )}
        </div>
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  disabled,
  readOnly,
  className,
}: {
  label: string;
  value: string;
  onChange?: (v: string) => void;
  placeholder?: string;
  disabled?: boolean;
  readOnly?: boolean;
  className?: string;
}) {
  return (
    <div className={className}>
      <label className="text-xs font-medium text-muted-foreground">{label}</label>
      <input
        value={value}
        onChange={(e) => onChange?.(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        readOnly={readOnly}
        className={`mt-1 w-full h-10 px-3 rounded-control border border-input bg-surface text-sm ${
          readOnly || disabled ? "bg-muted/40 text-muted-foreground" : ""
        }`}
      />
    </div>
  );
}

function TextArea({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  return (
    <div>
      <label className="text-xs font-medium text-muted-foreground">{label}</label>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        rows={3}
        className="mt-1 w-full px-3 py-2 rounded-control border border-input bg-surface text-sm disabled:bg-muted/40 disabled:text-muted-foreground"
      />
    </div>
  );
}

function Select({
  label,
  value,
  onChange,
  options,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  disabled?: boolean;
}) {
  return (
    <div>
      <label className="text-xs font-medium text-muted-foreground">{label}</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        className="mt-1 w-full h-10 px-3 rounded-control border border-input bg-surface text-sm disabled:bg-muted/40 disabled:text-muted-foreground"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function ColorField({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  return (
    <div>
      <label className="text-xs font-medium text-muted-foreground">{label}</label>
      <div className="mt-1 flex items-center gap-2">
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          className="h-10 w-14 rounded-control bg-surface cursor-pointer disabled:opacity-50"
        />
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          className="flex-1 h-10 px-3 rounded-control bg-surface text-sm font-mono disabled:bg-muted/40 disabled:text-muted-foreground"
        />
      </div>
    </div>
  );
}
