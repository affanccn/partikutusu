import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        surface: {
          DEFAULT: '#12131a',
          elevated: '#1a1c26',
          border: '#2a2d3d',
        },
      },
    },
  },
  plugins: [],
};

export default config;
