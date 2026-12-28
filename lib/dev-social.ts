import data from "@/data/vinilos.json";
import type {
  ActivityEvent,
  ImportStatus,
  LibraryRepository,
  Recommendation,
  RecommendationTarget,
  ShallowProfile,
} from "@/lib/data/types";
import type { Vinyl } from "@/lib/types";
import { SAMPLE_WISHES, wishPath } from "@/lib/wish-link";

/**
 * Recomendar, bloquear e importar, con la sesión de mentira.
 *
 * El backend local no tiene nada de esto (son cosas entre personas de verdad),
 * así que sin esto las pantallas no se podrían ni abrir en desarrollo. Todo
 * vive en memoria: recargar lo devuelve a su sitio y no escribe en ningún
 * lado. Solo lo carga hooks/useSocial cuando FAKE_SESSION está puesto.
 *
 * Para ver los otros caminos: `localStorage["rackr.dev.social"]` = "fail" |
 * "partial" | "empty" | un número («20»: tantas recomendaciones).
 */
const vinyls = data as Vinyl[];
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const mode = () => localStorage.getItem("rackr.dev.social") ?? "";

const PEOPLE: ShallowProfile[] = [
  "Marta Ferrán",
  "Teo Lázaro",
  "Irene Vidal Santamaría de la Concepción",
  "Pau Ribas",
  "Lucía Ortega",
  "Hugo Prats",
  "Nora Sanz",
  "Dani Moll",
  "Eva Cano",
  "Leo Rey",
].map((displayName, i) => ({
  id: `dev-${i}`,
  displayName,
  username: displayName.split(" ")[0].normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(),
  avatarUrl: null,
}));

const release = (v: Vinyl) => ({ slug: v.id, title: v.title, artist: v.artist, cover: v.cover ?? null });

let received: Recommendation[] = [
  {
    id: "dev-r1",
    at: new Date().toISOString(),
    from: PEOPLE[0],
    note: "Ponlo de noche y entero, que la cara B es otra cosa.",
    release: {
      slug: "miles-davis-kind-of-blue-2772432",
      title: "Kind Of Blue",
      artist: "Miles Davis",
      cover:
        "/api/cover?url=https%3A%2F%2Fi.discogs.com%2FHocOgI_8yE8Ggm3X0gCbXOy0IjNiP_rNr2a24dizxz4%2Frs%3Afit%2Fg%3Asm%2Fq%3A90%2Fh%3A500%2Fw%3A500%2FczM6Ly9kaXNjb2dz%2FLWRhdGFiYXNlLWlt%2FYWdlcy9SLTI3NzI0%2FMzItMTMwMjg0NjQ4%2FOC5qcGVn.jpeg",
    },
  },
  {
    id: "dev-r2",
    at: new Date().toISOString(),
    from: PEOPLE[2],
    note: "",
    list: { id: "dev-list", title: "Domingos por la mañana", slug: "domingos", ownerHandle: "teo" },
  },
  {
    id: "dev-r3",
    at: new Date().toISOString(),
    from: PEOPLE[1],
    note: "La primera vez me pareció frío. Dale tres vueltas con auriculares, sin mirar el móvil, y luego me dices si no te has quedado pillado con el bajo. A mí me duró todo el verano.",
    release: release(vinyls[0]),
  },
  // un rack que ya no existe: no se tiene que ver
  { id: "dev-r4", at: new Date().toISOString(), from: PEOPLE[3], note: "" },
];
const hoursAgo = (h: number) => new Date(Date.now() - h * 36e5).toISOString();
const someRack = (title: string, owner: ShallowProfile) => ({
  id: `dev-${title}`,
  title,
  slug: "dev",
  ownerId: owner.id,
  ownerHandle: owner.username,
});
/** el río de Actividad: filas con muchas portadas, con una y sin ninguna */
const river: ActivityEvent[] = [
  ...vinyls.slice(2, 9).map((v, i): ActivityEvent => ({
    id: `dev-a${i}`,
    kind: "added",
    at: hoursAgo(1 + i / 100),
    actor: PEOPLE[1],
    list: someRack("Lo último que ha entrado en casa", PEOPLE[1]),
    release: release(v),
    mine: false,
  })),
  { id: "dev-l1", kind: "list-saved", at: hoursAgo(3), actor: PEOPLE[2], list: someRack("Domingos por la mañana", PEOPLE[1]), mine: false },
  { id: "dev-a9", kind: "added", at: hoursAgo(28), actor: PEOPLE[2], list: someRack("Escuchar con luz baja", PEOPLE[2]), release: release(vinyls[12]), mine: false },
  { id: "dev-f1", kind: "followed", at: hoursAgo(30), actor: PEOPLE[4], target: PEOPLE[0], mine: false },
  { id: "dev-l2", kind: "list-created", at: hoursAgo(75), actor: PEOPLE[5], list: someRack("Para cocinar", PEOPLE[5]), mine: false },
];
let blocked: ShallowProfile[] = PEOPLE.slice(7, 9);
const reported = new Set<string>();
let accepts = true;
let wishLink: string | null = null;
const sentTo = new Set<string>();
let running: ImportStatus | null = null;

export const devSocial: Partial<LibraryRepository> = {
  features: async () => ({ safety: true, recommendations: true, imports: true, wishSharing: true }),
  blockProfile: async (id) => {
    await wait(300);
    if (mode() === "fail") throw new Error("dev");
    // también la gente de la comunidad de ejemplo, que no está en PEOPLE
    const who = PEOPLE.find((p) => p.id === id) ?? { id, displayName: id, username: id, avatarUrl: null };
    blocked = [who, ...blocked];
  },
  unblockProfile: async (id) => {
    await wait(300);
    if (mode() === "fail") throw new Error("dev");
    blocked = blocked.filter((p) => p.id !== id);
  },
  blockedProfiles: async () => {
    await wait(300);
    return mode() === "empty" ? [] : blocked;
  },
  report: async (_target, id) => {
    await wait(400);
    if (mode() === "fail") return { ok: false, error: "Has llegado al máximo de denuncias por hoy. Prueba mañana." };
    if (reported.has(id)) return { ok: true, already: true };
    reported.add(id);
    return { ok: true };
  },
  recommendationTargets: async () => {
    await wait(400);
    if (mode() === "empty") return [];
    return PEOPLE.map((p, i): RecommendationTarget => ({ ...p, already: i === 3 }));
  },
  // la de verdad escribe en data/vinilos.json: probando no se guarda nada
  upsertRelease: async (release) => release,
  recommend: async (id) => {
    await wait(250);
    if (mode() === "fail") throw new Error("dev");
    if (mode() === "partial" && id === "dev-0")
      return { ok: false, error: "A esta persona no le puedes recomendar nada ahora mismo." };
    return { ok: true };
  },
  recommendations: async () => {
    if (mode() === "empty") return [];
    const many = Number(mode());
    if (!many) return received;
    return Array.from({ length: many }, (_, i) => ({ ...received[i % received.length], id: `dev-many-${i}` }));
  },
  activity: async () => (mode() === "empty" ? [] : river),
  coversOfLists: async (ids) =>
    Object.fromEntries(ids.map((id) => [id, vinyls.slice(4, 7).flatMap((v) => v.cover ?? [])])),
  dismissRecommendation: async (id) => {
    received = received.filter((r) => r.id !== id);
  },
  acceptsRecommendations: async () => accepts,
  setAcceptsRecommendations: async (v) => {
    await wait(200);
    if (mode() === "fail") throw new Error("dev");
    accepts = v;
  },
  wishLink: async () => wishLink,
  shareWishes: async () => {
    await wait(400);
    if (mode() === "fail") throw new Error("No se ha podido hacer. Inténtalo otra vez.");
    // la que se puede abrir en desarrollo (lib/wish-link-server)
    return (wishLink = wishPath(SAMPLE_WISHES));
  },
  stopSharingWishes: async () => {
    await wait(300);
    if (mode() === "fail") throw new Error("dev");
    wishLink = null;
    sentTo.clear();
  },
  wishTargets: async () => {
    await wait(400);
    return mode() === "empty" ? [] : PEOPLE.map((p) => ({ ...p, already: sentTo.has(p.id) }));
  },
  sendWishes: async (id) => {
    await wait(250);
    if (mode() === "fail") throw new Error("dev");
    sentTo.add(id);
    return { ok: true };
  },
  previewImport: async (_t, ids) => {
    await wait(500);
    const already = Math.min(ids.length, 31);
    const rest = ids.length - already;
    const ready = Math.floor(rest / 2);
    return { total: ids.length, already, ready, toFetch: rest - ready, minutes: Math.ceil((rest - ready) / 40), fromWishlist: 0, makesWishlistPrivate: false };
  },
  startImport: async (target, ids) => {
    running = { id: "dev-import", target, state: "running", startedAt: new Date().toISOString(), total: ids.length, pending: ids.length, added: 0, already: 0, notVinyl: 0, failed: 0 };
    return running;
  },
  stepImport: async () => {
    await wait(700);
    if (mode() === "fail") throw new Error("No hay conexión.");
    const s = running!;
    const n = Math.min(s.pending, Math.ceil(s.total / 8));
    running = { ...s, pending: s.pending - n, added: s.added + n, state: s.pending - n === 0 ? "done" : "running" };
    return running;
  },
  lastImport: async () => running,
  stopImport: async () => (running = { ...running!, state: "done" }),
  undoImport: async () => {
    const removed = running?.added ?? 0;
    running = running && { ...running, state: "undone" };
    return { removed, kept: 0 };
  },
};
