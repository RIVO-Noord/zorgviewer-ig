// Checks the ConceptMaps that views use with translate('<id>') (grouping columns) against the codes those views show.
// Codes in scope: the codes a view's forEach selects and the `code=` values of its view-request queries (generic and per
// vendor), for the systems the column passes into translate().
// - ERROR: a code in scope without a source element in the ConceptMap group for its system (the row gets no group),
//   an element without a target, or an unknown ConceptMap.
// - WARN: a ConceptMap code the forEach never selects (only for systems the forEach lists codes for).
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { searchesFor, vendorName } = require('./datarequirements');

const root = path.join(__dirname, '..', 'input');

// shortcut: regexes for the forms the views use (system='S' and (code='a' or code='b'), code!='x');
// switch to the fhirpath AST (see check-viewdefinitions.js) when a view filters differently.
// -> Map(system -> Set(code))
function forEachCodes(expr) {
    const codes = new Map();
    for (const [, system, rest] of expr.matchAll(/system\s*=\s*'([^']+)'\s+and\s+(\([^)]*\)|code\s*=\s*'[^']+')/g)) {
        for (const [, code] of rest.matchAll(/code\s*=\s*'([^']+)'/g)) (codes.get(system) ?? codes.set(system, new Set()).get(system)).add(code);
    }
    return codes;
}

// `code=` values of a query: [[system, code]]
const queryCodes = query => (new URLSearchParams(query.split('?')[1] || '').get('code') || '').split(',').filter(Boolean)
    .map(v => v.includes('|') ? v.split('|') : [null, v]);

// The systems a translate() column accepts, and the codes it excludes (code!='x')
function translateInput(columnPath) {
    const before = columnPath.slice(0, columnPath.indexOf('.translate('));
    return {
        systems: new Set([...before.matchAll(/system\s*=\s*'([^']+)'/g)].map(m => m[1])),
        excluded: new Set([...before.matchAll(/code\s*!=\s*'([^']+)'/g)].map(m => m[1]))
    };
}

{
    const c = forEachCodes("entry.resource.where(resourceType='Observation' and (code.coding.where(system='s1' and (code='a' or code='b')).exists() or code.coding.where(system='s2' and code='c').exists()))");
    assert.deepStrictEqual([...c].map(([s, v]) => `${s}:${[...v]}`), ['s1:a,b', 's2:c']);
    assert.deepStrictEqual(queryCodes('Observation?patient={{context.patientId}}&code=http://loinc.org|1,http://loinc.org|2'), [['http://loinc.org', '1'], ['http://loinc.org', '2']]);
    const t = translateInput("code.coding.where((system='l' and code!='x') or system='n').translate('g').target[0].display");
    assert.deepStrictEqual([[...t.systems], [...t.excluded]], [['l', 'n'], ['x']]);
}

const readDir = (dir, re) => fs.readdirSync(path.join(root, dir)).filter(f => re.test(f)).map(f => JSON.parse(fs.readFileSync(path.join(root, dir, f), 'utf8')));
const conceptMaps = new Map(readDir('vocabulary', /^ConceptMap-.+\.json$/).map(cm => [cm.id, cm]));

let errors = 0;
const error = msg => { errors++; console.log(`[ERROR] ${msg}`); };
const warn = msg => console.log(`[WARN]  ${msg}`);

for (const view of readDir('images', /^ViewDefinition-.+\.json$/)) {
    const searches = searchesFor(view);
    const viewRequests = [['generic', searches.generic], ...Object.entries(searches.vendors).map(([u, r]) => [vendorName(u), r])];
    for (const b of view.select.flatMap(s => [s, ...(s.unionAll || [])]).filter(b => b.forEach)) {
        for (const c of (b.column || []).filter(c => c.path.includes('.translate('))) {
            const id = c.path.match(/\.translate\('([^']+)'\)/)[1];
            const cm = conceptMaps.get(id);
            if (!cm) { error(`${view.id}: column '${c.name}' uses unknown ConceptMap '${id}'`); continue; }
            const { systems, excluded } = translateInput(c.path);
            const mapped = new Map(cm.group.map(g => [g.source, new Set(g.element.map(e => e.code))]));
            for (const g of cm.group) for (const e of g.element.filter(e => !e.target?.length)) error(`ConceptMap-${id}: ${g.source}|${e.code} has no target`);

            // code in scope -> where it comes from
            const inScope = new Map();
            const add = (system, code, source) => {
                if (!systems.has(system) || excluded.has(code)) return;
                const key = `${system}|${code}`;
                (inScope.get(key) ?? inScope.set(key, []).get(key)).push(source);
            };
            const selected = forEachCodes(b.forEach);
            for (const [system, codes] of selected) for (const code of codes) add(system, code, 'forEach');
            for (const [name, reqs] of viewRequests) {
                for (const r of reqs) for (const [system, code] of queryCodes(r.query)) add(system, code, `request ${name}`);
            }
            for (const [key, sources] of inScope) {
                const [system, code] = [key.slice(0, key.lastIndexOf('|')), key.slice(key.lastIndexOf('|') + 1)];
                if (!mapped.get(system)?.has(code)) error(`${view.id}: ${key} (${[...new Set(sources)].join(', ')}) is not in ConceptMap-${id}, so its rows get no group`);
            }
            for (const [system, codes] of mapped) {
                if (!selected.has(system)) continue; // forEach doesn't list codes for this system (e.g. filters on category)
                for (const code of [...codes].filter(code => !selected.get(system).has(code))) warn(`${view.id}: ${system}|${code} is in ConceptMap-${id}, but the forEach doesn't select it`);
            }
        }
    }
}

console.log(errors ? `\n${errors} error(s)` : 'translate() ConceptMaps cover all codes of their views');
process.exitCode = errors ? 1 : 0;
