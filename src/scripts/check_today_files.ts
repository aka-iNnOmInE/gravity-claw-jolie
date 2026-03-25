import * as fs from 'fs';
import * as path from 'path';

const saveDir = path.join(process.cwd(), 'save');
const now = new Date();
const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

function scan(dir: string) {
    const files = fs.readdirSync(dir);
    for (const file of files) {
        const fullPath = path.join(dir, file);
        const stats = fs.statSync(fullPath);
        if (stats.isDirectory()) {
            scan(fullPath);
        } else {
            if (stats.mtimeMs > startOfToday) {
                console.log(`${fullPath} | ${stats.mtime.toLocaleString()}`);
            }
        }
    }
}

console.log('---FILES MODIFIED TODAY---');
scan(saveDir);
console.log('---END ---');
process.exit(0);
