import { createContext, useContext, type ReactNode } from "react";
import { useLiveIdrFormatter } from "@/hooks/use-currency";
import { formatMoney } from "@/lib/currency/format";

type IdrFormatter = ReturnType<typeof useLiveIdrFormatter>;

const IdrFormatterContext = createContext<IdrFormatter | null>(null);

export function IdrEstimateProvider({ children }: { children: ReactNode }) {
  const formatter = useLiveIdrFormatter({ fromCents: true });
  return <IdrFormatterContext.Provider value={formatter}>{children}</IdrFormatterContext.Provider>;
}

export function IdrEstimate({
  cents,
  currency,
}: {
  cents: number | null | undefined;
  currency: string | null | undefined;
}) {
  const formatter = useContext(IdrFormatterContext);
  if (!formatter) throw new Error("IdrEstimate must be rendered inside IdrEstimateProvider");
  if (cents == null || !Number.isFinite(cents)) return <>—</>;

  const sourceCurrency = currency?.trim().toUpperCase() || "IDR";
  const original = formatMoney(cents, sourceCurrency, {
    locale: "id-ID",
    fromCents: true,
    maximumFractionDigits: 2,
  });
  const converted = formatter.convertToIdr(cents, sourceCurrency);

  if (converted == null) {
    return (
      <span>
        {original}{" "}
        {sourceCurrency !== "IDR" && (
          <span className="text-xs text-muted-foreground">(perkiraan IDR belum tersedia)</span>
        )}
      </span>
    );
  }

  return (
    <span>
      {formatter.formatIdr(converted)}
      {sourceCurrency !== "IDR" && (
        <span className="ml-1 text-xs text-muted-foreground">
          (perkiraan; nilai asli {original})
        </span>
      )}
    </span>
  );
}
