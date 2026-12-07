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

// Groups for the documentation: first the generic requests, then per vendor only its exceptions (requests not in the
// generic list). Vendors with identical exceptions share a group.
// -> [{ vendors: [names], requests: [{type, query, label}] }]
function requestGroups(s) {
    const groups = [{ vendors: [], requests: s.generic }];
    for (const capUrl of Object.keys(s.vendors)) {
        const requests = searchesForVendor(s, capUrl).filter(r => !s.generic.some(g => g.query === r.query));
        const key = JSON.stringify(requests.map(r => r.query));
        const same = groups.find(g => g.key === key);
        if (same) { same.vendors.push(vendorName(capUrl)); } else { groups.push({ key, vendors: [vendorName(capUrl)], requests }); }
    }
    return groups.map(({ key, ...g }) => g);
}

module.exports = { searchesFor, searchesForVendor, vendorName, fillPlaceholders, requestGroups };

if (require.main === module) {
    const assert = require('assert');
    assert.strictEqual(fillPlaceholders('Patient/{{context.patientId}}?x={{context.bsn}}', n => `<${n}>`), 'Patient/<patientId>?x=<bsn>');
    const s = { generic: [{ type: 'Observation', query: 'a' }, { type: 'Condition', query: 'b' }], vendors: { v: [{ type: 'Observation', query: 'c' }] } };
    assert.deepStrictEqual(searchesForVendor(s, 'v').map(r => r.query), ['b', 'c']);
    const o = { generic: [{ type: 'O', query: 'a' }, { type: 'O', query: 'b' }], vendors: {
        'OntsluitenBronsysteem-X': [{ type: 'O', query: 'a' }, { type: 'O', query: 'c' }],
        'OntsluitenBronsysteem-Y': [{ type: 'O', query: 'a' }, { type: 'O', query: 'c' }],
        'OntsluitenBronsysteem-Z': [{ type: 'O', query: 'c' }] } };
    assert.deepStrictEqual(requestGroups(o).map(g => `${g.vendors}|${g.requests.map(r => r.query)}`), ['|a,b', 'X,Y,Z|c']);
    const viewDir = path.join(__dirname, '..', 'input', 'images');
    for (const f of fs.readdirSync(viewDir).filter(f => /^ViewDefinition-.+\.json$/.test(f))) {
        const s = searchesFor(JSON.parse(fs.readFileSync(path.join(viewDir, f), 'utf8')));
        console.log(`${f}: ${s.generic.length} generiek${Object.keys(s.vendors).map(v => `, ${vendorName(v)}: ${s.vendors[v].length}`).join('')}`);
    }
}
