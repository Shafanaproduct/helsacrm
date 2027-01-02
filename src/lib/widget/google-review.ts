export const GOOGLE_REVIEW_COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000;

export interface GoogleReviewConfig {
  enabled: boolean;
  url: string | null;
  minRating: number;
  promptText: string;
  buttonText: string;
}

export function googleReviewCooldownKey(widgetId: string): string {
  return `wacrm.widget.google-review.${widgetId}`;
}

export function isGoogleReviewEligible(
  config: GoogleReviewConfig | undefined,
  rating: number,
  recentlyShown: boolean,
  npsScore?: number | null,
): boolean {
  if (!config?.enabled || recentlyShown) return false;
  const url = config.url?.trim();
  if (!url) return false;

  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || !parsed.hostname) return false;
  } catch {
    return false;
  }

  const positiveCsat = Number.isInteger(rating) && rating >= (config.minRating || 4);
  const npsPromoter = typeof npsScore === "number" && Number.isInteger(npsScore) && npsScore >= 9;
  return positiveCsat || npsPromoter;
}
