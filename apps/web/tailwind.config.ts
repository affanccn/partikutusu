import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
        display: [
          'ui-rounded',
          'Arial Rounded MT Bold',
          'Trebuchet MS',
          'Segoe UI',
          'system-ui',
          'sans-serif',
        ],
      },
      colors: {
        surface: {
          DEFAULT: '#12102b',
          elevated: '#1b1742',
          border: '#312b63',
        },
      },
    },
  },
  plugins: [],
};

export default config;
