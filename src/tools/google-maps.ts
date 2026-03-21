
// ─── Google Places (New) Tool ──────────────────────────────────────────────
// Provides spatial intelligence using the Google Places API (New).
// Requires GOOGLE_MAPS_API_KEY in .env.

import { config } from "../config.js";
import { incrementGoogleMapsUsage } from "../usage_tracker.js";

export const googlePlacesTool = {
    name: "google_places_search",
    description: "Searches for places (shops, restaurants, EV charging, etc.) using Google Maps. Best for location-specific queries.",
    inputSchema: {
        type: "object",
        properties: {
            textQuery: { type: "string", description: "The search term (e.g., 'Hofer nearby', 'EV charging station Wien')" },
            locationBias: { type: "string", description: "Optional: Bias results to a location (e.g., 'Wien')" },
            maxResults: { type: "integer", description: "Number of results (1-20)", default: 5 }
        },
        required: ["textQuery"]
    }
};

export async function executeGooglePlacesSearch(input: Record<string, unknown>): Promise<string> {
    const { textQuery, locationBias, maxResults = 5 } = input as any;
    const apiKey = process.env.GOOGLE_MAPS_API_KEY;

    if (!apiKey) {
        return "❌ Google Maps API Key is missing. Please add GOOGLE_MAPS_API_KEY to your .env file.";
    }

    try {
        console.log(`🌍 Searching Google Places for: "${textQuery}"...`);

        // We use the "New" Places API (Text Search)
        const response = await fetch("https://places.googleapis.com/v1/places:searchText", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-Goog-Api-Key": apiKey,
                "X-Goog-FieldMask": "places.displayName,places.formattedAddress,places.editorialSummary,places.types,places.rating,places.userRatingCount"
            },
            body: JSON.stringify({
                textQuery,
                maxResultCount: maxResults,
                // locationBias: locationBias ? ... (optional complex object, we keep it simple for now)
            })
        });

        // Increment usage counter
        incrementGoogleMapsUsage(1);

        if (!response.ok) {
            const error = await response.text();
            throw new Error(`Google Places API error: ${response.status} - ${error}`);
        }

        const data = await response.json() as any;
        const places = data.places || [];

        if (places.length === 0) {
            return `No results found on Google Maps for "${textQuery}".`;
        }

        let result = `🌍 Google Maps Results for "${textQuery}":\n\n`;
        places.forEach((p: any, idx: number) => {
            const name = p.displayName?.text || "Unknown";
            const address = p.formattedAddress || "No address available";
            const rating = p.rating ? `⭐ ${p.rating} (${p.userRatingCount})` : "No ratings";
            const summary = p.editorialSummary?.text || "";
            
            result += `${idx + 1}. **${name}**\n   📍 ${address}\n   ${rating}\n   ${summary ? `📝 ${summary}\n` : ""}\n`;
        });

        return result;
    } catch (error: any) {
        console.error("❌ Google Places Search Error:", error);
        return `Error searching Google Maps: ${error.message}`;
    }
}
