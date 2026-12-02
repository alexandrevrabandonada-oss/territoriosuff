export const CLOUDFLARE_DYNAMIC_APP_SHELL_PREFIXES: readonly string[];

export function buildCloudflareRedirectsContent(
  staticRoutes: ReadonlyArray<{ path: string }>,
  getStaticFileName: (pathname: string) => string
): string;
