// Neutrals lean navy, so the darkest step belongs with the blue. They and the
// text accent are CSS variables (see src/index.css), so muted text keeps a
// 4.5:1 contrast in both themes.
const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;

const neutral = Object.fromEntries(
  [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950].map((step) => [step, token(`neutral-${step}`)])
);

module.exports = {
  content: [
    "./index.html",
    "./src/**/*.{js,jsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        slate: neutral,
        primary: '#0b6bd0',
        'background-light': '#f5f8fc',
        'background-dark': '#0c1526',
        // Severity is the only place these hues are used for fills.
        severity: {
          critical: '#d92d32',
          high: '#ec7a1c',
          medium: '#e5b32a',
          low: '#6f9fd8',
        },
      },
      textColor: {
        primary: token('accent-text'),
      },
      fontFamily: {
        display: ['Inter', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'monospace'],
      },
      borderRadius: {
        DEFAULT: '0.25rem',
        lg: '0.5rem',
        xl: '0.75rem',
        full: '9999px',
      },
      gridTemplateColumns: {
        24: 'repeat(24, minmax(0, 1fr))',
      },
      transitionTimingFunction: {
        DEFAULT: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
      keyframes: {
        'fade-in': {
          from: { opacity: '0', transform: 'translateY(6px)' },
          to: { opacity: '1', transform: 'none' },
        },
      },
      animation: {
        'fade-in': 'fade-in 240ms cubic-bezier(0.22, 1, 0.36, 1)',
      },
    },
  },
  plugins: [
    require('@tailwindcss/forms'),
  ],
}
