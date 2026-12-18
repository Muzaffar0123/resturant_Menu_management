export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        'mz-primary': '#5b3df5',
        'mz-primary-light': '#8b5cf6',
        'mz-accent': '#7c5cff',
        'mz-navy': '#1e1b4b',
        'mz-lavender': '#f3f0ff',
        'mz-indigo': '#1e1245',
        'mz-purple': '#3b1f8f',
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        'mz-card': '24px',
        'mz-frame': '16px',
      },
      boxShadow: {
        'mz-frame': '0 20px 70px rgba(48,35,112,.16)',
        'mz-card': '0 20px 60px rgba(109,74,255,.15)',
        'mz-button': '0 8px 24px rgba(91,61,245,.40)',
      },
    },
  },
  plugins: [],
}
