// Generates STU3 TestScripts from the ViewDefinitions. Do not edit the output by hand.
// Sources:
// - ViewDefinition: forEach, column paths, profile
// - input/resources/Library-*.json: search requests (dataRequirement), generic and per vendor (see datarequirements.js)
// - input/testdata/Bundle-*.json: test patient fixtures (expected values)
// - input/capabilities: vendor CapabilityStatements (OntsluitenBronsysteem-<vendor>)
// Output: TestScript-<view>.json (generic) + TestScript-<view>-<vendor>.json for vendors that deviate.
// Self-check: value asserts must pass on the fixture, column asserts are tried against input/examples.
const fs = require('fs');
const path = require('path');
const fhirpath = require('fhirpath');
const stu3 = require('fhirpath/fhir-context/stu3');
const { searchesFor, searchesForVendor, vendorName, fillPlaceholders } = require('./datarequirements');

const root = path.join(__dirname, '..', 'input');
const viewDir = path.join(root, 'images');
const outDir = path.join(root, 'testscripts');
const examplesDir = path.join(root, 'examples');
const fixturesDir = path.join(root, 'testdata');
const capabilitiesDir = path.join(root, 'capabilities');
const CANONICAL = 'http://fhir.hl7.nl/zorgviewer';
const BASE_CAPABILITY = `${CANONICAL}/CapabilityStatement/OntsluitenBronsysteem`;
const CUSTOM_FN = /\.(lookup|translate|leeftijd|resolve)\(/;

// Branches = every node with a forEach, in a top-level select or inside its unionAll.
function branches(viewDef) {
    return viewDef.select.flatMap(s => [s, ...(s.unionAll || [])]).filter(b => b.forEach);
}

// A request belongs to the branch(es) whose forEach selects its resource type.
const branchHasType = (b, type) => b.forEach.includes(`resourceType='${type}'`);

// Check the underlying element of custom functions (lookup/translate/...), which a server-side test engine doesn't know.
// Returns null when truncating breaks the expression (custom fn nested inside select()).
function testablePath(p) {
    if (p.includes('%')) return null; // ViewDefinition constants
    const m = p.match(CUSTOM_FN);
    const cut = m ? p.slice(0, m.index) : p;
    try { fhirpath.parse(cut); return cut; } catch { return null; }
}

function assert(description, fields, warningOnly = false) {
    return { assert: { description, ...fields, warningOnly } };
}

const fpString = v => `'${String(v).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
const label = r => (r.text?.div || '').replace(/<[^>]+>/g, '');

// Does the query select this row? Only the `code` param is checked; other params count as a match.
// shortcut: code-only, extend (category, _profile) when a vendor splits its queries on those.
function queryMatches(row, search) {
    const code = new URLSearchParams(search.split('?')[1] || '').get('code');
    if (!code) return true;
    const wanted = code.split(',');
    return (row.code?.coding || []).some(c => wanted.includes(`${c.system}|${c.code}`) || wanted.includes(c.code));
}

// One assert per fixture row: the response holds a row with all fixture values of the testable columns.
// startsWith: servers may return 2012-08-10T00:00:00+02:00 for 2012-08-10; and 'inactive' must not match 'active'.
function fixtureAsserts(branch, fixtures, search) {
    return fixtures.flatMap(bundle => fhirpath.evaluate(bundle, branch.forEach, null, stu3).filter(row => queryMatches(row, search)).map(row => {
        const conds = branch.column.flatMap(c => {
            const p = testablePath(c.path);
            const v = p && fhirpath.evaluate(row, p, null, stu3).find(x => ['string', 'number', 'boolean'].includes(typeof x));
            return v === undefined || v === null || v === '' ? [] : [`select(${p}).where($this.toString().startsWith(${fpString(v)})).exists()`];
        });
        const where = conds.length ? `.where(${[...new Set(conds)].join(' and ')})` : '';
        return assert(`${bundle.identifier.value}: ${label(row)}`, { expression: `${branch.forEach}${where}.exists()` });
    }));
}

// requests: [{type, query}] from datarequirements.js
function buildTestScript(viewDef, name, fixtures, requests, vendor = null, capabilityUrl = BASE_CAPABILITY) {
    for (const r of requests.filter(r => !branches(viewDef).some(b => branchHasType(b, r.type)))) console.error(`  [ERROR] ${name}: geen forEach voor ${r.query}`);
    const tests = branches(viewDef)
        .map(b => ({ b, searches: requests.filter(r => branchHasType(b, r.type)).map(r => fillPlaceholders(r.query, n => `\${${n}}`)) }))
        .flatMap(({ b, searches }) => searches.map((search, i) => {
            // Type[/sub][?qs]: sub is an id (read) or an operation like $lastn (returns a Bundle, like a search)
            const [, resource, sub = '', qs = ''] = search.match(/^(\w+)(\/[^?]*)?(?:\?(.*))?$/);
            const read = sub !== '' && !sub.startsWith('/$');
            const opName = `${viewDef.title} - ${resource}${searches.length > 1 ? ` ${i + 1}/${searches.length}` : ''}`;
            const operation = { operation: {
                type: { system: 'http://hl7.org/fhir/testscript-operation-codes', code: read ? 'read' : 'search' },
                resource, accept: 'json', encodeRequestUrl: true, params: read ? sub : `${sub}?${qs}`
            } };
            if (read) {
                return { name: opName, description: `GET [base]/${search}`, action: [operation, assert('HTTP 200', { response: 'okay' }), assert(`Response is een ${resource}`, { resource })] };
            }
            const columnAsserts = b.column.flatMap(c => {
                const p = testablePath(c.path);
                return p ? [assert(`Kolom '${c.name}' gevuld`, { expression: `${b.forEach}.select(${p}).exists()` }, true)] : [];
            });
            const split = searches.length > 1; // one of several partial queries: may legitimately return nothing
            return {
                name: opName,
                description: `GET [base]/${search}`,
                action: [
                    operation,
                    assert('HTTP 200', { response: 'okay' }),
                    assert('Response is een Bundle', { resource: 'Bundle' }),
                    assert('Bundle bevat rijen voor deze view', { expression: `${b.forEach}.exists()` }, split),
                    ...fixtureAsserts(b, fixtures, search),
                    ...columnAsserts
                ]
            };
        }));
    const id = vendor ? `${name}-${vendor}` : name;
    const ts = {
        resourceType: 'TestScript',
        id,
        url: `${CANONICAL}/TestScript/${id}`,
        name: id,
        title: `Test ${viewDef.title}${vendor ? ` (${vendor})` : ''}`,
        status: 'draft',
        description: `Gegenereerd uit ViewDefinition-${name} door script/viewdef-to-testscript.js. Niet handmatig wijzigen.`,
        metadata: { capability: [{ required: true, validated: false, capabilities: { reference: capabilityUrl } }] },
        fixture: fixtures.map(f => ({ id: f.id, autocreate: false, autodelete: false, resource: { reference: `Bundle/${f.id}` } })),
        variable: [
            { name: 'patientId', hint: `FHIR Patient.id van ${fixtures.map(f => f.identifier.value).join(' / ')} in het bronsysteem` },
            ...(requests.some(r => r.query.includes('{{context.bsn}}')) ? [{ name: 'bsn', hint: `BSN van ${fixtures.map(f => f.identifier.value).join(' / ')}` }] : [])
        ],
        test: tests
    };
    if (viewDef.profile) ts.profile = [{ id: 'profile', reference: viewDef.profile }];
    return ts;
}

// vendor -> CapabilityStatement url, from CapabilityStatement-OntsluitenBronsysteem-<vendor>.json
function loadVendors() {
    const vendors = {};
    for (const f of fs.readdirSync(capabilitiesDir).filter(f => f.startsWith('CapabilityStatement-OntsluitenBronsysteem'))) {
        const url = JSON.parse(fs.readFileSync(path.join(capabilitiesDir, f), 'utf8')).url;
        const m = url && url.match(/OntsluitenBronsysteem-(.+)$/);
        if (m) vendors[m[1]] = url;
    }
    return vendors;
}

const readJson = (dir, filter) => fs.readdirSync(dir).filter(filter).map(f => ({ file: f, json: JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) }));

function loadExampleBundles() {
    return readJson(examplesDir, f => f.endsWith('.json') && !f.startsWith('_'))
        .map(({ file, json }) => ({ file, bundle: json.resourceType === 'Bundle' ? json : { resourceType: 'Bundle', entry: [{ resource: json }] } }));
}

function selfCheck(ts, examples, fixtures) {
    const ok = (bundle, expr) => fhirpath.evaluate(bundle, expr, null, stu3)[0] === true;
    for (const test of ts.test) {
        const exprAsserts = test.action.map(a => a.assert).filter(a => a && a.expression);
        const [rowFilter, ...rest] = exprAsserts;
        if (!rowFilter) { console.log(`  ${test.name}: read, alleen status- en type-asserts`); continue; }
        const fixtureChecks = rest.filter(a => !a.warningOnly);
        for (const a of fixtureChecks) {
            if (!fixtures.some(f => ok(f, a.expression))) console.error(`  [ERROR] ${test.name}: '${a.description}' faalt op de eigen fixture`);
        }
        const matching = examples.filter(e => ok(e.bundle, rowFilter.expression));
        for (const a of rest.filter(a => a.warningOnly)) {
            if (matching.length && !matching.some(e => ok(e.bundle, a.expression))) console.warn(`  [WARN] ${test.name}: ${a.description} - in geen example`);
        }
        console.log(`  ${test.name}: ${fixtureChecks.length} fixture-asserts, ${rest.length - fixtureChecks.length} kolom-asserts, ${matching.length} example(s)`);
    }
}

if (require.main === module) {
    const bp = { code: { coding: [{ system: 'http://loinc.org', code: '85354-9' }] } };
    console.assert(queryMatches(bp, 'Observation?patient=1&code=http://loinc.org|85354-9'), 'queryMatches: system|code');
    console.assert(!queryMatches(bp, 'Observation?patient=1&code=http://loinc.org|29463-7,http://loinc.org|8302-2'), 'queryMatches: other code');
    console.assert(queryMatches(bp, 'Observation?patient=1&category=vital-signs'), 'queryMatches: no code param');
    fs.mkdirSync(outDir, { recursive: true });
    const examples = loadExampleBundles();
    const fixtures = readJson(fixturesDir, f => /^Bundle-.+\.json$/.test(f)).map(x => x.json);
    const vendors = loadVendors();
    const write = ts => fs.writeFileSync(path.join(outDir, `TestScript-${ts.id}.json`), JSON.stringify(ts, null, 2) + '\n');
    for (const file of fs.readdirSync(viewDir).filter(f => /^ViewDefinition-.+\.json$/.test(f))) {
        const viewDef = JSON.parse(fs.readFileSync(path.join(viewDir, file), 'utf8'));
        const name = file.replace(/^ViewDefinition-|\.json$/g, '');
        const searches = searchesFor(viewDef);
        if (!searches.generic.length) continue;
        const ts = buildTestScript(viewDef, name, fixtures, searches.generic);
        write(ts);
        console.log(`[INFO] ${file} -> TestScript-${name}.json`);
        selfCheck(ts, examples, fixtures);
        for (const capUrl of Object.keys(searches.vendors)) {
            const vendor = vendorName(capUrl);
            if (vendors[vendor] !== capUrl) { console.error(`  [ERROR] ${file}: onbekend bronsysteem '${capUrl}' (bekend: ${Object.keys(vendors).join(', ')})`); continue; }
            write(buildTestScript(viewDef, name, fixtures, searchesForVendor(searches, capUrl), vendor, capUrl));
            console.log(`  + TestScript-${name}-${vendor}.json`);
        }
    }
}

module.exports = { testablePath, buildTestScript };
