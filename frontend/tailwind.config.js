/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ivory: '#F7F6F0',
        sage: {
          DEFAULT: '#718C70',
          dark: '#425B49',
          light: '#E5EEE5',
          muted: '#9AB098',
        },
        terracotta: {
          DEFAULT: '#D98263',
          light: '#F7EAE5',
          dark: '#B86446',
        },
        ink: {
          DEFAULT: '#29332D',
          secondary: '#858C83',
          muted: '#A6ABA3',
        },
        borderwarm: '#E7E8DF',
        roadred: '#C85A53',
      },
      fontFamily: {
        sans: ['Inter', 'Manrope', 'system-ui', 'sans-serif'],
        display: ['Manrope', 'Inter', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        card: '16px',
        panel: '20px',
      },
      boxShadow: {
        soft: '0 2px 12px rgba(41, 51, 45, 0.04)',
        hover: '0 6px 20px rgba(41, 51, 45, 0.07)',
      },
    },
  },
  plugins: [],
};
