// Checks ViewDefinitions (input/images) against the StructureDefinitions (input/profiles) they display.
// - A view uses its `profile`, else StructureDefinition/<view name>. A Bundle profile maps each resource type in a
//   forEach to the profile of its entry slice.
// - ERROR: a view column or forEach filter reads an element that doesn't exist in FHIR STU3.
// - ERROR: a view column reads an element the profile removes (max 0), or an extension slice the profile doesn't define.
//   Other elements are fine: unconstrained base elements are part of the profile too (they exist in STU3, checked above).
// - WARN: a mustSupport element of a profile that no view column shows (a profile may require more than views show).
// Column paths are parsed with fhirpath; choice types (onset[x] ~ onsetPeriod, medication ~ medicationReference) and
// extension slices (by url) are matched by name.
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const fhirpath = require('fhirpath');
const stu3 = require('fhirpath/fhir-context/stu3');
const r4 = require('fhirpath/fhir-context/r4');

const root = path.join(__dirname, '..', 'input');
const SD_BASE = 'http://fhir.hl7.nl/zorgviewer/StructureDefinition/';
const EXT = new Set(['extension', 'modifierExtension']);
// Functions whose result isn't an element of this resource: keep their input as used, stop the path.
// Functions whose argument fhirpath evaluates against the enclosing context, not their input (AnyAtRoot in fhirpath.js)
const AT_ROOT = new Set(['combine', 'union', 'intersect', 'exclude', 'subsetOf', 'supersetOf']);
const TERMINAL = new Set(['lookup', 'translate', 'leeftijd', 'resolve', 'exists', 'empty', 'count', 'hasValue', 'not', 'toString', 'join', 'matches', 'contains', 'startsWith', 'endsWith', 'replace', 'substring', 'lower', 'upper', 'length', 'is']);

// Element paths (arrays of segments, relative to the resource) an expression reads. Extension slices become
// `extension:<url>`; ofType(X)/as(X) on `value` becomes `valueX`.
function elementPaths(expr) {
    const used = [];
    const name = n => n.children[0].text.replace(/^`|`$/g, ''); // `div` is a delimited identifier
    const params = fn => fn.children[1]?.children || [];
    const record = paths => { used.push(...paths.filter(p => p.length)); return paths; };

    // ctx: the enclosing context ($this), which fhirpath uses for the argument of combine(), union(), ...
    function applyFn(fn, focus, ctx) {
        const f = name(fn);
        const ps = params(fn);
        if (AT_ROOT.has(f)) {
            const other = ps.flatMap(p => walk(p, ctx));
            return f === 'combine' || f === 'union' ? [...focus, ...other] : focus;
        }
        if ((f === 'extension') && ps.length) return record(focus.map(p => [...p, `extension:${literal(ps[0])}`]));
        if (f === 'where' && ps.length === 1 && /^url\s*=\s*'/.test(ps[0].text) && EXT.has(focus[0]?.at(-1))) {
            return record(focus.map(p => [...p.slice(0, -1), `${p.at(-1)}:${literal(ps[0].children[1])}`]));
        }
        if (f === 'ofType' || f === 'as') return record(focus.map(p => [...p.slice(0, -1), p.at(-1) + ps[0].text]));
        // focus is the context for a stand-alone iif(...) too, and the input for x.iif(...)
        if (f === 'iif') { walk(ps[0], focus); return [...walk(ps[1], focus), ...(ps[2] ? walk(ps[2], focus) : [])]; }
        if (f === 'select' || f === 'repeat') return ps.flatMap(p => walk(p, focus));
        ps.forEach(p => walk(p, focus)); // where(), exists(cond), all(), ...
        if (TERMINAL.has(f)) { record(focus); return []; }
        return focus; // first(), last(), distinct(), ...
    }

    // Returns the element paths the node evaluates to, recording every path it reads.
    function walk(node, ctx) {
        switch (node.type) {
            case 'MemberInvocation': return record(ctx.map(p => [...p, name(node)]));
            case 'FunctionInvocation': return applyFn(node.children[0], ctx, ctx);
            case 'ThisInvocation': return ctx;
            case 'ExternalConstantTerm': case 'LiteralTerm': return [];
            case 'InvocationExpression': {
                const [left, right] = node.children;
                const focus = walk(left, ctx);
                return right.type === 'FunctionInvocation' ? applyFn(right.children[0], focus, ctx) : walk(right, focus);
            }
            case 'IndexerExpression': return walk(node.children[0], ctx);
            case 'UnionExpression': return node.children.flatMap(c => walk(c, ctx));
            default: {
                const results = (node.children || []).map(c => walk(c, ctx));
                // Pass-through nodes (TermExpression, InvocationTerm, ...) keep their single child's paths
                return results.length === 1 ? results[0] : [];
            }
        }
    }
    const literal = n => n.text.replace(/^'|'$/g, '');

    walk(fhirpath.parse(expr), [[]]);
    return [...new Set(used.map(p => JSON.stringify(p)))].map(k => JSON.parse(k)); // not join('.'): urls contain dots
}

// Choice element name -> its STU3 type suffixes, over all types (Condition.abatement, Extension.value, ...).
// shortcut: by element name, not by full path; key on the path if two choice elements with one name differ in a way that matters.
const CHOICES = new Map();
for (const [p, types] of Object.entries(stu3.choiceTypePaths)) {
    const n = p.split('.').pop();
    types.forEach(t => (CHOICES.get(n) ?? CHOICES.set(n, new Set()).get(n)).add(t));
}
// Is `name` the choice element `base` with a type suffix (abatementDateTime ~ abatement)?
const typed = (name, base) => name.startsWith(base) && !!CHOICES.get(base)?.has(name.slice(base.length));

// Does a profile segment (onset[x], extension:stopType, code) match a view segment (onsetPeriod, extension:<url>, code)?
function segMatch(sdSeg, viewSeg) {
    const [sb, slice] = splitOnce(sdSeg);
    const [vb, url] = splitOnce(viewSeg);
    // Choice types: profile `onset[x]` vs view `onset`/`onsetPeriod`, view `medication` vs profile `medicationReference`,
    // view `valueQuantity` vs profile `value`. The suffix must be one of the element's STU3 types, so `statusReason`
    // doesn't match `status`.
    const choice = sb.endsWith('[x]') && (vb === sb.slice(0, -3) || typed(vb, sb.slice(0, -3)));
    if (!(sb === vb || choice || typed(sb, vb) || typed(vb, sb))) return false;
    // shortcut: slice name in url's last segment (zib-Medication-StopType ~ stopType, practitionerrole-reference ~
    // practitionerRole); read the slice's url from the base (nictiz) profiles if this misfires
    const norm = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (EXT.has(sb) && slice && url) return norm(url.split('/').pop()).includes(norm(slice));
    return true;
}
const splitOnce = s => { const i = s.indexOf(':'); return i < 0 ? [s, null] : [s.slice(0, i), s.slice(i + 1)]; };
// Is `prefix` (segments) a prefix of `full`?
const covers = (prefix, full, match) => prefix.length <= full.length && prefix.every((s, i) => match(s, full[i]));

// Index of the first segment of `segments` (relative to resource `type`) that doesn't exist in `model` (the fhirpath
// stu3 or r4 model), or -1. The model lists elements by path (Condition.onsetDateTime, Condition.stage.summary,
// Timing.repeat.boundsPeriod); elements inherited from a type's parents (Period -> Element.extension) are looked up
// through type2Parent.
function invalidSegment(model, type, segments) {
    let ctx = { path: type, type };
    for (let i = 0; i < segments.length; i++) {
        const name = splitOnce(segments[i])[0];
        if (i === 0 && name === 'resourceType') return -1;
        ctx = modelChild(model, ctx, name);
        if (!ctx) return i;
        if (ctx.any) return -1; // bare choice element (value, onset): its type is open, so anything below may exist
    }
    return -1;
}
function modelChild(model, ctx, name) {
    const bases = [ctx.path];
    for (let t = ctx.type; t; t = model.type2Parent[t]) bases.push(t);
    for (const base of bases) {
        const p = model.pathsDefinedElsewhere[`${base}.${name}`] ?? `${base}.${name}`;
        const t = model.path2Type[p];
        if (t === 'BackboneElement' || t === 'Element') return { path: p, type: t }; // children are listed under the path
        if (t) return { path: t, type: t };
        if (model.choiceTypePaths[p]) return { any: true };
    }
    return null;
}

assert.strictEqual(invalidSegment(stu3, 'Condition', ['onsetPeriod', 'start']), -1);
assert.strictEqual(invalidSegment(stu3, 'Condition', ['abatementDateTime', 'extension:http://x/y', 'valueString']), -1);
assert.strictEqual(invalidSegment(stu3, 'Patient', ['contact', 'name', 'given']), -1);
assert.strictEqual(invalidSegment(stu3, 'Observation', ['value', 'coding', 'display']), -1);
assert.strictEqual(invalidSegment(stu3, 'Composition', ['section', 'text', 'div']), -1);
assert.strictEqual(invalidSegment(stu3, 'ProcedureRequest', ['occurrenceTiming', 'repeat', 'boundsPeriod', 'scheduledPeriod', 'start']), 3);
assert.strictEqual(invalidSegment(stu3, 'Condition', ['foo']), 0);
assert.ok(invalidSegment(stu3, 'Observation', ['note', 'text']) === 0 && invalidSegment(r4, 'Observation', ['note', 'text']) === -1);
assert.deepStrictEqual(elementPaths("a.b.combine(c.d)").map(p => p.join('.')), ['a', 'a.b', 'c', 'c.d']);
assert.deepStrictEqual(elementPaths("section.text.`div`").map(p => p.join('.')), ['section', 'section.text', 'section.text.div']);

assert.deepStrictEqual(elementPaths("onsetPeriod.start | onsetDateTime").map(p => p.join('.')), ['onsetPeriod', 'onsetPeriod.start', 'onsetDateTime']);
assert.deepStrictEqual(elementPaths("code.coding[0].select(system.lookup('X')[0].display + code)").map(p => p.join('.')),
    ['code', 'code.coding', 'code.coding.system', 'code.coding.code']);
assert.deepStrictEqual(elementPaths("modifierExtension.where(url='http://x/zib-Medication-StopType').valueCodeableConcept.text").map(p => p.join('.')),
    ['modifierExtension', 'modifierExtension:http://x/zib-Medication-StopType', 'modifierExtension:http://x/zib-Medication-StopType.valueCodeableConcept', 'modifierExtension:http://x/zib-Medication-StopType.valueCodeableConcept.text']);
assert.deepStrictEqual(elementPaths("iif(exists(route.text), route.text, value.ofType(Quantity))").map(p => p.join('.')), ['route', 'route.text', 'value', 'valueQuantity']);
assert.ok(segMatch('onset[x]', 'onsetPeriod') && segMatch('onset[x]', 'onset') && segMatch('medicationReference', 'medication') && segMatch('value', 'valueQuantity') && !segMatch('code', 'coding'));
assert.ok(!segMatch('status', 'statusReason') && !segMatch('performer', 'performerType') && !segMatch('onset[x]', 'onsetFoo'));
assert.deepStrictEqual(elementPaths("extension('http://x/ext-TimeInterval.Period').valuePeriod"),
    [['extension:http://x/ext-TimeInterval.Period'], ['extension:http://x/ext-TimeInterval.Period', 'valuePeriod']]);
assert.ok(segMatch('modifierExtension:stopType', 'modifierExtension:http://x/zib-Medication-StopType') && !segMatch('extension:a', 'extension:http://x/b'));
assert.ok(segMatch('extension:practitionerRole', 'extension:http://x/practitionerrole-reference') && !segMatch('extension:periodOfUse', 'extension:http://x/ext-TimeInterval.Period'));

const readDir = (dir, re) => fs.readdirSync(path.join(root, dir)).filter(f => re.test(f)).map(f => JSON.parse(fs.readFileSync(path.join(root, dir, f), 'utf8')));
const profiles = new Map(readDir('profiles', /^StructureDefinition-.+\.json$/).map(sd => [sd.url, sd]));
const views = readDir('images', /^ViewDefinition-.+\.json$/);

let errors = 0;
const error = msg => { errors++; console.log(`[ERROR] ${msg}`); };
const warn = msg => console.log(`[WARN]  ${msg}`);
const label = sd => `StructureDefinition-${sd.url.split('/').pop()}`;

// Profile element paths relative to the resource, e.g. ['extension:stopType'], ['code', 'text']
const sdElements = (sd, onlyMustSupport) => (sd.differential?.element || [])
    .filter(e => e.id.includes('.') && (!onlyMustSupport || e.mustSupport))
    .map(e => e.id.split('.').slice(1));
const sdRemoved = sd => (sd.differential?.element || []).filter(e => e.id.includes('.') && e.max === '0').map(e => e.id.split('.').slice(1));
const profileUrl = t => Array.isArray(t.profile) ? t.profile[0] : t.profile;

// The profiles for resource type `type` in a view whose profile is `sd`. A Bundle profile can have several entry slices
// of one type (Intoxicaties: TobaccoUse, AlcoholUse, DrugUse), so all of them; external (nictiz) slice profiles are skipped.
function profilesFor(sd, type) {
    if (sd.type === type) return [sd];
    if (sd.type !== 'Bundle') return [];
    return sd.differential.element
        .filter(e => /^Bundle\.entry:[^.]+\.resource$/.test(e.id))
        .flatMap(e => (e.type || []).filter(t => t.code === type).map(t => profiles.get(profileUrl(t))))
        .filter(Boolean);
}

const usedBySd = new Map(); // profile url -> [paths] over all views
for (const view of views) {
    // `profile` may name external (nictiz) profiles; then the IG's own profile is the one named after the view
    const name = view.id.replace(/^ViewDefinition-/, '');
    const sd = [...[].concat(view.profile ?? []), `${SD_BASE}${name}`].map(u => profiles.get(u)).find(Boolean);
    const branches = view.select.flatMap(s => [s, ...(s.unionAll || [])]).filter(b => b.forEach);
    const viewTypes = new Set();
    for (const b of branches) {
        const types = [...new Set([...b.forEach.matchAll(/resourceType\s*=\s*'(\w+)'/g)].map(m => m[1]))];
        types.forEach(t => viewTypes.add(t));
        // Paths are checked against FHIR STU3, the version of the profiles. Views also read R4 shapes on purpose
        // (requester.agent.display | requester.display, ProcedureRequest or ServiceRequest), so a path that only exists
        // in R4 is a warning. A branch selecting several types shares its columns: a path is fine if one type has it.
        // Paths that aren't STU3 are reported once and left out of the profile checks below.
        const stu3Types = types.filter(t => stu3.type2Parent[t]), r4Types = types.filter(t => r4.type2Parent[t]);
        for (const t of types.filter(t => !stu3.type2Parent[t])) {
            warn(`${view.id}: ${t} is not a FHIR STU3 resource type, ${r4Types.includes(t) ? 'so its paths are checked against R4 only' : 'nor R4, so its paths aren\'t checked'}`);
        }
        // -1 if one of `ts` has the path, else the first invalid segment of the type that gets furthest (null: no types)
        const firstInvalid = (model, ts, p) => {
            if (!ts.length) return null;
            const idx = ts.map(t => invalidSegment(model, t, p));
            return idx.includes(-1) ? -1 : Math.max(...idx);
        };
        const typeLabel = types.join('/');
        const existing = (paths, where) => {
            const missing = new Set(), r4Only = new Set();
            const ok = paths.filter(p => {
                const i3 = firstInvalid(stu3, stu3Types, p);
                if (i3 === -1) return true;
                const i4 = firstInvalid(r4, r4Types, p);
                if (i3 === null && i4 === null) return true; // types in neither model: can't tell
                if (i4 === -1) { if (i3 !== null) r4Only.add(p.slice(0, i3 + 1).join('.')); return false; }
                missing.add(p.slice(0, Math.max(i3 ?? -1, i4 ?? -1) + 1).join('.')); // the longest part that exists in either
                return false;
            });
            for (const m of missing) error(`${view.id}: ${where} uses ${typeLabel}.${m}, which doesn't exist in FHIR STU3${r4Types.length ? ' or R4' : ''}`);
            for (const m of r4Only) warn(`${view.id}: ${where} uses ${typeLabel}.${m}, which only exists in FHIR R4`);
            return ok;
        };
        // Elements the forEach filters on count as used, e.g. entry.resource.where(resourceType='X' and status='y').
        // A member chain after it (`.contact`) is the context of the columns.
        const [, filter, tail] = b.forEach.match(/^entry\.resource\.where\((.*)\)(?:\.([\w.]+))?$/) ?? [];
        const filterPaths = filter ? existing(elementPaths(filter), 'forEach') : [];
        const prefix = tail ? tail.split('.') : [];
        const columns = (b.column || []).flatMap(c => {
            let paths;
            try { paths = elementPaths(c.path); } catch (e) { warn(`${view.id}: column '${c.name}' cannot be parsed (${e.message})`); return []; }
            paths = paths.filter(p => p[0] !== 'meta').map(p => [...prefix, ...p]); // the Bron column (meta.source) is in every view
            return [{ c, paths: existing(paths, `column '${c.name}'`) }];
        });

        for (const type of types) {
            // Views without their own profile (Contactpersonen, ...) show the profile named after the resource type
            const fromView = sd ? profilesFor(sd, type) : [];
            const targets = fromView.length ? fromView : [profiles.get(`${SD_BASE}${type}`)].filter(Boolean);
            if (!targets.length) {
                const tried = sd ? `${label(sd)} has no entry for ${type}` : `no StructureDefinition-${name}`;
                error(`${view.id}: no StructureDefinition for resource type ${type} (${tried}, no StructureDefinition-${type})`);
                continue;
            }
            // shortcut: a column is checked against all slice profiles of its type, not the one its rows belong to
            const declared = targets.map(t => ({ elements: sdElements(t, false), removed: sdRemoved(t) }));
            // A path is in a profile unless the profile removes it, or it is a slice (`extension:<url>`) the profile doesn't define
            const inProfile = (p, { elements, removed }) => !removed.some(r => covers(r, p, segMatch)) &&
                (!p.some(s => s.includes(':')) || elements.some(d => covers(d, p, segMatch) || covers(p, d, (v, s) => segMatch(s, v))));
            const used = [...filterPaths];
            for (const t of targets) usedBySd.set(t.url, [...(usedBySd.get(t.url) ?? []), used]);
            for (const { c, paths } of columns) {
                used.push(...paths);
                // Only the longest paths: their prefixes are covered by them
                const leaves = paths.filter(p => !paths.some(q => q.length > p.length && covers(p, q, (a, b) => a === b)));
                for (const p of leaves.filter(p => !declared.some(d => inProfile(p, d)))) {
                    error(`${view.id}: column '${c.name}' uses ${type}.${p.join('.')}, which is not in ${targets.map(label).join(' or ')}`);
                }
            }
        }
    }
    if (sd?.type === 'Bundle') {
        for (const e of sd.differential.element.filter(e => /^Bundle\.entry:[^.]+\.resource$/.test(e.id))) {
            for (const t of (e.type || []).filter(t => !viewTypes.has(t.code))) error(`${view.id}: ${label(sd)} has an entry for ${t.code}, but the view doesn't`);
        }
    }
}

for (const [url, perBranch] of usedBySd) {
    const sd = profiles.get(url);
    const used = perBranch.flat();
    for (const ms of sdElements(sd, true).filter(ms => !used.some(p => covers(ms, p, segMatch)))) {
        warn(`${label(sd)}: mustSupport ${sd.type}.${ms.join('.')} is in no ViewDefinition`);
    }
}

console.log(errors ? `\n${errors} error(s)` : 'ViewDefinitions and StructureDefinitions match');
process.exitCode = errors ? 1 : 0;
