import { SurfaceCard } from "../../../components/BrandSystem";
import { RADAR_PUBLIC_EXPERIMENTAL_TAG } from "../../../data/air/radar-copy";

export function RadarHeroCompact() {
  return (
    <SurfaceCard className="relative overflow-hidden rounded-[2.25rem] border border-[#10344f] bg-[radial-gradient(circle_at_top_left,rgba(16,185,129,0.22),transparent_30%),radial-gradient(circle_at_88%_16%,rgba(245,158,11,0.14),transparent_24%),linear-gradient(135deg,#041521_0%,#082031_28%,#0c2f46_68%,#041521_100%)] p-0 shadow-[0_28px_80px_-24px_rgba(4,21,33,0.72)]">
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,#ffffff08_1px,transparent_1px),linear-gradient(to_bottom,#ffffff07_1px,transparent_1px)] bg-[size:22px_22px]" />
      <div className="relative z-10 p-5 md:p-7">
        <div className="min-w-0 space-y-5 text-white">
          <span className="inline-flex w-fit items-center gap-2 rounded-full border border-amber-300/35 bg-amber-300/10 px-3.5 py-2 text-xs font-black uppercase tracking-[0.14em] text-amber-200">
            <i className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-300" />
            {RADAR_PUBLIC_EXPERIMENTAL_TAG}
          </span>

          <div className="space-y-3">
            <p className="text-xs font-black uppercase tracking-[0.18em] text-emerald-300/85">Justiça ambiental em dados públicos</p>
            <h1 className="max-w-3xl break-words text-3xl font-black leading-[0.94] tracking-[-0.04em] text-white sm:text-5xl xl:text-6xl">
              Observatório do Ar <span className="text-emerald-300">Volta Redonda</span>
            </h1>
          </div>

          <p className="max-w-3xl text-sm font-semibold leading-relaxed text-slate-200 md:text-base">
            Explore registros históricos do INEA, localize estações e compare períodos. Esta base não mostra a qualidade do ar em tempo real.
          </p>

        </div>
      </div>
    </SurfaceCard>
  );
}
