export type MobilePlatform = 'ios' | 'android';

export const parseMobilePlatform = (value: unknown): MobilePlatform | null =>
  value === 'ios' || value === 'android' ? value : null;

/**
 * Remote switch for the fee button in the app, per store: `MOBILE_QUOTA_CHECKOUT_PLATFORMS=ios,android`.
 * Empty or missing means off, so the button can be hidden without an app release.
 */
export const isQuotaCheckoutEnabled = (
  platform: MobilePlatform | null,
  setting = process.env.MOBILE_QUOTA_CHECKOUT_PLATFORMS,
) => platform !== null
  && (setting ?? '').split(',').map((item) => item.trim().toLowerCase()).includes(platform);
