/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        vowlens: {
          bg: '#10131C',
          surface: '#181C26',
          elevated: '#1F2432',
          border: '#2B3142',
          gold: '#C9A96E',
          'gold-hover': '#D8BC87',
          ivory: '#F5F1E8',
          rose: '#B98591',
          muted: '#9CA3AF',
        },
        brand: {
          50: '#FBF9F5',
          100: '#F5F1E8',
          200: '#EADEC9',
          300: '#DCC7A4',
          400: '#C9A96E',
          500: '#B59050',
          600: '#98753C',
          700: '#785B2D',
          800: '#564120',
          900: '#372915',
          950: '#10131C',
        },
      },
      fontFamily: {
        serif: ['var(--font-playfair)', 'Playfair Display', 'Georgia', 'Times New Roman', 'serif'],
        sans: ['var(--font-inter)', 'Inter', 'Segoe UI', 'system-ui', '-apple-system', 'sans-serif'],
      },
      letterSpacing: {
        luxury: '0.18em',
        editorial: '0.1em',
      },
    },
  },
  plugins: [],
};
