// Runs every check-*.js script in this folder and fails if any of them fails.
// Each check runs in its own process: they report through their exit code (check-rolcode calls process.exit).
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const checks = fs.readdirSync(__dirname).filter(f => /^check-.+\.js$/.test(f) && f !== path.basename(__filename)).sort();
const failed = [];

for (const check of checks) {
    console.log(`\n=== ${check} ===`);
    const { status, error } = spawnSync(process.execPath, [path.join(__dirname, check)], { cwd: __dirname, stdio: 'inherit' });
    if (error || status !== 0) failed.push(check);
}

console.log(`\n=== Summary ===`);
for (const check of checks) console.log(`${failed.includes(check) ? '[FAIL]' : '[OK]  '} ${check}`);
process.exitCode = failed.length ? 1 : 0;
