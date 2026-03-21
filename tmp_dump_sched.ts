import { getTaskById, getAllTasks } from "./src/scheduler.js";

const tasks = getAllTasks();
console.log("ACTUAL SCHEDULER TASKS:");
console.log(JSON.stringify(tasks, null, 2));
process.exit(0);
