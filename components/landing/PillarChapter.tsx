import Photo from "./Photo";
import Rail from "./Rail";
import Reveal from "./Reveal";
import { BLURRED_SIZES, PILLAR_PHOTOS, PILLARS, SCREENS } from "./pillars";

/**
 * M4 · Colecciona / Proyecta / Comparte: the product, three times.
 *
 * Words on one side, the app big on the other — the structure it already had,
 * with the phone now standing in the room: the pillar's photograph behind it,
 * blurred to light, falling off at the edges.
 *
 * Three shapes, one DOM:
 * - a phone reads top to bottom: the claim, the stage edge to edge (fading in
 *   and out of the black, no hard edge), the detail, the points as a rail;
 * - a tablet held upright (`md`) stacks the same, with air: the stage as a
 *   panel the width of the container, the three points in a row;
 * - from `lg` the twelve columns: the words in five, the stage in six,
 *   sticky, swapping sides from one chapter to the next.
 *
 * The sticky stage carries no transform of its own (a translated sticky
 * element quietly stops sticking): the reveal and the drift live inside it.
 *
 * Two phones, one per size, shown by CSS: the scale is right in the server's
 * HTML, so nothing jumps when the page hydrates. The hidden one is not on
 * screen, so it does not animate.
 */
export default function PillarChapter({ index }: { index: number }) {
  const p = PILLARS[index];
  const Screen = SCREENS[p.id];
  const photo = PILLAR_PHOTOS[p.id];
  const flip = index % 2 === 1;

  const text = flip ? "lg:col-span-5 lg:col-start-8" : "lg:col-span-5 lg:col-start-1";
  const stage = flip ? "lg:col-span-6 lg:col-start-1" : "lg:col-span-6 lg:col-start-7";

  return (
    <section id={p.id} aria-labelledby={`${p.id}-title`} className="scroll-mt-16 pt-24 md:pt-32 lg:scroll-mt-8 lg:pt-40">
      <div className="land-container grid grid-cols-1 lg:grid-cols-12 lg:gap-x-6">
        <Reveal className={`lg:row-start-1 ${text}`}>
          <div className="flex items-baseline gap-4">
            <span className="mono text-micro text-accent">{String(index + 1).padStart(2, "0")}</span>
            <span className="mono text-micro text-paper/60">{p.kicker}</span>
          </div>
          <h2 id={`${p.id}-title`} className="mt-5 text-land-xl uppercase tracking-[-0.015em] text-paper">
            {p.word}
          </h2>
          <p className="mt-6 max-w-[22ch] text-land-lg text-paper md:max-w-[26ch] lg:max-w-[24ch]">{p.lead}</p>
        </Reveal>

        {/* the stage */}
        <div
          data-parallax
          className={`stage-fade relative isolate -mx-[var(--land-pad)] mt-10 flex h-[var(--land-stage-h)] items-center justify-center overflow-hidden rounded-panel md:mx-0 md:mt-12 lg:sticky lg:top-[12vh] lg:row-span-2 lg:row-start-1 lg:mt-0 lg:self-start ${stage}`}
        >
          <Photo
            img={photo.img}
            sizes={BLURRED_SIZES}
            treatment="stage"
            position={photo.position}
            parallax={-4}
            scrim={false}
            imgClassName="scale-[1.2]"
          />
          <div aria-hidden className="stage-vignette absolute inset-0" />
          <Reveal delay={80} className="relative">
            <div className="rounded-[46px] shadow-device-stage ring-1 ring-paper/10">
              <div className="lg:hidden">
                <Screen scale={0.62} />
              </div>
              <div className="hidden lg:block">
                <Screen scale={0.72} />
              </div>
            </div>
          </Reveal>
        </div>

        <Reveal delay={120} className={`mt-10 md:mt-12 lg:row-start-2 ${text}`}>
          <p className="max-w-[46ch] text-land-md text-paper/70">{p.body}</p>

          {/* the specifics, so the big line has something to stand on: a rail
              on a phone, a row of three on a tablet, a stack beside the phone */}
          <div className="mt-8 lg:mt-10">
            <Rail
              label={`${p.word}, en detalle`}
              cardClassName="w-[72vw] max-w-[280px]"
              from="md"
              focusable
              gridClassName="lg:grid-cols-1 lg:gap-3"
            >
              {p.points.map((pt) => (
                <Point key={pt.label} label={pt.label} text={pt.text} />
              ))}
            </Rail>
          </div>

          {/* the aside you would actually say out loud — no rule, no dash: the
              size is enough, and the accent is for what is live */}
          <p className="mt-10 max-w-[28ch] text-land-card text-paper lg:mt-12">{p.aside}</p>
        </Reveal>
      </div>
    </section>
  );
}

function Point({ label, text }: { label: string; text: string }) {
  return (
    <div className="h-full min-h-[var(--land-cell-min)] rounded-lg bg-fill-subtle p-5 lg:min-h-0">
      <h3 className="mono text-micro text-paper/60">{label}</h3>
      <p className="mt-2 text-pretty text-body leading-relaxed text-paper/85">{text}</p>
    </div>
  );
}
