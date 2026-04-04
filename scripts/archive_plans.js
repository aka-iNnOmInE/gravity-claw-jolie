import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const userHome = process.env.USERPROFILE || process.env.HOME;
const brainDir = path.join(userHome, '.gemini', 'antigravity', 'brain');
const targetDir = path.join(process.cwd(), 'save', 'audit');
const archiveFile = path.join(targetDir, 'plan_archive.md');

console.log(`📂 [ARCHIVE] Scanning brain directory: ${brainDir}`);

if (!fs.existsSync(brainDir)) {
    console.error("❌ Brain directory not found.");
    process.exit(1);
}

const folders = fs.readdirSync(brainDir).filter(f => fs.statSync(path.join(brainDir, f)).isDirectory());
const archives = [];

folders.forEach(id => {
    const planPath = path.join(brainDir, id, 'implementation_plan.md');
    const taskPath = path.join(brainDir, id, 'task.md');
    const walkthroughPath = path.join(brainDir, id, 'walkthrough.md');

    if (fs.existsSync(planPath)) {
        const stats = fs.statSync(planPath);
        const content = fs.readFileSync(planPath, 'utf-8');
        const titleMatch = content.match(/^#\s+(.+)$/m);
        const title = titleMatch ? titleMatch[1] : `Plan ${id.slice(0, 8)}`;
        
        let status = "Gelesen";
        if (fs.existsSync(walkthroughPath)) status = "✅ Umgesetzt";
        else if (fs.existsSync(taskPath)) status = "⏳ In Arbeit";

        const fileName = `plan_${id.slice(0, 8)}.md`;
        const localCopyPath = path.join(targetDir, fileName);
        
        fs.writeFileSync(localCopyPath, content);

        archives.push({
            id,
            title,
            date: stats.mtime,
            status,
            path: `/docs/audit/${fileName}`
        });
    }
});

archives.sort((a, b) => b.date - a.date);

let md = "# 📕 Project Archive: Implementierungspläne\n\n";
md += "Dieses Archiv dokumentiert die Entwicklung von Gravity Claw Jolie durch eine chronologische Sammlung aller genehmigten Pläne.\n\n";
md += "| Datum | Status | Plan-Titel | Link |\n";
md += "| :--- | :--- | :--- | :--- |\n";

archives.forEach(a => {
    const dateStr = a.date.toISOString().split('T')[0];
    md += `| ${dateStr} | ${a.status} | ${a.title} | [📄 Öffnen](${a.path}) |\n`;
});

md += "\n---\n*Automatisch generiert am " + new Date().toLocaleString('de-DE') + "*";

fs.writeFileSync(archiveFile, md);
console.log(`✅ [ARCHIVE] ${archives.length} Pläne archiviert in ${archiveFile}`);
