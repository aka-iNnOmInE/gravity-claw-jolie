import type { Tool } from "./index.js";

export const getCurrentTimeTool: Tool = {
    name: "get_current_time",

    description:
        "Get the current date and time with timezone information. Use this when the user asks what time it is, the current date, or anything time-related.",

    inputSchema: {
        type: "object" as const,
        properties: {
            timezone: {
                type: "string",
                description:
                    'Optional IANA timezone (e.g. "America/New_York", "Europe/London"). Defaults to the system timezone.',
            },
        },
        required: [],
    },

    async execute(input: Record<string, unknown>): Promise<string> {
        const tz = (input.timezone as string) || undefined;

        try {
            const now = new Date();

            const time = now.toLocaleString("de-DE", {
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
                timeZoneName: "short",
                ...(tz ? { timeZone: tz } : {}),
            });

            const weekday = now.toLocaleString("de-DE", {
                weekday: "long",
                ...(tz ? { timeZone: tz } : {}),
            });

            const date = now.toLocaleString("de-DE", {
                year: "numeric",
                month: "long",
                day: "numeric",
                ...(tz ? { timeZone: tz } : {}),
            });

            return JSON.stringify({
                time,
                weekday,
                date,
                timezone: tz || Intl.DateTimeFormat().resolvedOptions().timeZone,
                unixMs: now.getTime(),
            });
        } catch {
            return JSON.stringify({
                error: `Invalid timezone: "${tz}". Use IANA format like "America/New_York".`,
            });
        }
    },
};
