function isPrivateIpv4(hostname: string) {
  const octets = hostname.split('.').map(Number);
  if (octets.length !== 4 || octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)) {
    return false;
  }

  return (
    octets[0] === 10 ||
    octets[0] === 127 ||
    (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) ||
    (octets[0] === 192 && octets[1] === 168)
  );
}

function isAllowedReturnUrl(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol === 'garabandalmembros:') {
      const isLogin =
        (url.hostname === 'login' && (url.pathname === '' || url.pathname === '/')) ||
        (!url.hostname && url.pathname === '/login');
      if (!isLogin || url.username || url.password || url.port || url.hash) return false;

      const params = [...url.searchParams.keys()];
      if (params.length === 0) return true;
      if (params.length !== 1 || params[0] !== 'returnTo') return false;

      const returnTo = url.searchParams.get('returnTo');
      if (!returnTo?.startsWith('/')) return false;
      const path = decodeURIComponent(returnTo.split(/[?#]/, 1)[0]);
      return !path.startsWith('//') && !/[\\\s]/.test(path);
    }

    return (
      url.protocol === 'exp:' &&
      (url.hostname === 'localhost' || isPrivateIpv4(url.hostname)) &&
      url.pathname.endsWith('/--/login')
    );
  } catch {
    return false;
  }
}

export async function GET(request: Request) {
  const currentUrl = new URL(request.url);
  const returnTo = currentUrl.searchParams.get('return_to');

  if (!returnTo || !isAllowedReturnUrl(returnTo)) {
    return Response.json({ error: 'Invalid mobile return URL.' }, { status: 400 });
  }

  const destination = new URL(returnTo);
  ['code', 'error', 'error_code', 'error_description', 'type'].forEach((key) => {
    const value = currentUrl.searchParams.get(key);
    if (value) destination.searchParams.set(key, value);
  });

  return new Response(null, {
    status: 302,
    headers: {
      'Cache-Control': 'no-store',
      Location: destination.toString(),
    },
  });
}
