
const { getChatLoggerDB } = require('./src/chat_logger.js');
const db = getChatLoggerDB();
const groups = db.prepare("SELECT DISTINCT chat_id, chat_title FROM group_logs").all();
console.log(JSON.stringify(groups, null, 2));
process.exit(0);
