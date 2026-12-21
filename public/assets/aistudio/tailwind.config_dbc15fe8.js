/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        slate: {
          50: '#fdf9ef',
          100: '#f7efd9',
          200: '#eee0bc',
          300: '#e0cb94',
          400: '#cdb27a',
          500: '#b8913a',
          600: '#8a6a25',
          700: '#5e4315',
          800: '#3d2a0b',
          900: '#2a1a05',
          950: '#1a1003',
        },
        sky: {
          50: '#fffbeb',
          100: '#fef3c7',
          200: '#fde68a',
          300: '#fcd34d',
          400: '#fbbf24',
          500: '#d97706',
          600: '#b45309',
          700: '#92400e',
          800: '#78350f',
          900: '#451a03',
          950: '#2a1002',
        },
      },
    },
  },
  plugins: [],
};
