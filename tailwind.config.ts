import type { Config } from "tailwindcss";
import plugin from "tailwindcss/plugin";

/**
 * Utilities that resolve to tokens.
 *
 * The point of this file is that `text-secondary` and `bg-raised` mean whatever
 * app/globals.css says they mean today. Feature code writes roles; the identity
 * lives in one `:root` block and can be replaced without touching a component.
 *
 * `ink` and `paper` stay as literal colours because opacity utilities
 * (`border-paper/10`) need a real value to modulate, and because the existing
 * surfaces are built on them. New code should prefer the role tokens.
 */
export default {
  /* En el móvil no hay «pasar por encima»: el navegador lo finge al tocar y el
     botón se queda encendido hasta que se toca otra cosa. Con esto, `hover:`
     solo existe donde hay un cursor. */
  future: { hoverOnlyWhenSupported: true },
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-geist-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-geist-mono)", "ui-monospace", "monospace"],
        serif: ["var(--font-serif)", "Georgia", "serif"],
      },
      colors: {
        ink: "#0a0a0a",
        paper: "#f5f3ee",
        accent: "var(--accent)",
        danger: {
          DEFAULT: "rgb(var(--danger-rgb) / <alpha-value>)",
          surface: "rgb(var(--danger-surface-rgb) / <alpha-value>)",
        },
        success: "rgb(var(--success-rgb) / <alpha-value>)",
        surface: {
          // en canales: con un color entero, `bg-surface-raised/95` no pintaba nada
          DEFAULT: "rgb(var(--ink-rgb) / <alpha-value>)",
          raised: "rgb(var(--surface-raised-rgb) / <alpha-value>)",
          overlay: "rgb(var(--surface-overlay-rgb) / <alpha-value>)",
          sunken: "var(--surface-sunken)",
          pill: "var(--surface-pill)",
        },
        content: {
          DEFAULT: "var(--text)",
          secondary: "var(--text-secondary)",
          muted: "var(--text-muted)",
          faint: "var(--text-faint)",
        },
        line: {
          DEFAULT: "var(--line)",
          strong: "var(--line-strong)",
          focus: "var(--line-focus)",
          overlay: "var(--line-overlay)",
        },
        fill: {
          subtle: "var(--fill-subtle)",
          DEFAULT: "var(--fill)",
          strong: "var(--fill-strong)",
        },
      },
      boxShadow: {
        overlay: "var(--shadow-overlay)",
        popover: "var(--shadow-popover)",
        toast: "var(--shadow-toast)",
        pill: "var(--shadow-pill)",
        scan: "var(--glow-accent)",
        "device-stage": "var(--shadow-device-stage)",
        shot: "var(--shadow-shot)",
      },
      borderRadius: {
        none: "var(--r-none)",
        sm: "var(--r-sm)",
        control: "var(--r-control)",
        md: "var(--r-md)",
        lg: "var(--r-lg)",
        well: "var(--r-well)",
        field: "var(--r-field)",
        menu: "var(--r-menu)",
        sheet: "var(--r-sheet)",
        capsule: "var(--r-capsule)",
        full: "var(--r-full)",
        section: "var(--r-section)",
        sleeve: "var(--r-sleeve)",
      },
      fontSize: {
        display: ["var(--t-display)", { lineHeight: "1.08", letterSpacing: "-0.02em" }],
        title: ["var(--t-title)", { lineHeight: "1.15", letterSpacing: "-0.015em" }],
        heading: ["var(--t-heading)", { lineHeight: "1.25", letterSpacing: "-0.01em" }],
        body: ["var(--t-body)", { lineHeight: "1.45" }],
        sub: ["var(--t-sub)", { lineHeight: "1.4" }],
        caption: ["var(--t-caption)", { lineHeight: "1.35" }],
        micro: ["var(--t-micro)", { lineHeight: "1.3" }],
        tab: ["var(--t-tab)", { lineHeight: "1.3" }],
        chrome: ["var(--t-chrome)", { lineHeight: "1" }],
        // the landing below the hero (F11)
        "land-h2": ["var(--t-land-h2)", { lineHeight: "1", letterSpacing: "-0.04em" }],
        "land-h3": ["var(--t-land-h3)", { lineHeight: "1.08", letterSpacing: "-0.032em" }],
        "land-display": ["var(--t-land-display)", { lineHeight: "0.88", letterSpacing: "-0.045em" }],
        "land-quote": ["var(--t-land-quote)", { lineHeight: "1.375", letterSpacing: "-0.01em" }],
      },
      letterSpacing: {
        label: "var(--track-label)",
      },
      /**
       * Las transparencias que se usan fuera de la escala de 5 en 5.
       *
       * Sin declararlas, `bg-ink/72` no genera nada y el cristal de las
       * cabeceras se queda en transparente: el texto blanco encima de una
       * portada clara deja de leerse justo cuando importa.
       */
      opacity: {
        12: "0.12",
        38: "0.38",
        72: "0.72",
        78: "0.78",
        88: "0.88",
        92: "0.92",
      },
      transitionDuration: {
        fast: "var(--d-fast)",
        base: "var(--d-base)",
        slow: "var(--d-slow)",
      },
      transitionTimingFunction: {
        out: "var(--ease-out)",
        "in-out": "var(--ease-in-out)",
      },
      maxWidth: {
        narrow: "var(--measure-narrow)",
        content: "var(--measure-content)",
      },
      spacing: {
        /** el margen lateral de toda la app (ver «layout» en globals.css) */
        gutter: "var(--gutter)",
        /** una portada en un carril (y la de un carril secundario) */
        "rail-cover": "var(--rail-cover)",
        "rail-cover-sm": "var(--rail-cover-sm)",
        tap: "var(--tap)",
        "tap-lg": "var(--tap-lg)",
        badge: "var(--badge)",
        "badge-inset": "var(--badge-inset)",
        safeTop: "var(--safe-top)",
        safeBottom: "var(--safe-bottom)",
        tabbar: "var(--tabbar-h)",
      },
    },
  },
  plugins: [
    /* Radios concéntricos: la regla y un ejemplo, en globals.css, con los radios. */
    plugin(({ matchComponents, theme }) => {
      const radii = theme("borderRadius");
      const space = theme("spacing");
      matchComponents({ nest: (r) => ({ borderRadius: r, "--r-out": r, "--r-gap": "0px" }) }, { values: radii });
      matchComponents(
        {
          "nest-p": (gap) => ({ padding: gap, "--r-gap": gap }),
          "nest-gap": (gap) => ({ "--r-gap": gap }),
        },
        { values: space },
      );
      matchComponents(
        {
          "rounded-in": (own) => ({
            borderRadius: `max(0px, var(--r-out) - var(--r-gap), min(${own}, (var(--r-gap) - var(--r-out)) * 999))`,
          }),
        },
        { values: { ...radii, DEFAULT: "var(--r-control)" } },
      );
    }),
  ],
} satisfies Config;
