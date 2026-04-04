import * as fs from "fs";
import * as path from "path";

const logPath = path.join(process.cwd(), "save", "chat.log");
const stats = fs.statSync(logPath);
const buffer = Buffer.alloc(4000);
const fd = fs.openSync(logPath, 'r');
fs.readSync(fd, buffer, 0, 4000, Math.max(0, stats.size - 4000));
fs.closeSync(fd);

console.log(buffer.toString('utf-8'));
