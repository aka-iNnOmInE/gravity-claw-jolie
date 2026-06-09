import { getCalendarApi } from "../google-auth.js";

// --- List Events Tool ---
export const googleCalendarListTool = {
    name: "google_calendar_list",
    description: "Lists upcoming calendar events for a specific Google account.",
    inputSchema: {
        type: "object",
        properties: {
            account: { type: "string", enum: ["main", "assistant"], description: "Which account to check (main: heinz.maroschek@gmail.com, assistant: assi.openclaw@gmail.com)" },
            maxResults: { type: "integer", description: "How many events to return (default 10)", default: 10 },
            calendarName: { type: "string", description: "Optional: Name of the shared calendar to check (e.g. 'Alex'). If not provided, lists from all visible calendars." }
        },
        required: ["account"]
    }
};

export async function executeGoogleCalendarList(input: Record<string, unknown>): Promise<string> {
    const { account, maxResults = 10, calendarName } = input as { account: "main" | "assistant"; maxResults?: number; calendarName?: string };
    try {
        const calendar = await getCalendarApi(account);
        
        // 1. Get all available calendars
        const calendarList = await calendar.calendarList.list();
        const availableCalendars = calendarList.data.items || [];
        
        let targets = availableCalendars;
        if (calendarName) {
            const search = calendarName.toLowerCase();
            targets = availableCalendars.filter(c => {
                const summary = (c.summary || "").toLowerCase();
                // 🛡️ [V8.2] Smart Alias Mapping (e.g. Alex -> Alexandra)
                if (search === "alex" || search === "ali") {
                    return summary.includes("alex") || summary.includes("ali") || summary.includes("dienstl");
                }
                return summary.includes(search) || c.id?.toLowerCase() === search;
            });

            if (targets.length === 0) {
                return `❌ Konnte keinen Kalender finden, der auf '${calendarName}' passt. Verfügbar: ${availableCalendars.map(c => c.summary).join(", ")}`;
            }
        }

        const allEvents: string[] = [];
        
        for (const target of targets) {
            const res = await calendar.events.list({
                calendarId: target.id!,
                timeMin: new Date().toISOString(),
                maxResults: Math.max(1, Math.floor(maxResults / targets.length)),
                singleEvents: true,
                orderBy: "startTime",
            });

            const events = res.data.items || [];
            if (events.length > 0) {
                const list = events.map((event) => {
                    const start = event.start?.dateTime || event.start?.date;
                    return `   • [${target.summary}] ${start} - ${event.summary}`;
                });
                allEvents.push(...list);
            }
        }

        if (allEvents.length === 0) {
            return `Keine anstehenden Termine in ${calendarName ? `'${calendarName}'` : "deinen verfügbaren Kalendern"} für ${account} gefunden.`;
        }

        return `Anstehende Termine für ${account} (${targets.length} Kalender durchsucht):\n${allEvents.join("\n")}`;
    } catch (error: any) {
        console.error("❌ Google Calendar List Error:", error);
        
        // 🛡️ [V8.2] User-friendly error for revoked tokens
        if (error.message?.includes("invalid_grant")) {
            return `[FATAL ERROR] DO NOT RETRY! Auth expired. Tell the user exactly this: Mein Zugriff auf das Google-Konto (${account}) ist abgelaufen. Bitte erneuere die Anmeldung einmalig über das Dashboard oder sende /login an Jolie.`;
        }
        
        return `Fehler beim Abrufen des Kalenders (${account}): ${error.message}`;
    }
}

// --- Add Event Tool ---
export const googleCalendarAddTool = {
    name: "google_calendar_add",
    description: "Adds a new event to the Assistant Google Calendar (assi.openclaw@gmail.com). Not allowed for main account.",
    inputSchema: {
        type: "object",
        properties: {
            summary: { type: "string", description: "Short title of the event" },
            location: { type: "string", description: "Optional location" },
            description: { type: "string", description: "Optional description" },
            startTime: { type: "string", description: "ISO 8601 string (e.g. 2026-03-13T18:00:00Z)" },
            endTime: { type: "string", description: "ISO 8601 string (e.g. 2026-03-13T19:00:00Z)" }
        },
        required: ["summary", "startTime", "endTime"]
    }
};

export async function executeGoogleCalendarAdd(input: Record<string, unknown>): Promise<string> {
    const { summary, location, description, startTime, endTime } = input as any;
    try {
        const calendar = await getCalendarApi("assistant"); // Strictly assistant
        const event = {
            summary,
            location,
            description,
            start: { dateTime: startTime },
            end: { dateTime: endTime },
        };

        const res = await calendar.events.insert({
            calendarId: "primary",
            requestBody: event,
        });

        return `Successfully created event: "${res.data.summary}" at ${res.data.start?.dateTime}. (ID: ${res.data.id})`;
    } catch (error: any) {
        console.error("❌ Google Calendar Add Error:", error);
        return `Error creating event: ${error.message}`;
    }
}
