import { ANDROID_CERT_SHA256, ANDROID_PACKAGE } from '../../../lib/mobileAppLinks';

// O Android lê este ficheiro para confirmar que a app pode abrir os links deste domínio.
export const dynamic = 'force-static';

export function GET() {
  return Response.json(
    ANDROID_CERT_SHA256.length
      ? [{
        relation: ['delegate_permission/common.handle_all_urls'],
        target: { namespace: 'android_app', package_name: ANDROID_PACKAGE, sha256_cert_fingerprints: ANDROID_CERT_SHA256 },
      }]
      : [],
    { headers: { 'Cache-Control': 'public, max-age=3600' } },
  );
}
