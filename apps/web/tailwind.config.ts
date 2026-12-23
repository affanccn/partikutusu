import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          'var(--font-veylo-sans)',
          'var(--font-plus-jakarta)',
          'ui-rounded',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          'Segoe UI',
          'sans-serif',
        ],
        display: [
          'var(--font-veylo-sans)',
          'var(--font-plus-jakarta)',
          'ui-rounded',
          'Arial Rounded MT Bold',
          'Segoe UI',
          'system-ui',
          'sans-serif',
        ],
      },
      colors: {
        veylo: {
          bg: 'var(--veylo-bg)',
          deep: 'var(--veylo-bg-deep)',
          surface: 'var(--veylo-surface)',
          soft: 'var(--veylo-surface-soft)',
          elevated: 'var(--veylo-surface-elevated)',
          input: 'var(--veylo-surface-input)',
          sheet: 'var(--veylo-surface-sheet)',
          orange: 'var(--veylo-accent-start)',
          'orange-deep': 'var(--veylo-accent-end)',
          muted: 'var(--veylo-text-muted)',
          subtle: 'var(--veylo-text-subtle)',
        },
        surface: {
          DEFAULT: '#081e52',
          elevated: '#0b2a6f',
          border: 'rgba(164, 198, 255, 0.18)',
        },
      },
      borderRadius: {
        'veylo-sm': 'var(--veylo-radius-sm)',
        'veylo-md': 'var(--veylo-radius-md)',
        'veylo-lg': 'var(--veylo-radius-lg)',
        'veylo-xl': 'var(--veylo-radius-xl)',
      },
      maxWidth: {
        'veylo-app': 'var(--veylo-app-max-w)',
      },
      minHeight: {
        touch: 'var(--veylo-touch-min)',
      },
      minWidth: {
        touch: 'var(--veylo-touch-min)',
      },
    },
  },
  plugins: [],
};

export default config;
