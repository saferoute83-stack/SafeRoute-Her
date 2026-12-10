/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./client/index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
    "./client/src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#ecfdf5',
          100: '#d1fae5',
          200: '#a7f3d0',
          300: '#6ee7b7',
          400: '#34d399',
          500: '#10b981',
          600: '#059669',
          700: '#047857',
          800: '#065f46',
          900: '#064e3b',
          950: '#032c21',
          dark: '#0e3a2f',
        },
        risk: {
          highBg: '#FEE2E2',
          highText: '#DC2626',
          highBorder: '#FECACA',
          medBg: '#FEF3C7',
          medText: '#D97706',
          medBorder: '#FDE68A',
          lowBg: '#E0F2FE',
          lowText: '#0284C7',
          lowBorder: '#BAE6FD',
          greenBg: '#DCFCE7',
          greenText: '#15803D',
          greenBorder: '#BBF7D0',
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      boxShadow: {
        'sos': '0 0 0 16px rgba(239, 68, 68, 0.15), 0 0 0 32px rgba(239, 68, 68, 0.08)',
        'sos-pulse': '0 0 0 24px rgba(239, 68, 68, 0.22), 0 0 0 44px rgba(239, 68, 68, 0.1)',
        'card': '0 4px 20px -2px rgba(16, 185, 129, 0.08), 0 2px 6px -1px rgba(0, 0, 0, 0.04)',
      }
    },
  },
  plugins: [],
}
