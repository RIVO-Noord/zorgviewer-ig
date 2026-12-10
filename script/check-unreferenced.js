// Warns about input files nothing points to:
//  - Library, StructureDefinition, ValueSet, ConceptMap whose canonical url no other input JSON uses
//    (a profile also counts as used when a ViewDefinition is named after it; a ValueSet/ConceptMap when a view does lookup('id')/translate('id'))
//  - files in input/includes that no {% include %} uses (input md/html/xml, template/)
//  - intro notes in input/intro-notes that match no resource in the IG
//  - images in input/images that no text file mentions
//  - pages in input/pagecontent that are not in the IG page list
// All findings are warnings: an unused file is dead weight, not a broken build.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const INPUT = path.join(ROOT, 'input');
const ig = JSON.parse(fs.readFileSync(path.join(INPUT, 'zorgviewer-ig.json'), 'utf8'));
const rel = f => path.relative(ROOT, f).replace(/\\/g, '/');

function walk(dir) {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap(d => {
        if (d.name === 'input-cache' || d.name === 'node_modules' || d.name.startsWith('_')) return [];
        const p = path.join(dir, d.name);
        return d.isDirectory() ? walk(p) : [p];
    });
}

// Strings anywhere in a JSON value
function strings(v, out = []) {
    if (typeof v === 'string') out.push(v);
    else if (Array.isArray(v)) v.forEach(x => strings(x, out));
    else if (v && typeof v === 'object') Object.values(v).forEach(x => strings(x, out));
    return out;
}

// Resources defined in a file (a Bundle's entries too), with a url
function definitions(v, out = []) {
    if (v && typeof v === 'object') {
        if (v.resourceType && typeof v.url === 'string') out.push(v);
        for (const e of v.entry || []) definitions(e.resource, out);
    }
    return out;
}

// self-check
const assert = require('assert');
assert.deepStrictEqual(strings({ a: ['x', { b: 'y' }], c: 1 }), ['x', 'y']);
assert.deepStrictEqual(definitions({ resourceType: 'Bundle', entry: [{ resource: { resourceType: 'ValueSet', url: 'u' } }] }).map(r => r.url), ['u']);

const inputFiles = walk(INPUT);
const json = inputFiles.filter(f => f.endsWith('.json')).map(f => {
    try { return { file: f, data: JSON.parse(fs.readFileSync(f, 'utf8')) }; } catch { return null; }
}).filter(Boolean);
const textFiles = [...inputFiles, ...(fs.existsSync(path.join(ROOT, 'template')) ? walk(path.join(ROOT, 'template')) : [])]
    .filter(f => /\.(md|html|xml|xhtml|json|plantuml|txt|svg)$/.test(f));
const text = new Map(textFiles.map(f => [f, fs.readFileSync(f, 'utf8')]));

const warnings = [];
const warn = (subject, msg) => warnings.push(`${subject}: ${msg}`);

// --- canonical resources ---------------------------------------------------------------------------------------------
// views carry the ViewDefinition canonical as resourceType, so pick them by file name
const views = json.filter(j => /^ViewDefinition-.+.json$/.test(path.basename(j.file))).map(j => j.data);
const viewExprIds = new Set(views.flatMap(v => strings(v)).flatMap(s => [...s.matchAll(/\b(?:lookup|translate)\(\s*'([^']+)'/g)].map(m => m[1])));
const viewNames = new Set(views.flatMap(v => [v.id?.replace(/^ViewDefinition-/, ''), v.resource]).filter(Boolean));

// url -> files that use it (the defining file not counted)
const uses = new Map();
for (const { file, data } of json) {
    for (const s of strings(data)) {
        const url = s.split('|')[0];
        if (!uses.has(url)) uses.set(url, new Set());
        uses.get(url).add(file);
    }
}

const CHECKED = ['Library', 'StructureDefinition', 'ValueSet', 'ConceptMap'];
for (const { file, data } of json) {
    for (const r of definitions(data)) {
        if (!CHECKED.includes(r.resourceType)) continue;
        const id = r.id || r.url.split('/').pop();
        const used = [...(uses.get(r.url) || [])].some(f => f !== file)
            || (r.resourceType === 'StructureDefinition' && viewNames.has(id))
            || ((r.resourceType === 'ValueSet' || r.resourceType === 'ConceptMap') && viewExprIds.has(id));
        if (!used) warn(`${r.resourceType}-${id}`, `${r.url} is referenced nowhere (${rel(file)})`);
    }
}

// --- includes --------------------------------------------------------------------------------------------------------
const included = new Set([...text.values()].flatMap(t => [...t.matchAll(/\{%-?\s*include\s+([^\s%]+)/g)].map(m => m[1])));
const TEMPLATE_INCLUDES = new Set(['menu.xml']);  // read by the template/publisher itself
for (const f of fs.readdirSync(path.join(INPUT, 'includes'))) {
    if (!included.has(f) && !TEMPLATE_INCLUDES.has(f)) warn(`includes/${f}`, 'no {% include %} uses this file');
}

// --- intro notes -----------------------------------------------------------------------------------------------------
// The publisher loads whole folders; a resource without id gets one from its url or file name (spaces become '-')
const known = new Set(ig.definition.resource.map(r => r.reference?.reference?.replace('/', '-')).filter(Boolean));
for (const { file, data } of json) {
    if (!/^[A-Z][A-Za-z]+$/.test(data.resourceType || '')) continue;
    known.add(`${data.resourceType}-${data.id || data.url?.split('/').pop()}`);
    known.add(path.basename(file, '.json').replace(/ /g, '-'));
}
for (const f of fs.readdirSync(path.join(INPUT, 'intro-notes'))) {
    const m = f.match(/^(.+)-(intro|notes)\.md$/);
    if (!m) warn(`intro-notes/${f}`, 'name does not end in -intro.md or -notes.md, so the IG Publisher ignores it');
    else if (!known.has(m[1])) warn(`intro-notes/${f}`, `no resource ${m[1]} in the IG`);
}

// --- images ----------------------------------------------------------------------------------------------------------
const IMAGE_SPECIAL = new Set(['package-feed.xml']);  // read by the IG Publisher itself
const allText = [...text.entries()].filter(([f]) => !f.startsWith(path.join(INPUT, 'images') + path.sep) || !f.endsWith('.svg'));
for (const f of fs.readdirSync(path.join(INPUT, 'images'))) {
    if (f.endsWith('.json') || IMAGE_SPECIAL.has(f)) continue;
    if (!allText.some(([file, t]) => path.basename(file) !== f && t.includes(f))) warn(`images/${f}`, 'no page mentions this file');
}

// --- pages -----------------------------------------------------------------------------------------------------------
const pages = new Set();
(function collect(p) { if (!p) return; pages.add(p.nameUrl?.replace(/\.html$/, '')); (p.page || []).forEach(collect); })(ig.definition.page);
for (const f of fs.readdirSync(path.join(INPUT, 'pagecontent'))) {
    if (!pages.has(f.replace(/\.(md|xml|html)$/, ''))) warn(`pagecontent/${f}`, 'not in the IG page list');
}

for (const w of warnings) console.log(`[WARN] ${w}`);
console.log(`\n${warnings.length} warnings`);
