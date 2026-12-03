import { APP_LINK_PATHS, IOS_APP_ID } from '../../../lib/mobileAppLinks';

// A Apple lê este ficheiro (sem extensão, em JSON) para saber que links abrem a app.
export const dynamic = 'force-static';

export function GET() {
  return Response.json(
    {
      applinks: {
        // Formato do iOS 13 em diante.
        details: [{ appIDs: [IOS_APP_ID], components: APP_LINK_PATHS.map((path) => ({ '/': path })) }],
      },
    },
    { headers: { 'Cache-Control': 'public, max-age=3600' } },
  );
}
