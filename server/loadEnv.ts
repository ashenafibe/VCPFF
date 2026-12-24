import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';

// Load environment files cleanly with precedence:
// existing process.env > .env.local > .env
const cwd = process.cwd();
for (const filename of ['.env.local', '.env']) {
  const filePath = path.resolve(cwd, filename);
  if (fs.existsSync(filePath)) {
    dotenv.config({ path: filePath });
  }
}
