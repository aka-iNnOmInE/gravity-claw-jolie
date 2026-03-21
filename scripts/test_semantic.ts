
import { searchMemories } from './src/vector_store.js';
import { config } from './src/config.js';

async function testSemanticSearch() {
    console.log("🔍 Testing Semantic Search Utility...");
    try {
        const results = await searchMemories("Roger EUC Talk Talk", 3);
        console.log(`✅ Search successful. Found ${results.length} relevant memories.`);
        results.forEach((r, i) => {
            console.log(`  [${i+1}] (Score: ${r.score.toFixed(2)}) "${r.text.substring(0, 100)}..."`);
        });
    } catch (err: any) {
        console.error("❌ Semantic Search failed:", err.message);
    }
}

testSemanticSearch();
