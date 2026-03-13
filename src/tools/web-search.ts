import { search } from "duck-duck-scrape";
import { config } from "../config.js";
import { incrementTavilyUsage } from "../usage_tracker.js";

// --- Tool Definition ---

export const webSearchTool = {
    name: "web_search",
    description:
        "Perform a web search to find current information, news, business details, or general facts. Use this whenever the user asks about current events, specific locations (like restaurants/hours), or anything requiring up-to-date internet access.",
    inputSchema: {
        type: "object",
        properties: {
            query: {
                type: "string",
                description: "The search query (e.g., 'Second Street Burger Wien Praterstern Öffnungszeiten').",
            },
        },
        required: ["query"],
    },
};

// --- Execution Logic ---

export async function executeWebSearch(args: any): Promise<string> {
    const query = args.query;

    if (!query) {
        return "Error: No query provided.";
    }

    console.log(`\n🔍 Executing Web Search for: "${query}"`);

    // 1. Try Tavily (Premium)
    const tavilyKey = process.env.TAVILY_API_KEY;
    if (tavilyKey) {
        try {
            console.log("  [Tavily] Attempting premium search...");
            const res = await fetch("https://api.tavily.com/search", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    api_key: tavilyKey,
                    query: query,
                    search_depth: "basic",
                    include_answer: false,
                    max_results: 5,
                }),
            });

            if (res.ok) {
                const data: any = await res.json();
                
                // Track usage (Tavily basic search costs 1 credit)
                incrementTavilyUsage(1);

                if (data.results && data.results.length > 0) {
                    let output = `[Tavily Results for "${query}"]\n\n`;
                    for (const r of data.results) {
                        output += `- **${r.title}**\n  ${r.content}\n  URL: ${r.url}\n\n`;
                    }
                    console.log(`  [Tavily] Success. Found ${data.results.length} results.`);
                    return output.trim();
                } else {
                    console.log("  [Tavily] No results found, falling back to DuckDuckGo...");
                }
            } else {
                console.warn(`  [Tavily] API Error (${res.status}). Falling back to DuckDuckGo...`);
            }
        } catch (error: any) {
            console.warn("  [Tavily] Request failed. Falling back to DuckDuckGo...", error.message);
        }
    } else {
         console.log("  [Tavily] No API key found. Skipping to DuckDuckGo...");
    }

    // 2. Fallback to DuckDuckGo (Free)
    try {
        console.log("  [DuckDuckGo] Attempting fallback search...");
        const searchResults = await search(query);
        const topResults = searchResults.results.slice(0, 5);

        if (topResults.length === 0) {
            return `No results found for "${query}".`;
        }

        let output = `[DuckDuckGo Results for "${query}"]\n\n`;
        for (const item of topResults) {
            output += `- **${item.title}**\n  ${item.description}\n  URL: ${item.url}\n\n`;
        }
        
        console.log(`  [DuckDuckGo] Success. Found ${topResults.length} results.`);
        return output.trim();
    } catch (error: any) {
        console.error("  [DuckDuckGo] Search failed:", error);
        return `Failed to perform web search: ${error.message}`;
    }
}
