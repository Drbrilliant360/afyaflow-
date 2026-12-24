import { fileURLToPath } from 'node:url'

// Explicit path: Tailwind otherwise looks for its config in the directory npm runs from.
const config = fileURLToPath(new URL('./tailwind.config.js', import.meta.url))

export default { plugins: { tailwindcss: { config }, autoprefixer: {} } }
