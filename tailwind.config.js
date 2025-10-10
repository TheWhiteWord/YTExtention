/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./frontend/src/**/*.{js,ts,jsx,tsx}",
    "./frontend/*.html"
  ],
  theme: {
    extend: {
      colors: {
        'youtube-red': '#FF0000',
        'youtube-dark': '#0F0F0F',
        'gray-850': '#1F2937',
        'gray-750': '#374151'
      },
      spacing: {
        '18': '4.5rem',
        '88': '22rem'
      },
      width: {
        'popup': '400px'
      },
      height: {
        'popup': '600px'
      }
    }
  },
  plugins: [],
}