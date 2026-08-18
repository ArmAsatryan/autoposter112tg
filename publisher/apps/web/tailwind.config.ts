import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: {
          950: "#070b14",
          900: "#0c1220",
          800: "#121a2b",
          700: "#1b263b",
        },
        accent: {
          DEFAULT: "#3ee0c5",
          dim: "#1aa58f",
        },
      },
      boxShadow: {
        glow: "0 0 40px rgba(62, 224, 197, 0.12)",
      },
    },
  },
  plugins: [],
};

export default config;
