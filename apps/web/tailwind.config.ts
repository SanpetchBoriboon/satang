import { heroui } from '@heroui/react';
import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './app/**/*.{ts,tsx}',
    './src/**/*.{ts,tsx}',
    // HeroUI keeps its component class lists in @heroui/theme/dist/components/*.js.
    // pnpm does not hoist it into apps/web/node_modules unless it is a direct dependency,
    // so it is listed in package.json; without it overlay classes (inset-0, w-screen, ...)
    // never reach the stylesheet and modals render off-screen.
    './node_modules/@heroui/theme/dist/**/*.{js,ts,jsx,tsx}',
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Notion-like palette, driven by the CSS variables in app/globals.css so it follows dark mode.
        canvas: 'rgb(var(--canvas) / <alpha-value>)',
        surface: 'rgb(var(--surface) / <alpha-value>)',
        ink: 'rgb(var(--ink) / <alpha-value>)',
        muted: 'rgb(var(--muted) / <alpha-value>)',
        border: 'rgb(var(--border) / <alpha-value>)',
      },
      fontFamily: {
        sans: ['Inter', '"Noto Sans Thai"', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        md: '6px',
        lg: '8px',
      },
    },
  },
  plugins: [heroui()],
};

export default config;
