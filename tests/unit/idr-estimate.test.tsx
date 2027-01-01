import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/use-currency", () => ({
  useLiveIdrFormatter: () => ({
    convertToIdr: (cents: number | null | undefined, currency?: string | null) => {
      if (typeof cents !== "number" || !Number.isFinite(cents)) return null;
      if (currency === "EUR") return null;
      return currency === "IDR" ? cents / 100 : (cents / 100) * 15000;
    },
    formatIdr: (value: number | null | undefined) =>
      typeof value === "number" ? `Rp ${value.toLocaleString("id-ID")}` : "Memuat kurs…",
  }),
}));

import { IdrEstimate, IdrEstimateProvider } from "@/components/app/billing/idr-estimate";

function renderEstimate(currency: string, cents = 1000) {
  return renderToStaticMarkup(
    createElement(IdrEstimateProvider, null, createElement(IdrEstimate, { currency, cents })),
  );
}

describe("IDR billing estimates", () => {
  it("shows the converted estimate and the original amount together", () => {
    const markup = renderEstimate("USD");

    expect(markup).toContain("Rp 150.000");
    expect(markup).toContain("perkiraan; nilai asli");
    expect(markup).toContain("US$10,00");
  });

  it("preserves the original currency when no exchange rate is available", () => {
    const markup = renderEstimate("EUR");

    expect(markup).toContain("€10,00");
    expect(markup).toContain("perkiraan IDR belum tersedia");
    expect(markup).not.toContain("Rp 150.000");
  });

  it("does not label native IDR amounts as estimates", () => {
    const markup = renderEstimate("IDR");

    expect(markup).toContain("Rp 10");
    expect(markup).not.toContain("perkiraan");
  });
});
