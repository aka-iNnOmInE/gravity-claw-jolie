import * as fs from "fs";
import * as path from "path";

const modelsPath = path.join(process.cwd(), "save", "models.json");

if (fs.existsSync(modelsPath)) {
    const data = JSON.parse(fs.readFileSync(modelsPath, "utf-8"));
    data.models.forEach((m: any) => {
        if (m.droughtUntil) {
            console.log(`🧹 Removing drought for ${m.id} (was until ${m.droughtUntil})`);
            delete m.droughtUntil;
        }
    });
    fs.writeFileSync(modelsPath, JSON.stringify(data, null, 2));
    console.log("✅ All model droughts reset successfully.");
} else {
    console.log("❌ models.json not found.");
}
