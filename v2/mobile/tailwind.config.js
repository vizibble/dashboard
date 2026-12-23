/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{js,jsx,ts,tsx}', './src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        // Matches the web client theme (client/src/styles/globals.css).
        brand: {
          50: '#f2fafd',
          100: '#e6f5fa',
          200: '#bfe6f3',
          500: '#3fafd5',
          600: '#2a97bd',
          700: '#176580',
        },
        mist: '#e9eff2',
        ink: '#0f1b22',
        line: '#e1e8ec',
      },
    },
  },
  plugins: [],
};
