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
        // Forest-green brand scale (matches the finalized SafeHer Route design
        // boards). Both `brand` and `emerald` point at the same forest greens so
        // every existing `brand-*` and `emerald-*` class shifts in one place
        // (the app was authored with a mix of the two).
        brand: {
          50: '#f0fdf4',
          100: '#dcfce7',
          200: '#bbf7d0',
          300: '#86efac',
          400: '#4ade80',
          500: '#22c55e',
          600: '#16a34a',
          700: '#15803d',
          800: '#166534',
          900: '#14532d',
          950: '#052e16',
          dark: '#0f3d2e',
        },
        emerald: {
          50: '#f0fdf4',
          100: '#dcfce7',
          200: '#bbf7d0',
          300: '#86efac',
          400: '#4ade80',
          500: '#22c55e',
          600: '#16a34a',
          700: '#15803d',
          800: '#166534',
          900: '#14532d',
          950: '#052e16',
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
