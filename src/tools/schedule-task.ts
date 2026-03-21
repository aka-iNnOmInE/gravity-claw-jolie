import { addScheduledTask, getAllTasks, removeScheduledTask, validateCronSpacing } from "../scheduler.js";

// Input parameters schema for the LLM
export const scheduleTaskInputSchema = {
    type: "object",
    properties: {
        name: {
            type: "string",
            description: "A short, descriptive name for the task (e.g. 'Morning Briefing', 'Water Reminder')",
        },
        cronExpression: {
            type: "string",
            description: "The standard cron expression representing the schedule (e.g. '0 7 * * *' for every day at 7 AM). Format is: minute hour dayOfMonth month dayOfWeek. If the user wants a task right now just for testing, use a cron pattern that triggers very soon.",
        },
        prompt: {
            type: "string",
            description: "The exact instruction you (the AI) should execute when this timer fires. For example: 'Summarize the unread messages from the EUC channel and send them to the primary user.'",
        },
    },
    required: ["name", "cronExpression", "prompt"],
};

export const scheduleTaskTool = {
    name: "schedule_task",
    description: "Schedules a recurring background task or reminder using a cron expression. Use this when the user asks you to remind them about something daily, weekly, or at a specific time. You MUST provide a valid standard cron expression.",
    inputSchema: scheduleTaskInputSchema
};

export async function executeScheduleTask(input: Record<string, unknown>): Promise<string> {
    const { name, cronExpression, prompt } = input as { name: string; cronExpression: string; prompt: string };

    try {
        const spacing = validateCronSpacing(cronExpression);
        if (!spacing.valid) {
            let errorMsg = `⚠️ **Kollisions-Warnung (Cron-Governance):** ${spacing.reason}`;
            if (spacing.alternative) {
                errorMsg += `\n\n**Vorschlag:** Nutze \`${spacing.alternative}\` für einen sicheren Abstand.`;
            }
            return errorMsg;
        }

        const task = addScheduledTask(name, cronExpression, prompt);
        
        return `✅ Aufgabe '${name}' wurde erfolgreich geplant (ID: ${task.id}).\nZeitplan: \`${cronExpression}\`\nNächste Ausführung: Sichergestellt durch Cron-Governance.`;
    } catch (error: any) {
        console.error("❌ Failed to schedule task:", error);
        return `Error scheduling task: ${error.message || "Unknown error"}`;
    }
}

// ─── List Tasks Tool ───────────────────────────────────────────────────────

export const listTasksTool = {
    name: "list_tasks",
    description: "Returns a list of all currently scheduled background tasks and their cron expressions.",
    inputSchema: { type: "object", properties: {} }
};

export async function executeListTasks(): Promise<string> {
    try {
        const tasks = getAllTasks();
        if (tasks.length === 0) return "No tasks are currently scheduled.";
        
        const list = tasks.map(t => `#${t.id}: "${t.name}" [${t.cron_expr}]`).join("\n");
        return `Current scheduled tasks:\n${list}`;
    } catch (error: any) {
        return `Error listing tasks: ${error.message}`;
    }
}

// ─── Delete Task Tool ──────────────────────────────────────────────────────

export const deleteTaskTool = {
    name: "delete_task",
    description: "Deletes a scheduled background task by its ID.",
    inputSchema: {
        type: "object",
        properties: {
            taskId: { type: "integer", description: "The numeric ID of the task to delete (as seen in the list_tasks output)." }
        },
        required: ["taskId"]
    }
};

export async function executeDeleteTask(input: Record<string, unknown>): Promise<string> {
    const { taskId } = input as { taskId: number };
    try {
        const success = removeScheduledTask(taskId);
        if (success) {
            return `Task #${taskId} has been successfully deleted and stopped.`;
        } else {
            return `Could not find a task with ID #${taskId}.`;
        }
    } catch (error: any) {
        return `Error deleting task: ${error.message}`;
    }
}
