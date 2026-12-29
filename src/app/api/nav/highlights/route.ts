import { localizedContentPath } from '../../../../lib/content/locale-paths';
import { NextResponse } from 'next/server';
import { cmsListCategoryHighlights } from '../../../../lib/cms/queries';
import { getPublicStatuses } from '../../../../lib/content/preview';
import { PUBLIC_NAV_ORDER, PUBLIC_LOCALES, categoryHref, type CategoryKey } from '../../../../lib/cms/categories';

export const dynamic = 'force-dynamic';

/**
 * Mega-menu feed: top items per category for the given locale, used by the
 * client SiteHeaderV2 to render article links inside each dropdown / mobile
 * accordion. Preview-aware — admins with the preview cookie get drafts so the
 * menu can be tested before cutover.
 *
 *   GET /api/nav/highlights?locale=pt   ->   { historia: [...], ... }
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const locale = PUBLIC_LOCALES.find((code) => code === url.searchParams.get('locale')) ?? 'pt';
  const statuses = await getPublicStatuses();

  const entries = await Promise.all(
    PUBLIC_NAV_ORDER.map(async (key: CategoryKey) => {
      const items = await cmsListCategoryHighlights(key, locale, { limit: 5, statuses });
      return [
        key,
        {
          href: categoryHref(key, locale),
          items: items.map((i) => ({ title: i.title, href: localizedContentPath(i.type, locale, i.slug) })),
        },
      ] as const;
    }),
  );

  return NextResponse.json(
    Object.fromEntries(entries),
    { headers: { 'Cache-Control': 'private, max-age=60' } },
  );
}
