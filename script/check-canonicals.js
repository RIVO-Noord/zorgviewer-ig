// Checks that every canonical URL of this IG (http://fhir.hl7.nl/zorgviewer/...) used in a JSON resource under input/
// belongs to a resource in input/ with that url. Version (|x) and fragment (#x) suffixes are ignored.
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const root = path.join(__dirname, '..', 'input');
const BASE = 'http://fhir.hl7.nl/zorgviewer/';
const CANONICAL = new RegExp(`^${BASE.replace(/\./g, '\\.')}[A-Z][A-Za-z]+/`);
const SKIP_DIRS = new Set(['input-cache']);

function jsonFiles(dir) {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) return SKIP_DIRS.has(e.name) ? [] : jsonFiles(p);
        // `_` files are local, non-anonymized examples that aren't published
        return e.name.endsWith('.json') && !e.name.startsWith('_') ? [p] : [];
    });
}

// Walks a resource: urls it defines (any nested resource with a url, e.g. Bundle entries) and canonicals it uses.
function scan(node, defined, used) {
    if (Array.isArray(node)) { node.forEach(n => scan(n, defined, used)); return; }
    if (node && typeof node === 'object') {
        if (node.resourceType && typeof node.url === 'string') defined.add(node.url);
        Object.values(node).forEach(n => scan(n, defined, used));
        return;
    }
    // Only <base>/<ResourceType>/..., so identifier systems like <base>/testpatient don't count
    if (typeof node === 'string' && CANONICAL.test(node)) used.add(node.split(/[|#]/)[0]);
}

{
    const defined = new Set(), used = new Set();
    scan({ resourceType: 'Bundle', entry: [{ resource: { resourceType: 'Library', url: `${BASE}Library/a` } }],
        extension: [{ url: `${BASE}StructureDefinition/x`, valueUri: `${BASE}Library/a|1.0` }],
        identifier: [{ system: `${BASE}testpatient` }] }, defined, used);
    assert.deepStrictEqual([...defined], [`${BASE}Library/a`]);
    assert.deepStrictEqual([...used].sort(), [`${BASE}Library/a`, `${BASE}StructureDefinition/x`]);
}

const defined = new Set();
const usedBy = new Map(); // canonical -> [file]
for (const file of jsonFiles(root)) {
    let json;
    try {
        json = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (e) {
        console.log(`[WARN] ${path.relative(root, file)}: invalid JSON (${e.message})`);
        continue;
    }
    const used = new Set();
    scan(json, defined, used);
    for (const u of used) (usedBy.get(u) ?? usedBy.set(u, []).get(u)).push(path.relative(root, file));
}

let errors = 0;
for (const [url, files] of [...usedBy].sort()) {
    if (defined.has(url)) continue;
    errors++;
    console.log(`[ERROR] ${url} does not exist, used in: ${files.join(', ')}`);
}

console.log(errors ? `\n${errors} unknown canonical(s)` : `All ${usedBy.size} canonicals exist`);
process.exitCode = errors ? 1 : 0;
