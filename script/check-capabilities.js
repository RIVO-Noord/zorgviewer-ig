// Checks that the OntsluitenBronsysteem CapabilityStatements and the view requests (view-request extensions) use the same paths.
// A path is resource type + interaction: `Type?` (search-type), `Type/{id}` (read) or `Type/$op` (operation).
// Generic CapabilityStatement vs the generic requests; each vendor CapabilityStatement vs what that vendor gets
// (its own requests, plus the generic ones for types it doesn't override). SHOULD-NOT counts as not supported.
// - ERROR: a request path the CapabilityStatement doesn't support (the Zorgviewer sends a request the system can't answer).
// - WARN: a CapabilityStatement path no view request uses (it may serve other flows, e.g. Binary for documents).
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { searchesFor, searchesForVendor, isRead } = require('./datarequirements');

const root = path.join(__dirname, '..', 'input');
const GENERIC = 'http://fhir.hl7.nl/zorgviewer/CapabilityStatement/OntsluitenBronsysteem';
const EXPECTATION = 'http://hl7.org/fhir/StructureDefinition/capabilitystatement-expectation';

const readJson = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const jsonFiles = (dir, re) => fs.readdirSync(dir).filter(f => re.test(f)).map(f => readJson(path.join(dir, f)));

function queryPath(query) {
    const [, type, op] = query.match(/^(\w+)(?:\/\$([\w-]+))?/);
    return op ? `${type}/$${op}` : isRead(query) ? `${type}/{id}` : `${type}?`;
}

const supported = x => (x.extension || []).find(e => e.url === EXPECTATION)?.valueCode !== 'SHOULD-NOT';
const INTERACTION = { 'read': '{id}', 'search-type': '?' };

function capabilityPaths(cs) {
    const paths = new Set();
    for (const rest of cs.rest || []) {
        for (const r of (rest.resource || []).filter(supported)) {
            for (const i of (r.interaction || []).filter(supported)) {
                paths.add(i.code === 'search-type' ? `${r.type}?` : i.code === 'read' ? `${r.type}/{id}` : `${r.type} ${i.code}`);
            }
            for (const o of (r.operation || []).filter(supported)) paths.add(`${r.type}/$${o.name}`);
        }
        // System-level operations name their type in the definition, e.g. OperationDefinition/Patient-match
        for (const o of (rest.operation || []).filter(supported)) {
            const type = (o.definition?.reference || '').split('/').pop().match(/^([A-Z]\w+)-/)?.[1];
            paths.add(type ? `${type}/$${o.name}` : `$${o.name}`);
        }
    }
    return paths;
}

assert.strictEqual(queryPath('Patient/{{context.patientId}}'), 'Patient/{id}');
assert.strictEqual(queryPath('Patient?identifier={{context.bsn}}'), 'Patient?');
assert.strictEqual(queryPath('Observation/$lastn?code=x'), 'Observation/$lastn');
assert.deepStrictEqual([...capabilityPaths({ rest: [{
    resource: [
        { type: 'Patient', interaction: [{ code: 'read' }, { code: 'search-type', extension: [{ url: EXPECTATION, valueCode: 'SHOULD-NOT' }] }] },
        { type: 'Flag', extension: [{ url: EXPECTATION, valueCode: 'SHOULD-NOT' }], interaction: [{ code: 'search-type' }] }],
    operation: [{ name: 'match', definition: { reference: 'http://hl7.org/fhir/OperationDefinition/Patient-match' } }] }] })],
    ['Patient/{id}', 'Patient/$match']);

// capability url -> Map(path -> Set(view id))
const libraryPaths = {};
const add = (capUrl, reqs, view) => {
    const m = libraryPaths[capUrl] ??= new Map();
    for (const r of reqs) {
        const p = queryPath(r.query);
        (m.get(p) ?? m.set(p, new Set()).get(p)).add(view);
    }
};

const capabilities = jsonFiles(path.join(root, 'capabilities'), /^CapabilityStatement-.+\.json$/)
    .filter(cs => cs.url === GENERIC || cs.url?.startsWith(`${GENERIC}-`));
const views = jsonFiles(path.join(root, 'images'), /^ViewDefinition-.+\.json$/);
let errors = 0;
const error = msg => { errors++; console.log(`[ERROR] ${msg}`); };
const warn = msg => console.log(`[WARN]  ${msg}`);

for (const view of views) {
    const s = searchesFor(view);
    add(GENERIC, s.generic, view.id);
    for (const cs of capabilities.filter(c => c.url !== GENERIC)) add(cs.url, searchesForVendor(s, cs.url), view.id);
    for (const capUrl of Object.keys(s.vendors).filter(u => !capabilities.some(c => c.url === u))) {
        error(`${view.id}: a vendor request of this view refers to unknown CapabilityStatement ${capUrl}`);
    }
}

for (const cs of capabilities) {
    const name = `CapabilityStatement-${cs.url.split('/').pop()}`;
    const capPaths = capabilityPaths(cs);
    const reqPaths = libraryPaths[cs.url] ?? new Map();
    for (const p of capPaths) if (!reqPaths.has(p)) warn(`${name}: ${p} is in the CapabilityStatement, but in no view request`);
    for (const [p, v] of reqPaths) if (!capPaths.has(p)) error(`${name}: ${p} is in the requests of ${[...v].join(', ')}, but not in the CapabilityStatement`);
}

console.log(errors ? `\n${errors} error(s)` : 'CapabilityStatements and view requests match');
process.exitCode = errors ? 1 : 0;
