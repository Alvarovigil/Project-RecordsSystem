/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "upload.wikimedia.org" },
      { protocol: "https", hostname: "i.discogs.com" },
      { protocol: "https", hostname: "img.discogs.com" },
    ],
  },
  transpilePackages: ["three"],

  /**
   * Sin la «N» de Next en desarrollo. Desde Next 15 flota abajo a la
   * izquierda, justo encima de la pestaña Colección de la barra del móvil, y
   * tapa lo que se está probando. Los errores siguen saliendo en su capa.
   */
  devIndicators: false,

  /**
   * Lo que Next 14 hacía sin pedírselo. Desde Next 15 una página dinámica no
   * se reutiliza al volver a ella con un enlace: se vuelve a pedir al servidor
   * y se ve su `loading.tsx` en cada cambio de pestaña. Treinta segundos era
   * el valor de antes y es el que esta app da por hecho.
   */
  experimental: {
    staleTimes: { dynamic: 30 },
  },

  /**
   * A build can be told to write somewhere else.
   *
   * Verifying a change with a production build while `next dev` is running
   * means both processes writing the same `.next` — and the loser is the dev
   * server, which ends up serving chunks that no longer exist ("Cannot find
   * module './1682.js'") or hanging mid-compile with a corrupt webpack cache.
   * Vercel and `npm run build` are untouched; this only gives a throwaway
   * verification build somewhere private to go.
   */
  distDir: process.env.NEXT_DIST_DIR || ".next",

  /**
   * El enlace de una lista de deseos es la llave para verla: ni a los
   * buscadores, tampoco su imagen, ni a las webs a las que se salga desde ella.
   */
  async headers() {
    return [
      {
        source: "/deseos/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
    ];
  },

  /**
   * Cada lista de tu estantería tiene su dirección (lib/shelf-address), y todas
   * son la misma página. Así, y no con un trozo variable en la ruta, cambiar de
   * lista o volver con «atrás» no vuelve a montar la estantería.
   */
  async rewrites() {
    return [
      { source: "/coleccion/:rack", destination: "/coleccion" },
      { source: "/coleccion/:persona/:rack", destination: "/coleccion" },
    ];
  },

  /**
   * One canonical origin, always.
   *
   * With www and the apex both serving the app, the same person can be on two
   * different origins without noticing — and a browser keeps their cookies
   * apart. Sign-in breaks on exactly that: the PKCE verifier is written on the
   * origin where you pressed the button and read on the origin Supabase sends
   * you back to. Different host, no cookie, "code verifier not found".
   *
   * A redirect, not a rewrite: a rewrite would keep two live addresses and the
   * bug with them. This collapses www into the apex before anything is stored.
   */
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.rackr.club" }],
        destination: "https://rackr.club/:path*",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
