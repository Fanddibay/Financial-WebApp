import defaultTheme from 'tailwindcss/defaultTheme'
import forms from '@tailwindcss/forms'
import typography from '@tailwindcss/typography'

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{vue,js,ts,jsx,tsx}'],
  theme: {
    container: {
      center: true,
      padding: '1.5rem',
      screens: {
        '2xl': '1200px',
      },
    },
    extend: {
      fontFamily: {
        sans: ['"Inter Variable"', ...defaultTheme.fontFamily.sans],
        display: ['"Plus Jakarta Sans Variable"', '"Inter Variable"', ...defaultTheme.fontFamily.sans],
      },
      colors: {
        slate: {
          50: '#f8f7f5', 100: '#f2f0ec', 200: '#e8e5df', 300: '#cdc8c1',
          400: '#a7a198', 500: '#756f67', 600: '#5f5953', 700: '#403d38',
          800: '#22211f', 900: '#171614', 950: '#100f0e',
        },
        brand: {
          DEFAULT: '#79553c',
          dark: '#533922',
          light: '#ebd5bd',
        },
      },
      boxShadow: {
        soft: '0 10px 30px -12px rgb(48 33 18 / 0.18)',
      },
    },
  },
  plugins: [forms, typography],
}
