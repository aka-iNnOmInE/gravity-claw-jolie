import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';

const AUDIT_DIR = path.join(process.cwd(), 'save', 'audit');
const PERSISTENCE_FILE = path.join(AUDIT_DIR, 'persistence.json');

const FILES_TO_CHECK = [
    'communication_journal.md',
    'lessons_learned.md',
    'knowledge_transfer_archive.md',
    '../memory.md', // Reach out to the parent save folder
    '../user.md'
];

interface FileState {
    lineCount: number;
    byteSize: number;
    hash: string;
    lastUpdate: string;
}

interface PersistenceData {
    files: Record<string, FileState>;
}

function getHash(filePath: string): string {
    if (!fs.existsSync(filePath)) return '';
    const buffer = fs.readFileSync(filePath);
    return crypto.createHash('sha256').update(buffer).digest('hex');
}

function verifyIntegrity() {
    console.log('🛡️ Starting MATHEMATICAL Integrity Audit (Bits & Bytes)...');
    
    let persistence: PersistenceData = { files: {} };
    if (fs.existsSync(PERSISTENCE_FILE)) {
        persistence = JSON.parse(fs.readFileSync(PERSISTENCE_FILE, 'utf-8'));
    }

    let allPassed = true;
    const errors: string[] = [];

    for (const fileName of FILES_TO_CHECK) {
        const filePath = path.join(AUDIT_DIR, fileName);
        if (!fs.existsSync(filePath)) {
            console.log(`⚠️  Warning: ${fileName} not found. Skipping.`);
            continue;
        }

        const buffer = fs.readFileSync(filePath);
        const currentCount = buffer.toString().split('\n').length;
        const currentSize = buffer.length;
        const currentHash = crypto.createHash('sha256').update(buffer).digest('hex');
        const previousData = persistence.files[fileName];

        console.log(`Checking ${fileName}...`);
        
        if (previousData) {
            console.log(`  File: ${fileName}`);
            console.log(`  Current: ${currentSize} bytes | Baseline: ${previousData.byteSize} bytes`);
            console.log(`  Current Hash: ${currentHash}`);
            console.log(`  Baseline Hash: ${previousData.hash}`);
            
            // 1. Math Check: Size must not decrease
            if (currentSize < previousData.byteSize) {
                const errorMsg = `❌ ERROR (MATH): ${fileName} SHRUNK in size! (${previousData.byteSize} -> ${currentSize} bytes)`;
                errors.push(errorMsg);
                allPassed = false;
            } 
            
            // 2. Continuity Check (Prefix Validation)
            // Note: This is a strict bit-by-bit check if the old content is still at the start.
            // We read the first N bytes (where N = previous byte size) and compare its hash.
            const oldContentBuffer = buffer.slice(0, previousData.byteSize);
            const oldContentHash = crypto.createHash('sha256').update(oldContentBuffer).digest('hex');

            if (oldContentHash !== previousData.hash) {
                const errorMsg = `❌ ERROR (INTEGRITY): ${fileName} content was MODIFIED or REWRITTEN! (Hash mismatch at byte ${previousData.byteSize})`;
                errors.push(errorMsg);
                allPassed = false;
            }

            if (allPassed) {
                if (currentSize > previousData.byteSize) {
                    console.log(`  ✅ Passed: File grew by ${currentSize - previousData.byteSize} bytes. Content prefix is valid.`);
                } else {
                    console.log(`  ⚠️  Warning: File size identical. No new data.`);
                }
            }
        } else {
            console.log(`  🆕 First audit for ${fileName}. Baseline set to ${currentSize} bytes.`);
        }

        // Update persistence only if strictly valid (grew or same with valid prefix)
        if (allPassed) {
            persistence.files[fileName] = {
                lineCount: currentCount,
                byteSize: currentSize,
                hash: currentHash,
                lastUpdate: new Date().toISOString()
            };
        }
    }

    if (allPassed) {
        fs.writeFileSync(PERSISTENCE_FILE, JSON.stringify(persistence, null, 2));
        console.log('\n🌟 MATHEMATICAL INTEGRITY PASSED 🌟');
        console.log('Byte-by-Byte validation confirmed. History is permanent.');
        process.exit(0);
    } else {
        console.error('\n🚨 INTEGRITY AUDIT FAILED 🚨');
        errors.forEach(e => console.error(e));
        console.error('The mathematical rule "Incremental files cannot get smaller" was VIOLATED.');
        process.exit(1);
    }
}

verifyIntegrity();
