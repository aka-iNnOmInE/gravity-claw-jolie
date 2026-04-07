import fs from 'fs';

const content = fs.readFileSync('c:\\Users\\heinz\\Desktop\\Gravity Claw\\save\\audit\\2026-04-05_Debugging log_01.md', 'utf8');
const lines = content.split('\n');

let inCodeBlock = false;
let fenceType = '';

lines.forEach((line, index) => {
    const match = line.match(/^(\s*)(`{3,4})(.*)$/);
    if (match) {
        const type = match[2];
        if (!inCodeBlock) {
            inCodeBlock = true;
            fenceType = type;
            console.log(`L${index + 1}: Start ${type} (${match[3]})`);
        } else {
            if (type === fenceType) {
                inCodeBlock = false;
                console.log(`L${index + 1}: End ${type}`);
            } else {
                 console.log(`L${index + 1}: Nested/Mismatch ${type} while in ${fenceType}`);
            }
        }
    }
});

if (inCodeBlock) {
    console.log('Unclosed code block at end of file!');
}
