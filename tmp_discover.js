import fetch from 'node-fetch';

async function run() {
    const response = await fetch("https://openrouter.ai/api/v1/models");
    const data = await response.json();
    const targets = data.data.filter(m => 
        m.id.includes("lyria") || 
        m.id.includes("qwen-3.6")
    );
    console.log(JSON.stringify(targets, null, 2));
}

run();
