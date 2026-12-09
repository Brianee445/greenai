/** @type {import('tailwindcss').Config} */
const token = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;

export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  // Theme is driven by <html data-theme="light|dark"> (see src/theme/ThemeProvider.tsx)
  darkMode: ['selector', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        bg: token('bg'),
        surface: token('surface'),
        'surface-2': token('surface-2'),
        line: token('line'),
        fg: token('fg'),
        muted: token('muted'),
        accent: token('accent'),
        'accent-hover': token('accent-hover'),
        'accent-ink': token('accent-ink'),
        'on-accent': token('on-accent'),
        danger: token('danger'),
        warn: token('warn'),
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' }
        },
        bounce: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-5px)' }
        },
        pulse: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.5' }
        },
        pingSlow: {
          '0%': { transform: 'scale(0.6)', opacity: '0.8' },
          '100%': { transform: 'scale(1.6)', opacity: '0' }
        },
        orb: {
          '0%, 100%': { transform: 'scale(1)' },
          '50%': { transform: 'scale(1.25)' }
        },
        popIn: {
          '0%': { opacity: '0', transform: 'scale(0.96) translateY(4px)' },
          '100%': { opacity: '1', transform: 'scale(1) translateY(0)' }
        },
        micRing: {
          '0%': { boxShadow: '0 0 0 0 rgb(var(--c-danger) / 0.5)' },
          '100%': { boxShadow: '0 0 0 14px rgb(var(--c-danger) / 0)' }
        }
      },
      animation: {
        fadeIn: 'fadeIn 0.3s ease-out',
        bounce: 'bounce 0.6s infinite',
        pulse: 'pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'ping-slow': 'pingSlow 1.8s ease-out infinite',
        orb: 'orb 1.4s ease-in-out infinite',
        popIn: 'popIn 0.18s ease-out',
        micRing: 'micRing 1.2s ease-out infinite'
      }
    },
  },
  plugins: [],
};
