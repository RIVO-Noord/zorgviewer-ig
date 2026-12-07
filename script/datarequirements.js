// Search requests per view, from the Library resources (input/resources/Library-*.json) the ViewDefinition points to
// with the data-requirements extension. Each dataRequirement carries the exact query in the standard cqf-fhirQueryPattern
// extension, with {{context.patientId}} (and {{context.bsn}}) as placeholders.
// A Library with a relatedArtifact `depends-on` an OntsluitenBronsysteem-<vendor> CapabilityStatement holds the deviating
// requests for that vendor; requirements for a resource type it doesn't cover fall back to the generic Libraries.
const fs = require('fs');
const path = require('path');

const libDir = path.join(__dirname, '..', 'input', 'resources');
const LIBRARY_EXT = 'http://fhir.hl7.nl/zorgviewer/StructureDefinition/data-requirements';
const QUERY_EXT = 'http://hl7.org/fhir/StructureDefinition/cqf-fhirQueryPattern';
const LABEL_EXT = 'http://fhir.hl7.nl/zorgviewer/StructureDefinition/request-label';

function toQuery(dr) {
    const q = (dr.extension || []).find(e => e.url === QUERY_EXT)?.valueString;
    if (!q) throw new Error(`dataRequirement ${dr.type} zonder ${QUERY_EXT}`);
    return q;
}

// Replace {{context.x}} placeholders, e.g. fillPlaceholders(q, n => `\${${n}}`)
const fillPlaceholders = (query, fn) => query.replace(/\{\{context\.(\w+)\}\}/g, (_, n) => fn(n));

let cache;
function libraries() {
    return cache ??= fs.readdirSync(libDir).filter(f => /^Library-.+\.json$/.test(f)).map(f => JSON.parse(fs.readFileSync(path.join(libDir, f), 'utf8')));
}

// { generic: [{type, query}], vendors: {capabilityUrl: [{type, query}]} } for the ViewDefinition
function searchesFor(viewDef) {
    const result = { generic: [], vendors: {} };
    for (const url of (viewDef.extension || []).filter(e => e.url === LIBRARY_EXT).map(e => e.valueUri)) {
        const lib = libraries().find(l => l.url === url);
        if (!lib) throw new Error(`${viewDef.id}: Library ${url} niet gevonden in ${libDir}`);
        const cap = (lib.relatedArtifact || []).find(r => r.type === 'depends-on' && /\/CapabilityStatement\/OntsluitenBronsysteem-/.test(r.resource?.reference || ''));
        const reqs = (lib.dataRequirement || []).map(dr => ({ type: dr.type, query: toQuery(dr), label: (dr.extension || []).find(e => e.url === LABEL_EXT)?.valueString || dr.type }));
        if (cap) (result.vendors[cap.resource.reference] ??= []).push(...reqs); else result.generic.push(...reqs);
    }
    return result;
}

// Effective requests for a vendor: its own, plus generic ones for resource types it doesn't override.
function searchesForVendor(s, capUrl) {
    const own = s.vendors[capUrl] || [];
    return [...s.generic.filter(g => !own.some(o => o.type === g.type)), ...own];
}

const vendorName = capUrl => capUrl.split('OntsluitenBronsysteem-').pop();

// Type/id is a read; Type?query and Type/$operation return a Bundle. Pass the query before filling the placeholders.
const isRead = query => /^\w+\/[^$?]/.test(query);

// Groups for the documentation: first the generic requests, then per vendor only its exceptions: the requests not in
// the generic list, and the generic ones it doesn't send (dropped: their index in the generic list).
// Vendors with identical exceptions share a group; vendors without exceptions get none.
// -> [{ vendors: [names], requests: [{type, query, label}], dropped: [index] }]
function requestGroups(s) {
    const groups = [{ vendors: [], requests: s.generic, dropped: [] }];
    for (const capUrl of Object.keys(s.vendors)) {
        const effective = searchesForVendor(s, capUrl);
        const requests = effective.filter(r => !s.generic.some(g => g.query === r.query));
        const dropped = s.generic.map((g, i) => effective.some(r => r.query === g.query) ? -1 : i).filter(i => i >= 0);
        if (!requests.length && !dropped.length) continue;
        const key = JSON.stringify([requests.map(r => r.query), dropped]);
        const same = groups.find(g => g.key === key);
        if (same) { same.vendors.push(vendorName(capUrl)); } else { groups.push({ key, vendors: [vendorName(capUrl)], requests, dropped }); }
    }
    return groups.map(({ key, ...g }) => g);
}

module.exports = { searchesFor, searchesForVendor, vendorName, fillPlaceholders, requestGroups, isRead };

if (require.main === module) {
    const assert = require('assert');
    assert.strictEqual(fillPlaceholders('Patient/{{context.patientId}}?x={{context.bsn}}', n => `<${n}>`), 'Patient/<patientId>?x=<bsn>');
    const s = { generic: [{ type: 'Observation', query: 'a' }, { type: 'Condition', query: 'b' }], vendors: { v: [{ type: 'Observation', query: 'c' }] } };
    assert.deepStrictEqual(searchesForVendor(s, 'v').map(r => r.query), ['b', 'c']);
    const o = { generic: [{ type: 'O', query: 'a' }, { type: 'O', query: 'b' }], vendors: {
        'OntsluitenBronsysteem-X': [{ type: 'O', query: 'a' }, { type: 'O', query: 'c' }],
        'OntsluitenBronsysteem-Y': [{ type: 'O', query: 'a' }, { type: 'O', query: 'c' }],
        'OntsluitenBronsysteem-Z': [{ type: 'O', query: 'c' }] } };
    // X and Y drop b, Z drops a and b (it overrides type O entirely)
    assert.deepStrictEqual(requestGroups(o).map(g => `${g.vendors}|${g.requests.map(r => r.query)}|${g.dropped}`), ['|a,b|', 'X,Y|c|1', 'Z|c|0,1']);
    const same = { generic: [{ type: 'O', query: 'a' }], vendors: { 'OntsluitenBronsysteem-S': [{ type: 'O', query: 'a' }] } };
    assert.strictEqual(requestGroups(same).length, 1, 'vendor without exceptions gets no group');
    assert.ok(isRead('Patient/{{context.patientId}}') && !isRead('Observation/$lastn?x=1') && !isRead('Condition?patient=1'));
    const viewDir = path.join(__dirname, '..', 'input', 'images');
    for (const f of fs.readdirSync(viewDir).filter(f => /^ViewDefinition-.+\.json$/.test(f))) {
        const s = searchesFor(JSON.parse(fs.readFileSync(path.join(viewDir, f), 'utf8')));
        console.log(`${f}: ${s.generic.length} generiek${Object.keys(s.vendors).map(v => `, ${vendorName(v)}: ${s.vendors[v].length}`).join('')}`);
    }
}
