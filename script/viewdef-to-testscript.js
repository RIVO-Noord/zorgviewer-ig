// Generates STU3 TestScripts from the ViewDefinitions. Do not edit the output by hand.
// Sources:
// - ViewDefinition: forEach, column paths, profile
// - view-request extensions on the ViewDefinition: search requests, generic and per vendor (see datarequirements.js)
// - input/testdata/Bundle-*.json: test patient fixtures (expected values)
// - input/capabilities: vendor CapabilityStatements (OntsluitenBronsysteem-<vendor>)
// Output: TestScript-<view>.json (generic) + TestScript-<view>-<vendor>.json for vendors that deviate.
// Self-check: value asserts must pass on the fixture, column asserts are tried against input/examples.
const fs = require('fs');
const path = require('path');
const fhirpath = require('fhirpath');
const stu3 = require('fhirpath/fhir-context/stu3');
const { searchesFor, searchesForVendor, vendorName, fillPlaceholders, isRead } = require('./datarequirements');

const root = path.join(__dirname, '..', 'input');
const viewDir = path.join(root, 'images');
const outDir = path.join(root, 'testscripts');
const examplesDir = path.join(root, 'examples');
const fixturesDir = path.join(root, 'testdata');
const capabilitiesDir = path.join(root, 'capabilities');
const CANONICAL = 'http://fhir.hl7.nl/zorgviewer';
const BASE_CAPABILITY = `${CANONICAL}/CapabilityStatement/OntsluitenBronsysteem`;
const CUSTOM_FN = /\.?\b(lookup|translate|leeftijd|resolve)\(/;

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

// Logs an error and makes the run fail
function error(msg) {
    console.error(`  [ERROR] ${msg}`);
    process.exitCode = 1;
}

function assert(description, fields, warningOnly = false) {
    return { assert: { description, ...fields, warningOnly } };
}

const fpString = v => `'${String(v).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
const label = r => (r.text?.div || '').replace(/<[^>]+>/g, '');

// The `code` param of a query as a list of 'system|code' or 'code', or null when it has none
function queryCodes(search) {
    const code = new URLSearchParams(search.split('?')[1] || '').get('code');
    return code ? code.split(',') : null;
}

const codingWanted = (c, wanted) => wanted.includes(`${c.system}|${c.code}`) || wanted.includes(c.code);

// Does the query select this row? Only the `code` param is checked; other params count as a match.
// shortcut: code-only, extend (category, _profile) when a vendor splits its queries on those.
function queryMatches(row, search) {
    const wanted = queryCodes(search);
    return !wanted || (row.code?.coding || []).some(c => codingWanted(c, wanted));
}

const HARD_TYPES = ['code', 'date', 'dateTime', 'Period', 'Period:date'];

// Date-only: startsWith, servers may return 2012-08-10T00:00:00+02:00 for 2012-08-10.
// With a time: FHIRPath equality, which compares across time zones. Anything else: exact, so 1 doesn't match 10.
function valueMatches(v) {
    if (/^\d{4}-\d{2}-\d{2}T/.test(v)) return `$this = @${v}`;
    if (/^\d{4}(-\d{2}(-\d{2})?)?$/.test(v)) return `$this.toString().startsWith(${fpString(v)})`;
    return `$this.toString() = ${fpString(v)}`;
}

// Per fixture row: a hard assert that the response holds a row with the row's codes and the fixture values of the
// code and date columns, and a warning-only assert that adds the text columns, since EHRs return their own display
// terms. Without a `code` param in the query a server may return its own code system, so the codes are soft then.
function fixtureAsserts(branch, fixtures, search) {
    const where = conds => conds.length ? `.where(${[...new Set(conds)].join(' and ')})` : '';
    const wanted = queryCodes(search);
    return fixtures.flatMap(bundle => fhirpath.evaluate(bundle, branch.forEach, null, stu3).filter(row => queryMatches(row, search)).flatMap(row => {
        // shortcut: only the row's `code` element, extend when a view's rows are identified by another CodeableConcept
        const codings = (row.code?.coding || []).filter(c => c.system && c.code && (!wanted || codingWanted(c, wanted)))
            .map(c => `code.coding.where(system=${fpString(c.system)} and code=${fpString(c.code)}).exists()`);
        const coding = codings.length ? [`(${codings.join(' or ')})`] : [];
        const hard = wanted ? coding : [];
        const soft = wanted ? [] : coding;
        for (const c of branch.column) {
            const p = testablePath(c.path);
            const v = p && fhirpath.evaluate(row, p, null, stu3).find(x => ['string', 'number', 'boolean'].includes(typeof x));
            if (v === undefined || v === null || v === '') continue;
            (HARD_TYPES.includes(c.type) ? hard : soft).push(`select(${p}).where(${valueMatches(v)}).exists()`);
        }
        const description = `${bundle.identifier.value}: ${label(row)}`;
        // Without hard conditions the hard assert would only repeat 'Bundle bevat rijen', which may be warning-only
        return [
            ...(hard.length ? [assert(description, { expression: `${branch.forEach}${where(hard)}.exists()` })] : []),
            ...(soft.length ? [assert(`${description} (teksten)`, { expression: `${branch.forEach}${where([...hard, ...soft])}.exists()` }, true)] : [])
        ];
    }));
}

// requests: [{type, query}] from datarequirements.js
function buildTestScript(viewDef, name, fixtures, requests, vendor = null, capabilityUrl = BASE_CAPABILITY) {
    for (const r of requests.filter(r => !branches(viewDef).some(b => branchHasType(b, r.type)))) error(`${name}: geen forEach voor ${r.query}`);
    const tests = branches(viewDef)
        .map(b => ({ b, searches: requests.filter(r => branchHasType(b, r.type)) }))
        .flatMap(({ b, searches }) => searches.map((r, i) => {
            const search = fillPlaceholders(r.query, n => `\${${n}}`);
            // Type[/sub][?qs]: sub is an id (read) or an operation like $lastn (returns a Bundle, like a search)
            const [, resource, sub = '', qs = ''] = search.match(/^(\w+)(\/[^?]*)?(?:\?(.*))?$/);
            const read = isRead(r.query);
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
                return p && p.trim() !== "''" ? [assert(`Kolom '${c.name}' gevuld`, { expression: `${b.forEach}.select(${p}).where(iif($this is System.String, $this != '', true)).exists()` }, true)] : [];
            });
            // Rows are required only when the fixture expects them for this query and it's the branch's only search
            // (one of several partial searches may legitimately return nothing)
            const split = searches.filter(s => !isRead(s.query)).length > 1;
            const expected = fixtures.some(f => fhirpath.evaluate(f, b.forEach, null, stu3).some(row => queryMatches(row, search)));
            return {
                name: opName,
                description: `GET [base]/${search}`,
                action: [
                    operation,
                    assert('HTTP 200', { response: 'okay' }),
                    assert('Response is een Bundle', { resource: 'Bundle' }),
                    assert('Bundle bevat rijen voor deze view', { expression: `${b.forEach}.exists()` }, split || !expected),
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
    if (viewDef.profile) {
        ts.profile = [viewDef.profile].flat().map((reference, i) => ({
            id: i === 0 ? 'profile' : `profile-${i + 1}`, reference
        }));
    }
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
        const isColumnAssert = a => a.description.startsWith("Kolom '");
        const fixtureChecks = [...(rowFilter.warningOnly ? [] : [rowFilter]), ...rest.filter(a => !isColumnAssert(a))];
        for (const a of fixtureChecks) {
            if (!fixtures.some(f => ok(f, a.expression))) error(`${test.name}: '${a.description}' faalt op de eigen fixture`);
        }
        const matching = examples.filter(e => ok(e.bundle, rowFilter.expression));
        for (const a of rest.filter(isColumnAssert)) {
            if (matching.length && !matching.some(e => ok(e.bundle, a.expression))) console.warn(`  [WARN] ${test.name}: ${a.description} - in geen example`);
        }
        console.log(`  ${test.name}: ${fixtureChecks.length} fixture-asserts, ${rest.length - fixtureChecks.length} kolom-asserts, ${matching.length} example(s)`);
    }
}

if (require.main === module) {
    const check = require('assert');
    const bp = { code: { coding: [{ system: 'http://loinc.org', code: '85354-9' }, { system: 'http://snomed.info/sct', code: '75367002' }] }, effectiveDateTime: '2023-01-05T10:00:00+01:00' };
    check.ok(queryMatches(bp, 'Observation?patient=1&code=http://loinc.org|85354-9'), 'queryMatches: system|code');
    check.ok(!queryMatches(bp, 'Observation?patient=1&code=http://loinc.org|29463-7,http://loinc.org|8302-2'), 'queryMatches: other code');
    check.ok(queryMatches(bp, 'Observation?patient=1&category=vital-signs'), 'queryMatches: no code param');
    const bpBranch = { forEach: "entry.resource.where(resourceType='Observation')", column: [{ name: 'Datum', path: 'effective', type: 'dateTime' }] };
    const bpBundle = { resourceType: 'Bundle', identifier: { value: 'tp' }, entry: [{ resource: { resourceType: 'Observation', ...bp } }] };
    const [byCode] = fixtureAsserts(bpBranch, [bpBundle], 'Observation?code=http://loinc.org|85354-9');
    check.ok(!byCode.assert.warningOnly && byCode.assert.expression.includes("'85354-9'") && !byCode.assert.expression.includes("'75367002'"), 'code param: hard, only the queried coding');
    const [byCategory, codesSoft] = fixtureAsserts(bpBranch, [bpBundle], 'Observation?category=vital-signs');
    check.ok(!byCategory.assert.expression.includes('code.coding') && codesSoft.assert.warningOnly, 'no code param: codings warning-only');
    const utc = { resourceType: 'Bundle', entry: [{ resource: { resourceType: 'Observation', ...bp, effectiveDateTime: '2023-01-05T09:00:00Z' } }] };
    check.deepStrictEqual(fhirpath.evaluate(utc, byCode.assert.expression, null, stu3), [true], 'dateTime matches across time zones');
    check.strictEqual(valueMatches(1), "$this.toString() = '1'", 'numbers match exactly');
    check.strictEqual(fixtureAsserts({ ...bpBranch, column: [] }, [bpBundle], 'Observation?category=x').length, 1, 'no hard conditions: no hard assert');
    check.strictEqual(testablePath('code.translate(x)'), 'code', 'custom function after a dot is cut off');
    check.strictEqual(testablePath("'a' + resolve().id"), null, 'custom function without a dot is not testable');
    // Generated output only: clear it, so a dropped view or vendor request doesn't leave a stale TestScript
    fs.rmSync(outDir, { recursive: true, force: true });
    fs.mkdirSync(outDir, { recursive: true });
    const examples = loadExampleBundles();
    const fixtures = readJson(fixturesDir, f => /^Bundle-.+\.json$/.test(f)).map(x => x.json);
    const vendors = loadVendors();
    const write = ts => fs.writeFileSync(path.join(outDir, `TestScript-${ts.id}.json`), JSON.stringify(ts, null, 2) + '\n');
    for (const file of fs.readdirSync(viewDir).filter(f => /^ViewDefinition-.+\.json$/.test(f))) {
        const viewDef = JSON.parse(fs.readFileSync(path.join(viewDir, file), 'utf8'));
        const name = file.replace(/^ViewDefinition-|\.json$/g, '');
        const searches = searchesFor(viewDef);
        if (searches.generic.length) {
            const ts = buildTestScript(viewDef, name, fixtures, searches.generic);
            write(ts);
            console.log(`[INFO] ${file} -> TestScript-${name}.json`);
            selfCheck(ts, examples, fixtures);
        }
        for (const capUrl of Object.keys(searches.vendors)) {
            const vendor = vendorName(capUrl);
            if (vendors[vendor] !== capUrl) { error(`${file}: onbekend bronsysteem '${capUrl}' (bekend: ${Object.keys(vendors).join(', ')})`); continue; }
            const vts = buildTestScript(viewDef, name, fixtures, searchesForVendor(searches, capUrl), vendor, capUrl);
            write(vts);
            console.log(`  + TestScript-${name}-${vendor}.json`);
            selfCheck(vts, examples, fixtures);
        }
    }
}

module.exports = { testablePath, buildTestScript };
