export interface SemearBuildInfo {
  buildId: string;
  releaseLabel: string;
  builtAt: string;
}

const g = globalThis as unknown as Record<string, string | undefined>;

export const BUILD_INFO: SemearBuildInfo = {
  buildId: typeof __SEMEAR_BUILD_ID__ === "string" ? __SEMEAR_BUILD_ID__ : g.__SEMEAR_BUILD_ID__ ?? "dev-local",
  releaseLabel: typeof __SEMEAR_RELEASE_LABEL__ === "string" ? __SEMEAR_RELEASE_LABEL__ : g.__SEMEAR_RELEASE_LABEL__ ?? "SEMEAR Atlas",
  builtAt: typeof __SEMEAR_BUILD_TIME__ === "string" ? __SEMEAR_BUILD_TIME__ : g.__SEMEAR_BUILD_TIME__ ?? ""
};
