/**
 * Token desain Rentify (DESIGN.md — Rentify Fintech Mobility, turunan ZaloPay Blue).
 * Bangun ulang CSS (opsional, butuh Node.js):  cd resources && npm install && npm run build:css
 */
module.exports = {
  content: ['../app/views/**/*.ejs', '../app/core/helpers.js', '../app/controllers/**/*.js', '../public/assets/js/**/*.js'],
  theme: {
    extend: {
      colors: {
        surface: '#f8f9ff', 'surface-dim': '#c5dbff', 'surface-bright': '#f8f9ff',
        'surface-container-lowest': '#ffffff', 'surface-container-low': '#eff3ff', 'surface-container': '#e6eeff',
        'surface-container-high': '#dde9ff', 'surface-container-highest': '#d3e3ff',
        'on-surface': '#001c39', 'on-surface-variant': '#424655', 'inverse-surface': '#163151', 'inverse-on-surface': '#ebf1ff',
        outline: '#727687', 'outline-variant': '#c2c6d8', 'surface-tint': '#0055d4',
        primary: '#0052cc', 'on-primary': '#ffffff', 'primary-container': '#0068ff', 'on-primary-container': '#fbf9ff',
        'inverse-primary': '#b2c5ff', secondary: '#006d3e', 'on-secondary': '#ffffff', 'secondary-container': '#5bfba2',
        'on-secondary-container': '#007240', tertiary: '#7f5100', 'on-tertiary': '#ffffff', 'tertiary-container': '#a06700',
        error: '#ba1a1a', 'on-error': '#ffffff', 'error-container': '#ffdad6', 'on-error-container': '#93000a',
        'primary-fixed': '#dae2ff', 'primary-fixed-dim': '#b2c5ff', 'on-primary-fixed': '#001848', 'on-primary-fixed-variant': '#0040a2',
        'secondary-fixed': '#5ffea5', 'secondary-fixed-dim': '#3ae18b', 'on-secondary-fixed': '#00210f', 'on-secondary-fixed-variant': '#00522d',
        'tertiary-fixed': '#ffddb6', 'tertiary-fixed-dim': '#ffb95a', 'on-tertiary-fixed': '#2a1800', 'on-tertiary-fixed-variant': '#643f00',
        background: '#f8f9ff', 'on-background': '#001c39', 'surface-variant': '#d3e3ff',
        'blue-50': '#e6f0ff', 'blue-100': '#cce1ff', 'blue-600': '#0053cc', 'blue-700': '#003e99',
        green: '#03ca77', 'green-50': '#e6faf1', red: '#e31748', 'red-50': '#fce8ec', orange: '#faa828', 'orange-50': '#fff6ea',
        dark: '#001f3e', 'dark-600': '#001932',
        'gray-25': '#f8fafc', 'gray-50': '#f1f5f9', 'gray-100': '#e2e8f0', 'gray-200': '#cbd5e1', 'gray-300': '#94a3b8', 'gray-400': '#334c65',
        'border-header': '#e6e9ec',
      },
      borderRadius: { DEFAULT: '0.25rem', lg: '0.5rem', xl: '0.75rem', '2xl': '1rem', '3xl': '1.5rem', full: '9999px' },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', '"Helvetica Neue"', 'Arial', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
      },
      fontSize: {
        'headline-xl': ['40px', { lineHeight: '48px', fontWeight: '700' }],
        'headline-xl-mobile': ['32px', { lineHeight: '40px', fontWeight: '700' }],
        'headline-lg': ['32px', { lineHeight: '40px', fontWeight: '600' }],
        'headline-lg-mobile': ['26px', { lineHeight: '34px', fontWeight: '600' }],
        'headline-md': ['24px', { lineHeight: '32px', fontWeight: '600' }],
        'title-md': ['18px', { lineHeight: '24px', fontWeight: '600' }],
        'body-md': ['16px', { lineHeight: '24px' }],
        'body-sm': ['14px', { lineHeight: '20px' }],
        'label-md': ['14px', { lineHeight: '20px', fontWeight: '600' }],
        'label-sm': ['12px', { lineHeight: '16px', fontWeight: '500' }],
      },
      boxShadow: {
        card: '0 2px 8px rgba(0,31,62,0.06)',
        'card-hover': '0 8px 24px rgba(0,31,62,0.12)',
        brand: '0 4px 12px rgba(0,104,255,0.25)',
        'brand-lg': '0 6px 16px rgba(0,104,255,0.35)',
        float: '0 12px 40px rgba(0,31,62,0.08)',
      },
      keyframes: {
        'fade-up': { '0%': { opacity: '0', transform: 'translateY(14px)' }, '100%': { opacity: '1', transform: 'none' } },
        drive: { '0%': { transform: 'translateX(-8px)' }, '50%': { transform: 'translateX(8px)' }, '100%': { transform: 'translateX(-8px)' } },
        flow: { '0%': { strokeDashoffset: '24' }, '100%': { strokeDashoffset: '0' } },
        shimmer: { '0%': { backgroundPosition: '-400px 0' }, '100%': { backgroundPosition: '400px 0' } },
      },
      animation: {
        'fade-up': 'fade-up .6s cubic-bezier(.2,.7,.2,1) both',
        drive: 'drive 6s ease-in-out infinite',
        flow: 'flow 1s linear infinite',
      },
    },
  },
  plugins: [],
};
