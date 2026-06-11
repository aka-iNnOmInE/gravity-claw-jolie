import * as fs from 'fs';
import * as path from 'path';

const saveDir = path.join(process.cwd(), 'save');
const files = fs.readdirSync(saveDir).filter(f => f.endsWith('.log') || f.endsWith('.txt'));

files.forEach(file => {
    try {
        let content = fs.readFileSync(path.join(saveDir, file));
        let text = content.toString('utf16le');
        if (text.includes('')) {
             text = content.toString('utf8');
        }
        const lines = text.split('\n');
        lines.forEach((line, idx) => {
            if (line.includes('Failed to process channel') || line.includes('❌')) {
                if (line.includes('channel') || line.includes('Channel')) {
                    console.log(`${file}:${idx + 1}: ${line.trim()}`);
                }
            }
        });
    } catch(e) {}
});
