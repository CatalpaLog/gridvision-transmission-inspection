import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
const root = resolve(import.meta.dirname, '..')
for (const file of ['index.html', 'src/main.js', 'src/views/Review.vue', 'src/services/api.js']) await readFile(resolve(root, file))
console.log('frontend source smoke passed')
