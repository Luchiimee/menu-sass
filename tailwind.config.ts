import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}", // <--- ESTA ES LA MÁS IMPORTANTE
    "./src/**/*.{js,ts,jsx,tsx,mdx}", // Por si acaso usas src
  ],
  theme: {
    extend: {
      colors: {
        fresco: '#1BB179',
        brasa: '#9A5532',
        ink: '#15160E',
        paper: '#F5F5EF',
        surface: '#ECEBE3',
        card: '#FFFFFF',
        border: '#DEDDD3',
        graphite: '#86877B',
        alert: '#FF4D3D',
        // Home (components/landing): solo tienen valor dentro de .lp (app/landing.css).
        'background': 'oklch(var(--lp-background) / <alpha-value>)',
        'foreground': 'oklch(var(--lp-foreground) / <alpha-value>)',
        'card-foreground': 'oklch(var(--lp-card-foreground) / <alpha-value>)',
        'primary': 'oklch(var(--lp-primary) / <alpha-value>)',
        'primary-foreground': 'oklch(var(--lp-primary-foreground) / <alpha-value>)',
        'secondary': 'oklch(var(--lp-secondary) / <alpha-value>)',
        'secondary-foreground': 'oklch(var(--lp-secondary-foreground) / <alpha-value>)',
        'muted': 'oklch(var(--lp-muted) / <alpha-value>)',
        'muted-foreground': 'oklch(var(--lp-muted-foreground) / <alpha-value>)',
        'accent': 'oklch(var(--lp-accent) / <alpha-value>)',
        'accent-foreground': 'oklch(var(--lp-accent-foreground) / <alpha-value>)',
        'input': 'oklch(var(--lp-input) / <alpha-value>)',
        'ring': 'oklch(var(--lp-ring) / <alpha-value>)',
        'brand': 'oklch(var(--lp-brand) / <alpha-value>)',
        'sun': 'oklch(var(--lp-sun) / <alpha-value>)',
        'mint': 'oklch(var(--lp-mint) / <alpha-value>)',
        'peach': 'oklch(var(--lp-peach) / <alpha-value>)',
      },
      fontFamily: {
        display: ['var(--lp-font-display, var(--font-display))', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        'lp-soft': '0 18px 50px -30px oklch(0.28 0.04 240 / 22%)',
        'lp-card': '0 28px 70px -30px oklch(0.28 0.04 240 / 28%)',
        'lp-float': '0 18px 35px -18px oklch(0.28 0.04 240 / 30%)',
      },
      backgroundImage: {
        "gradient-radial": "radial-gradient(var(--tw-gradient-stops))",
        "gradient-conic":
          "conic-gradient(from 180deg at 50% 50%, var(--tw-gradient-stops))",
      },
    },
  },
  plugins: [],
};
export default config;