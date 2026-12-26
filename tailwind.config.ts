import type { Config } from "tailwindcss";

export default {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}"
  ],
  // Touch screens get stuck showing hover styles after a touch or swipe.
  future: { hoverOnlyWhenSupported: true },
  theme: {
    extend: {
      boxShadow: {
        glass: "0 10px 30px rgba(0,0,0,.12)"
      },
      backdropBlur: {
        ios: "18px"
      }
    }
  },
  plugins: []
} satisfies Config;
