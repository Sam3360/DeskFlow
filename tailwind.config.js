/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './client/index.html',
    './client/src/**/*.{js,ts,jsx,tsx}',
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        bg: 'var(--df-bg)',
        sidebar: 'var(--df-sidebar)',
        surface: 'var(--df-surface)',
        elevated: 'var(--df-elevated)',
        hover: 'var(--df-hover)',
        border: 'var(--df-border)',
        'border-strong': 'var(--df-border-strong)',
        'text-primary': 'var(--df-text-primary)',
        'text-secondary': 'var(--df-text-secondary)',
        'text-muted': 'var(--df-text-muted)',
        accent: 'var(--df-accent)',
        'accent-hover': 'var(--df-accent-hover)',
        'accent-soft': 'var(--df-accent-soft)',
      },
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        'df-sm': '0 1px 2px 0 rgba(0, 0, 0, 0.25)',
        'df-md': '0 4px 16px -2px rgba(0, 0, 0, 0.35)',
        'df-lg': '0 12px 32px -4px rgba(0, 0, 0, 0.5)',
      },
    },
  },
  plugins: [],
};
