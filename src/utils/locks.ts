import * as path from "path";

/**
 * 🔒 Universal Lock Utility for Gravity Claw (V19.2)
 * Ensures consistent naming for heavy-duty rebuild checkpoints.
 */
export function getRebuildLockPath(chatId: string): string {
    // We use the unique Telegram Chat-ID as the anchor to avoid naming conflicts.
    return path.join(process.cwd(), "save", "audit", `rebuild_${chatId}_checkpoint.json`);
}

/**
 * Check if a channel is currently locked for heavy rebuild.
 */
export function isRebuildLocked(chatId: string, fs: any): boolean {
    const lockPath = getRebuildLockPath(chatId);
    return fs.existsSync(lockPath);
}
