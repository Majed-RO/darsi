/** @type {import("prettier").Config} */
const config = {
  plugins: ["prettier-plugin-tailwindcss"],
  // Tailwind CSS v4: the class sorter reads the theme from the CSS entry point.
  tailwindStylesheet: "./app/globals.css",
  // Also sort classes inside these helpers, not only in className.
  tailwindFunctions: ["cn", "cva"],
};

export default config;
