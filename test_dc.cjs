const net = require('net');

const dcs = [
    { id: 1, ip: '149.154.175.53', port: 443 },
    { id: 2, ip: '149.154.167.51', port: 443 },
    { id: 3, ip: '149.154.175.100', port: 443 },
    { id: 4, ip: '149.154.167.91', port: 443 },
    { id: 5, ip: '91.108.56.130', port: 443 }
];

async function testDC(dc) {
    return new Promise((resolve) => {
        console.log(`Testing DC ${dc.id} (${dc.ip}:${dc.port})...`);
        const socket = new net.Socket();
        const start = Date.now();
        
        socket.setTimeout(5000);
        
        socket.connect(dc.port, dc.ip, () => {
            const end = Date.now();
            console.log(`  ✅ Connected to DC ${dc.id} in ${end - start}ms`);
            socket.destroy();
            resolve(true);
        });
        
        socket.on('error', (err) => {
            console.log(`  ❌ Failed to connect to DC ${dc.id}: ${err.message}`);
            socket.destroy();
            resolve(false);
        });
        
        socket.on('timeout', () => {
            console.log(`  ❌ Timeout connecting to DC ${dc.id}`);
            socket.destroy();
            resolve(false);
        });
    });
}

async function runTests() {
    console.log('--- Telegram DC Connectivity Test ---\n');
    for (const dc of dcs) {
        await testDC(dc);
    }
    console.log('\n--- Test Complete ---');
}

runTests();
