/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ["class"],
  content: [
    "./pages/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./app/**/*.{ts,tsx}",
    "./src/**/*.{ts,tsx}",
  ],
  prefix: "",
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      fontFamily: {
        inter: ['var(--font-inter)', 'sans-serif'],
        ibm: ['var(--font-ibm)', 'sans-serif'],
        din: ['var(--font-din)', 'sans-serif'],
        // Fusion (v2) design system keys. Tokens live in src/fusion/styles/fusion.css.
        "fu-sans": ["var(--font-ui)"],
        "fu-mono": ["var(--font-mono)"],
      },
      fontSize: {
        base: "12px", // Ganti default font-size menjadi 16px
        "2xs": "8px", // Ganti ukuran font sm
        xs: "10px", // Ganti ukuran font sm
        sm: "12px", // Ganti ukuran font sm
        lg: "14px", // Ganti ukuran font lg
        xl: "16px", // Ganti ukuran font xl
        "2xl": "20px", // Menambahkan ukuran font baru
        // Fusion type scale: size / line height (/ tracking). Use as text-fu-13.
        "fu-11": ["11px", { lineHeight: "14px" }],
        "fu-12": ["12px", { lineHeight: "16px" }],
        "fu-13": ["13px", { lineHeight: "16px" }],
        "fu-14": ["14px", { lineHeight: "20px" }],
        "fu-15": ["15px", { lineHeight: "20px" }],
        "fu-16": ["16px", { lineHeight: "24px" }],
        "fu-17": ["17px", { lineHeight: "24px" }],
        "fu-18": ["18px", { lineHeight: "24px", letterSpacing: "-0.01em" }],
        "fu-20": ["20px", { lineHeight: "28px", letterSpacing: "-0.01em" }],
        "fu-22": ["22px", { lineHeight: "28px", letterSpacing: "-0.01em" }],
        "fu-24": ["24px", { lineHeight: "28px" }],
        "fu-28": ["28px", { lineHeight: "36px", letterSpacing: "-0.02em" }],
        "fu-36": ["36px", { lineHeight: "44px", letterSpacing: "-0.01em" }],
        "fu-44": ["44px", { lineHeight: "48px", letterSpacing: "-0.02em" }],
        "fu-52": ["52px", { lineHeight: "56px", letterSpacing: "-0.02em" }],
      },
      colors: {
        border: "hsl(var(--border))",
        input2: "hsl(var(--input))",
        input: "#101014",
        ring: "hsl(var(--ring))",
        background: "var(--ground, #0e0e11)",
        gold: "#ca8a04",
        card2: "rgba(19, 19, 25, 1)",
        card3: "rgba(33, 33, 44, 0.5)",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },

        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        // Fusion colours. Values are CSS variables from src/fusion/styles/fusion.css.
        "fu-ground": "var(--ground)",
        "fu-panel": "var(--panel)",
        "fu-raised": "var(--raised)",
        "fu-hover": "var(--hover)",
        "fu-press": "var(--press)",
        "fu-chip": "var(--chip)",
        "fu-chip-faint": "var(--chip-faint)",
        "fu-line": "var(--line)",
        "fu-line-2": "var(--line-2)",
        "fu-line-strong": "var(--line-strong)",
        "fu-outline": "var(--outline)",
        "fu-grid": "var(--grid)",
        "fu-guide": "var(--guide)",
        "fu-guide-soft": "var(--guide-soft)",
        "fu-text": "var(--text)",
        "fu-text-2": "var(--text-2)",
        "fu-ink": "var(--ink)",
        "fu-amber": "var(--amber)",
        "fu-amber-hover": "var(--amber-hover)",
        "fu-up": "var(--up)",
        "fu-up-fill": "var(--up-fill)",
        "fu-up-area": "var(--up-area)",
        "fu-up-bar": "var(--up-bar)",
        "fu-down": "var(--down)",
        "fu-down-fill": "var(--down-fill)",
        "fu-down-area": "var(--down-area)",
        "fu-down-bar": "var(--down-bar)",
        "fu-flat": "var(--flat)",
        "fu-hf-none": "var(--hf-none)",
        "fu-hf-safe": "var(--hf-safe)",
        "fu-hf-caution": "var(--hf-caution)",
        "fu-hf-risk": "var(--hf-risk)",
        "fu-bar-1": "var(--bar-1)",
        "fu-bar-2": "var(--bar-2)",
        "fu-bar-3": "var(--bar-3)",
        "fu-series-2": "var(--series-2)",
        "fu-radio-ring": "var(--radio-ring)",
        "fu-scrim-sheet": "var(--scrim-sheet)",
        "fu-scrim-dialog": "var(--scrim-dialog)",
        "fu-brand-white": "var(--brand-white)",
        "fu-brand-white-ink": "var(--brand-white-ink)",
        "fu-brand-white-hover": "var(--brand-white-hover)",
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
        // Fusion radii
        "fu-panel": "20px",
        "fu-block": "14px",
        "fu-row": "12px",
        "fu-sm": "8px",
        "fu-xs": "6px",
        "fu-input": "10px",
        "fu-pill": "999px",
        "fu-round": "50%",
        "fu-sheet": "28px 28px 0 0",
        "fu-tabbar": "31px",
      },
      boxShadow: {
        // Fusion elevation
        "fu-toast": "0 8px 24px rgba(0,0,0,0.45)",
        "fu-menu": "0 16px 40px rgba(0,0,0,0.50)",
        "fu-pop": "0 16px 48px rgba(0,0,0,0.50)",
        "fu-dialog": "0 24px 64px rgba(0,0,0,0.50)",
        "fu-sheet-up": "0 -8px 32px rgba(0,0,0,0.40)",
        "fu-ring-gap": "0 0 0 4px var(--panel)",
        "fu-ring-well": "inset 0 0 0 2px #F5F5F7",
      },
      zIndex: {
        // Fusion layers
        "fu-content": "1",
        "fu-sticky": "2",
        "fu-popover": "6",
        "fu-scrim": "10",
        "fu-sheet": "11",
        "fu-menu": "20",
        "fu-toast": "30",
        "fu-top": "40",
        "fu-top-2": "41",
        "fu-float": "50",
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
}
