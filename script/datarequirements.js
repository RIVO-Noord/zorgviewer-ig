// Search requests per view, from the view-request extensions on the ViewDefinition (input/images). Each carries the exact
// query (sub-extension `query`), with {{context.patientId}} (and {{context.bsn}}) as placeholders, and a short `label`
// for the docs. A request with a `capability` (an OntsluitenBronsysteem-<vendor> CapabilityStatement) is a deviating
// request for that vendor; for a resource type the vendor doesn't cover, the generic requests apply.
const fs = require('fs');
const path = require('path');

const REQUEST_EXT = 'http://fhir.hl7.nl/zorgviewer/StructureDefinition/view-request';

// Replace {{context.x}} placeholders, e.g. fillPlaceholders(q, n => `\${${n}}`)
const fillPlaceholders = (query, fn) => query.replace(/\{\{context\.(\w+)\}\}/g, (_, n) => fn(n));

// { generic: [{type, query, label}], vendors: {capabilityUrl: [{type, query, label}]} } for the ViewDefinition
function searchesFor(viewDef) {
    const result = { generic: [], vendors: {} };
    for (const ext of (viewDef.extension || []).filter(e => e.url === REQUEST_EXT)) {
        const sub = name => (ext.extension || []).find(e => e.url === name);
        const query = sub('query')?.valueString;
        if (!query) { throw new Error(`${viewDef.id}: view-request zonder query`); }
        const type = query.match(/^[A-Z]\w*/)?.[0];
        if (!type) { throw new Error(`${viewDef.id}: query begint niet met een resource type: ${query}`); }
        // Repeatable: one request can be the deviating request of several vendors
        const caps = (ext.extension || []).filter(e => e.url === 'capability').map(e => e.valueUri);
        for (const cap of caps.filter(c => !/\/CapabilityStatement\/OntsluitenBronsysteem-/.test(c))) { throw new Error(`${viewDef.id}: capability ${cap} is geen OntsluitenBronsysteem-<vendor>`); }
        const req = { type, query, label: sub('label')?.valueString || type };
        if (caps.length) { caps.forEach(cap => (result.vendors[cap] ??= []).push(req)); } else { result.generic.push(req); }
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
    const req = (query, cap) => ({ url: REQUEST_EXT, extension: [{ url: 'query', valueString: query }, ...(cap ? [{ url: 'capability', valueUri: cap }] : [])] });
    const parsed = searchesFor({ id: 't', extension: [req('Observation/$lastn?code=x'), req('Condition?patient=1', 'x/CapabilityStatement/OntsluitenBronsysteem-V')] });
    assert.deepStrictEqual(parsed, { generic: [{ type: 'Observation', query: 'Observation/$lastn?code=x', label: 'Observation' }],
        vendors: { 'x/CapabilityStatement/OntsluitenBronsysteem-V': [{ type: 'Condition', query: 'Condition?patient=1', label: 'Condition' }] } });
    const shared = req('Condition?patient=1', 'x/CapabilityStatement/OntsluitenBronsysteem-V');
    shared.extension.push({ url: 'capability', valueUri: 'x/CapabilityStatement/OntsluitenBronsysteem-W' });
    assert.deepStrictEqual(Object.keys(searchesFor({ id: 't', extension: [shared] }).vendors).map(vendorName), ['V', 'W'], 'repeated capability: request for each vendor');
    const viewDir = path.join(__dirname, '..', 'input', 'images');
    for (const f of fs.readdirSync(viewDir).filter(f => /^ViewDefinition-.+\.json$/.test(f))) {
        const s = searchesFor(JSON.parse(fs.readFileSync(path.join(viewDir, f), 'utf8')));
        console.log(`${f}: ${s.generic.length} generiek${Object.keys(s.vendors).map(v => `, ${vendorName(v)}: ${s.vendors[v].length}`).join('')}`);
    }
}
