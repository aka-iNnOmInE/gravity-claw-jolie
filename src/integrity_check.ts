import Database from 'better-sqlite3';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Gravity Claw Integrity Utility
 * Performs PRAGMA checks on vital SQLite databases.
 */
export async function performIntegratedAudit(): Promise<{ success: boolean; results: string[] }> {
    const dbFiles = [
        'save/memory.sqlite',
        'save/group_logs.sqlite',
        'save/chat.sqlite'
    ];

    let overallSuccess = true;
    const results: string[] = [];

    for (const dbFile of dbFiles) {
        const fullPath = path.resolve(process.cwd(), dbFile);
        if (!fs.existsSync(fullPath)) {
            results.push(`${dbFile}: MISSING`);
            continue;
        }

        try {
            const db = new Database(fullPath, { readonly: true, timeout: 5000 });
            const check: any = db.prepare('PRAGMA integrity_check').get();
            const status = (check && check.integrity_check === 'ok') ? 'OK' : `FAIL (${JSON.stringify(check)})`;
            
            if (status !== 'OK') overallSuccess = false;
            results.push(`${dbFile}: ${status}`);
            db.close();
        } catch (err: any) {
            overallSuccess = false;
            results.push(`${dbFile}: ERROR (${err.message})`);
        }
    }

    return { success: overallSuccess, results };
}

// CLI Support
if (import.meta.url.endsWith(process.argv[1] || '')) {
    performIntegratedAudit().then(res => {
        console.log(JSON.stringify(res, null, 2));
        process.exit(res.success ? 0 : 1);
    });
}
