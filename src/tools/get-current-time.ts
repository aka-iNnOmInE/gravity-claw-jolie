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

            const formatted = now.toLocaleString("en-US", {
                weekday: "long",
                year: "numeric",
                month: "long",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
                timeZoneName: "long",
                ...(tz ? { timeZone: tz } : {}),
            });

            const iso = tz
                ? now.toLocaleString("sv-SE", { timeZone: tz }).replace(" ", "T")
                : now.toISOString();

            return JSON.stringify({
                formatted,
                iso,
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
