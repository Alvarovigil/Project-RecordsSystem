/**
 * La gente, los racks y los discos de ejemplo de la portada.
 *
 * Un disco lleva todo el hilo (`THREAD`): está en tu colección, entra en un
 * rack, se comparte y lleva a otros. Lo que tienes tú es `OWNED`, y ningún
 * paso enseña como tuyo algo que no esté ahí.
 *
 * Los discos son de verdad; la gente no, y donde sale lo dice. Los racks están
 * montados para que cada disco esté en tres: así, saltando de uno a otro
 * (Hop), siempre hay a dónde ir y nada cambia de altura.
 */
export type RecordId = keyof typeof RECORDS;

export const RECORDS = {
  rumours: { title: "Rumours", artist: "Fleetwood Mac", year: 1977, cover: "fleetwood-mac-rumours-526351" },
  hotel: { title: "Hotel California", artist: "Eagles", year: 1976, cover: "eagles-hotel-california-1571555" },
  zeppelin: { title: "Led Zeppelin IV", artist: "Led Zeppelin", year: 1971, cover: "led-zeppelin-led-zeppelin-iv-1015465" },
  arms: { title: "Brothers In Arms", artist: "Dire Straits", year: 1985, cover: "dire-straits-brothers-in-arms-2462721" },
  etta: { title: "At Last!", artist: "Etta James", year: 1960, cover: "etta-james-at-last-5466884" },
  elton: { title: "Diamonds", artist: "Elton John", year: 2017, cover: "elton-john-diamonds-13731060" },
  currents: { title: "Currents", artist: "Tame Impala", year: 2015, cover: "tame-impala-currents-7252111" },
  demon: { title: "Demon Days", artist: "Gorillaz", year: 2005, cover: "gorillaz-demon-days-36145336" },
  sunday: { title: "Black Sunday", artist: "Cypress Hill", year: 1993, cover: "cypress-hill-black-sunday-12387973" },
  pulp: { title: "Pulp Fiction", artist: "Varios artistas", year: 1994, cover: "various-pulp-fiction-music-from-the-motion-picture-376354" },
  estopa: { title: "Estopa", artist: "Estopa", year: 1999, cover: "estopa-estopa-9267144" },
  querer: { title: "El Mal Querer", artist: "Rosalía", year: 2018, cover: "rosalia-el-mal-querer-12746598" },
  motomami: { title: "Motomami", artist: "Rosalía", year: 2022, cover: "rosalia-motomami-23206178" },
  lux: { title: "Lux", artist: "Rosalía", year: 2025, cover: "rosalia-lux-35578378" },
  billie: { title: "Hit Me Hard And Soft", artist: "Billie Eilish", year: 2024, cover: "billie-eilish-hit-me-hard-and-soft-34773263" },
  fotos: { title: "Debí Tirar Más Fotos", artist: "Bad Bunny", year: 2025, cover: "bad-bunny-debi-tirar-mas-fotos-35474179" },
  dune: { title: "Dune: Part Two", artist: "Hans Zimmer", year: 2024, cover: "hans-zimmer-dune-part-two-original-motion-picture-soundtrack-29970571" },
  guardians: { title: "Guardians Of The Galaxy", artist: "Varios artistas", year: 2014, cover: "various-guardians-of-the-galaxy-awesome-mix-vol-1-6149924" },
} as const;

export const RACKS: { title: string; owner: string; initials: string; records: RecordId[] }[] = [
  { title: "Cara B", owner: "Luci Arroyo", initials: "LA", records: ["rumours", "etta", "zeppelin", "arms", "hotel", "elton"] },
  { title: "Sonido de sótano", owner: "Inés Camarena", initials: "IC", records: ["demon", "sunday", "pulp", "estopa", "zeppelin", "currents"] },
  { title: "Viajes en coche", owner: "Bruno Sáez", initials: "BS", records: ["hotel", "arms", "guardians", "pulp", "fotos", "rumours"] },
  { title: "Domingo por la mañana", owner: "Luci Arroyo", initials: "LA", records: ["etta", "rumours", "currents", "querer", "elton", "hotel"] },
  { title: "Con los ojos cerrados", owner: "Inés Camarena", initials: "IC", records: ["dune", "pulp", "guardians", "currents", "lux", "arms"] },
  { title: "Bailar en la cocina", owner: "Bruno Sáez", initials: "BS", records: ["fotos", "motomami", "estopa", "guardians", "demon", "billie"] },
  { title: "Recién llegados", owner: "Teo Vidal", initials: "TV", records: ["lux", "fotos", "billie", "dune", "querer", "motomami"] },
  { title: "Cenas que se alargan", owner: "Teo Vidal", initials: "TV", records: ["querer", "estopa", "lux", "etta", "sunday", "elton"] },
  { title: "A todo volumen", owner: "Luci Arroyo", initials: "LA", records: ["zeppelin", "sunday", "demon", "motomami", "billie", "dune"] },
];

export const racksWith = (id: RecordId) => RACKS.filter((r) => r.records.includes(id));

/** el disco que acompaña toda la página */
export const THREAD: RecordId = "rumours";

/** tu colección de ejemplo: doce, con el del hilo dentro */
export const OWNED: RecordId[] = [
  "hotel", "demon", "etta", "zeppelin",
  "motomami", "rumours", "arms", "querer",
  "billie", "pulp", "estopa", "elton",
];

export const src = (slug: string) => `/covers/${slug}.jpg`;
