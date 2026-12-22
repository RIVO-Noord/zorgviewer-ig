const fs = require('fs');
const path = require('path');
const fhirpath = require('fhirpath');
const fhirpath_stu3_model = require('fhirpath/fhir-context/stu3');
const { dosageToNLString } = require('./dosage');
const dosageToString = require('./dosage').dosageToString;
const dosageToStringGemini = require('./dosage').dosageToStringGemini;
const { searchesFor, fillPlaceholders, requestGroups } = require('./datarequirements');

const viewDefPath = "../input/images/";
const mdPath = "../input/includes/";
const examplesPath = "../input/examples";
const examplesCache = [];

// Need stu3_model as param to work
// eg fhirpath.evaluate(example, `${column.path}`, null, fhirpath_stu3_model, { userInvocationTable }); }
const examplesById = {};
function resolveFn(inputs) {
    if (!inputs || inputs.length === 0) {
        // console.error("resolve() called on undefined path");
        return null;
    }
    const reference = inputs[0].reference;
    if (!reference) {
        console.log(`Reference not found in inputs: ${JSON.stringify(inputs)}`);
        return false;
    }
    const id = reference.split('/').pop();
    var resolved = examplesById[id];
    if (!resolved) {
        console.log(`Resolving reference ${reference}`);
        // try to find an example with a matching id 
        var resolved;
        fs.readdirSync(examplesPath).forEach(file => {
            if (!file.endsWith(".json") || file.startsWith("_")) return; // _ files are local, non-anonymized originals
            const example_filePath = path.join(examplesPath, file);
            const raw_example = JSON.parse(fs.readFileSync(example_filePath, 'utf8'));

            const examples = [];
            // If this is a Bundle split into individual resources
            if (raw_example.resourceType == "Bundle") {
                raw_example.entry.forEach(entry => examples.push(entry.resource));
            }
            else {
                examples.push(raw_example);
            }
            examples.map(example => examplesById[example.id] = example); // cache all examples by id for faster lookup next time
            var match = examples.find(example => example.id === id);
            if (match) {
                resolved = match;
            }
        });
    }
    if (!resolved) {
        console.log(`No example found for reference: ${reference}`);
    }
    return resolved;
}
// translate a Coding using a ConceptMap; results in an array of ConceptMap.group.element
const conceptMapCache = {};
function translateFn(inputs, conceptMapId) {
    if (!inputs || inputs.length === 0) {
        // console.error("translate() called on undefined path");
        return null;
    }
    const code = inputs[0].code; // expect Coding as first input

    var conceptMap = conceptMapCache[conceptMapId];
    if (!conceptMap) {
        console.log(`Loading ConceptMap ${conceptMapId} from file`);
        const vocabularyPath = "../input/vocabulary";
        const vocabulary_filePath = path.join(vocabularyPath, `ConceptMap-${conceptMapId}.json`);
        conceptMap = JSON.parse(fs.readFileSync(vocabulary_filePath, 'utf8'));
        conceptMapCache[conceptMapId] = conceptMap;
    }

    try { result = fhirpath.evaluate(conceptMap, `group.element.where(code='${code}')`); }
    catch { }
    console.log(`Translated code ${code} using ConceptMap ${conceptMapId} to ${result.length} target codes`);
    return result; // array of ConceptMap.group.element
}
// lookup a code in a ValueSet; results in an array of ValueSet.compose.include.concept
const valueSetCache = {};
function lookupFn(inputs, valueSetId) {
    if (!inputs || inputs.length === 0) {
        // console.error("translate() called on undefined path");
        return null;
    }
    let code = inputs[0]; // expect code as first input
    // for FHIR R4 input can be CodeableConcept
    if (typeof(code) === 'object' && code.coding && code.coding.length > 0) {
        code = code.coding[0].code;
    }

    var valueSet = valueSetCache[valueSetId];
    if (!valueSet) {
        console.log(`Loading ValueSet ${valueSetId} from file`);
        const vocabularyPath = "../input/vocabulary";
        const vocabulary_filePath = path.join(vocabularyPath, `ValueSet-${valueSetId}.json`);
        valueSet = JSON.parse(fs.readFileSync(vocabulary_filePath, 'utf8'));
        valueSetCache[valueSetId] = valueSet;
    }

    try { result = fhirpath.evaluate(valueSet, `compose.include.concept.where(code='${code}')`); }
    catch { }
    console.log(`Lookup concept ${code} using ValueSet ${valueSetId} to ${result.length} concepts`);
    return result; // array of ConceptMap.group.element
}
function leeftijdFn(inputs) {
    if (!inputs || inputs.length === 0) {
        return null;
    }
    const date = new Date(inputs[0].asStr);
    const today = new Date();
    const elapsedMonths = (today.getUTCFullYear() - date.getUTCFullYear()) * 12
        + today.getUTCMonth() - date.getUTCMonth();
    const monthEndDay = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 0)).getUTCDate();
    const months = elapsedMonths - (today.getUTCDate() < Math.min(date.getUTCDate(), monthEndDay) ? 1 : 0);

    if (months < 1) {
        const todayUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
        const dateUtc = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
        const days = Math.floor((todayUtc - dateUtc) / 86400000);
        return `${days} ${days === 1 ? "dag" : "dagen"}`;
    }
    if (months < 12) {
        return `${months} ${months === 1 ? "maand" : "maanden"}`;
    }

    const years = Math.floor(months / 12);
    const remainingMonths = months % 12;
    if (years < 2) {
        return `${years} jaar en ${remainingMonths} ${remainingMonths === 1 ? "maand" : "maanden"}`;
    }
    return `${years} jaar`;
}
const userInvocationTable = {
    resolve: { fn: resolveFn },
    translate: { fn: translateFn, arity: { 1: ['String'] } },
    lookup: { fn: lookupFn, arity: { 1: ['String'] } },
    leeftijd: { fn: leeftijdFn }
};

fs.readdirSync(viewDefPath).forEach(file => {
    const match = file.match(/^ViewDefinition-.+\.json$/);
    if (match) {
        const viewDef_filePath = path.join(viewDefPath, file);
        const viewDef = JSON.parse(fs.readFileSync(viewDef_filePath, 'utf8'));

        const md_def = [
            "### Gegevensherkomst",
            "<table class=\"grid\">",
            "<thead>",
            "<th>Label</th>",
            "<th>FHIR Path Expression</th>",
            "<th>FHIR Type</th>",
            "<th>Zib element</th>",
            "<th>Toelichting of regels</th>",
            "</thead>",
            "<tbody>"
        ];
        const md_ui = [
            "### UI Wireframe",
            `<b>${viewDef.title}</b>`,
            "<table class=\"grid\">",
            "<tbody>"
        ];

        // add column names for select
        const allExtractedRows = [];
        if (viewDef.select[0].column) {
            doColumnDefs(viewDef.select[0].column, md_def);
            extractExampleRows(viewDef.select[0], allExtractedRows);
        }
        if (viewDef.select[0].unionAll) {
            // assume first unions columns is the final list of columns
            viewDef.select[0].unionAll.forEach(union => {
                const match = union.forEach.match("resourceType='([^\']+)'");
                if (match) {
                    const resourceType = match[1];
                    md_def.push(`<tr style="background-color:#000000; color:white"><td colspan=5><i>${resourceType}</i></td></tr>`);
                }
                doColumnDefs(union.column, md_def);
                extractExampleRows(union, allExtractedRows);
            });
        }
        if (allExtractedRows.length) {
            doExampleRows(allExtractedRows, md_ui);
        } else {
            console.warn(`[WARN] ${file}: geen examples gevonden voor de UI wireframe`);
            // Still show the column layout, with the same columns as doExampleRows
            const headers = (viewDef.select[0].column || viewDef.select[0].unionAll[0].column).filter(c => c.name.charAt(0) !== '+' && c.name.charAt(0) !== '(');
            md_ui.push("<tr><th></th>", ...headers.map(c => `<th>${c.name}</th>`), "</tr>",
                `<tr><td></td><td colspan=${headers.length}><i>Geen voorbeelden beschikbaar</i></td></tr>`);
        }
        md_def.push("</tbody>",
            "</table>");

        md_ui.push("</tbody>",
            "</table>");

        const md_def_filePath = path.join(mdPath, `${viewDef.id}.md`);
        fs.writeFileSync(md_def_filePath, md_def.join('\n'));

        const md_ui_filePath = path.join(mdPath, `${viewDef.id}-ui.md`);
        fs.writeFileSync(md_ui_filePath, md_ui.join('\n'));

        const branches = viewDef.select.flatMap(s => [s, ...(s.unionAll || [])]).filter(b => b.forEach);

        // Request section from the view-request extensions; same source as the TestScripts
        const toGet = s => '```\nGET <ontsluiten-bronsysteem-base>/' + fillPlaceholders(s, n => ({ patientId: '<fhir_patient_id>', bsn: '<BSN>' })[n] || `<${n}>`) + '\n```';
        const searches = searchesFor(viewDef);
        // Consecutive requests with the same label share one bold title
        const toItems = reqs => reqs.flatMap((r, i) => [
            ...(r.label === reqs[i - 1]?.label ? [] : [`**${r.label.charAt(0).toUpperCase()}${r.label.slice(1)}**`]),
            toGet(r.query)
        ]);
        const groups = requestGroups(searches);
        // Without vendor exceptions just the list; otherwise a 'Standaard' section and a section per (set of) vendor(s)
        // with its own extra requests and the standard ones it doesn't send
        const dropNote = g => g.dropped.length ? [`_Vervangt de standaard requests: ${[...new Set(g.dropped.map(i => searches.generic[i].label))].join(', ')}_`] : [];
        const md_req = groups.length === 1 ? toItems(groups[0].requests) : groups.flatMap(g => [
            `#### ${g.vendors.length ? g.vendors.join(', ') : 'Standaard'}`,
            ...dropNote(g),
            ...toItems(g.requests)
        ]);
        writeOrRemove(path.join(mdPath, `${viewDef.id}-request.md`), md_req.length ? md_req.join('\n\n') + '\n' : '');

        // Test scenarios: run the view over the test patient fixtures (input/testdata); one table per row
        const md_tc = [];
        getFixtures().forEach(bundle => branches.forEach(b => {
            // resolve() within the fixture first, so references point at the test patient's own resources
            const fixtureResolve = inputs => bundle.entry.map(e => e.resource).find(r => r.id === inputs?.[0]?.reference?.split('/').pop()) || resolveFn(inputs);
            const invocations = { ...userInvocationTable, resolve: { fn: fixtureResolve } };
            fhirpath.evaluate(bundle, b.forEach, null, fhirpath_stu3_model, { userInvocationTable: invocations }).forEach(row => {
                const label = (row.text?.div || '').replace(/<[^>]+>/g, '') || viewDef.title;
                md_tc.push(`| ${bundle.identifier.value} | ${label} |`, '| --- | --- |');
                // Skip columns that depend on today (leeftijd), or the committed file changes every day
                const timeDependent = b.column.filter(c => /leeftijd\(|today\(\)|now\(\)/.test(c.path)).map(c => c.name);
                const cells = extractExampleData(b, row, 'x-testdata.json', invocations, Infinity).filter(c => c.name !== 'Bron' && c.name.charAt(0) !== '(' && !timeDependent.includes(c.name));
                const mainNames = cells.map(c => c.name);
                cells.filter(c => !(c.name.charAt(0) === '+' && mainNames.includes(c.name.slice(1)))).forEach(c =>
                    md_tc.push(`| ${c.name.replace(/^\+/, '')} | ${String(c.value).replace(/\|/g, '\\|') || (c.name.startsWith('+') ? '_{geen}_' : '_{geen vaste waarde}_')} |`));
                md_tc.push('{: .grid .table-striped}', '');
            });
        }));
        writeOrRemove(path.join(mdPath, `${viewDef.id}-testcases.md`), md_tc.join('\n'));
    }
});

function doColumnDefs(columns, md_def) {
    // Add column definitions
    columns.forEach(column => {
        if (column.name.charAt(0) != '+' && column.name.charAt(0) != '(') {
            md_def.push("<tr>");
            doColumn(column, md_def);
            md_def.push("</tr>");
        }
    });
    // Add detail columns
    if (columns.find(column => column.name.charAt(0) == '+')) {
        md_def.push('<tr style="background-color:#8faadc; color:white"><th colspan="5">DETAILS</th></tr>');
        columns.forEach(column => {
            if (column.name.charAt(0) == '+') {
                md_def.push("<tr style=\"background-color:#b4c7e7\">");
                doColumn(column, md_def);
                md_def.push("</tr>");
            }
        });
    }
    // Add control columns
    if (columns.find(column => column.name.charAt(0) == '(')) {
        md_def.push('<tr style="background-color:#adb9ca; color:white"><th colspan="5">CONTROL</th></tr>');
        columns.forEach(column => {
            if (column.name.charAt(0) == '(') {
                md_def.push("<tr style=\"background-color:#d6dce5\">");
                doColumn(column, md_def);
                md_def.push("</tr>");
            }
        });
    }
}

function doColumn(column, md) {
    md.push(`<td>${column.name}</td>`)
    md.push(`<td><samp>${column.path.replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\r?\n/g, "\\n")}</samp></td>`)
    md.push(`<td><code>${column.type && column.type.split('/').join("</code> of <code>")}</code></td>`)
    md.push(`<td>${column.tag ? column.tag[0].value : "<i>nvt</i>"}</td>`)
    md.push(`<td>${column.description || ""}</td>`);
}

// An empty result removes the file, so a dropped request or fixture doesn't leave a stale include behind
function writeOrRemove(filePath, content) {
    if (content) {
        fs.writeFileSync(filePath, content);
    } else {
        fs.rmSync(filePath, { force: true });
    }
}

function getFixtures() {
    const dir = "../input/testdata";
    return fs.readdirSync(dir).filter(f => /^Bundle-.+\.json$/.test(f)).map(f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
}

function getExamples() {
    if (examplesCache.length == 0) {
        fs.readdirSync(examplesPath).forEach(exampleFileName => {
            if (!exampleFileName.endsWith(".json") || exampleFileName.startsWith("_")) return; // _ files are local, non-anonymized originals
            const example_filePath = path.join(examplesPath, exampleFileName);
            const example = JSON.parse(fs.readFileSync(example_filePath, 'utf8'));

            // If this is a Bundle split into individual resources
            if (example.resourceType == "Bundle") {
                // only keep if resourceType is queried resourceType
                // this prevents including resources referenced inside a Bundle as a separate example
                // e.g. _included EpisodeOfCare.diagnosis.condition or Flag.condition
                // also make sure to ignore the operation part, like Observation/$lastn
                if (example.link) {
                    var q = example.link[0].url.indexOf('?');
                    if (q == -1) q = example.link[0].url.length;
                    var urlNoQ = example.link[0].url.substring(0, q);
                    var o = urlNoQ.indexOf('$');
                    if (o != -1) urlNoQ = urlNoQ.substring(0, o - 1); // remove $ operation and last '/'
                    const queriedType = urlNoQ.substring(urlNoQ.lastIndexOf('/') + 1);
                    example.entry.filter(entry => entry.resource.resourceType == queriedType).forEach(entry => {
                        entry.resource.exampleFileName = exampleFileName; // keep track of source file for reference in UI
                        examplesCache.push(entry.resource)
                    });
                }
                else {
                    // cannot determine queriedType, so keep all
                    example.entry.forEach(entry => {
                        entry.resource.exampleFileName = exampleFileName; // keep track of source file for reference in UI
                        examplesCache.push(entry.resource)
                    });
                }
            }
            else {
                example.exampleFileName = exampleFileName; // keep track of source file for reference in UI
                examplesCache.push(example);
            }
        });
    }
    return examplesCache;
}

function extractExampleRows(select, allExtractedRows) {
    // Add column examples based on examples
    const match2 = select.forEach.match("resourceType='(.+)'");
    if (match2) {
        const resourceType = match2[1];
        // const examples = getExamples().filter(example => example.resourceType == resourceType);
        getExamples().forEach(example => {
            // generate if dosageInstruction but no text; only for MedicationRequest/Statements
            if (example.dosageInstruction && !example.dosageInstruction[0].text) {
                var text = dosageToStringGemini(example.dosageInstruction[0]);
                if (text.includes("undefined")) {
                    console.error("ERROR: Some expected dosage parts undefined?", JSON.stringify(example.dosageInstruction));
                }
                example.dosageInstruction[0].text = text + ' &#9432;';
            }

            // only include in table when where clause applies
            // examples are always resources, so ignore entry.resource prefix
            const match3 = select.forEach.match(/\.where\((.+)\)(\.(\w+))?/);
            if (match3) {
                let whereResult;
                try { whereResult = fhirpath.evaluate(example, match3[1]); }
                catch (err) { console.error(`ERROR: Error evaluating where clause in ${example.exampleFileName}`, match3[1], err.message); }

                // does example match where clause?
                if (whereResult && whereResult[0]) {
                    // is there a further path to follow?
                    if (match3[3]) {
                        const columnResults = fhirpath.evaluate(example, match3[3], null, fhirpath_stu3_model);
                        columnResults.forEach(columnResult => {
                            const extractedData = extractExampleData(select, columnResult, example.exampleFileName);
                            allExtractedRows.push(extractedData);
                        });
                    }
                    else {
                        const extractedData = extractExampleData(select, example, example.exampleFileName);
                        allExtractedRows.push(extractedData);
                    }
                }
            } else { // if no where clause, still extract and add to allExtractedRows
                const extractedData = extractExampleData(select, example, example.exampleFileName);
                allExtractedRows.push(extractedData);
            }
        });
    }
}

function doExampleRows(allExtractedRows, md_ui) {
    // Add column names for UI wireframe
    md_ui.push("<tr><th></th>");
    allExtractedRows[0].forEach(column => {
        if (column.name.charAt(0) != '+' && column.name != "(Groep)") {
            md_ui.push(`<th>${column.name}</th>`);
        }
    });
    md_ui.push("</tr>");

    // Find the index of the first date or dateTime column for sorting
    const sortColumnIndex = allExtractedRows.length > 0 ? allExtractedRows[0].findIndex(column => column.type === "date" || column.type === "dateTime" || column.type === "Period"|| column.type === "Period:date") : -1;

    // Sort allExtractedRows by the first date column if found, otherwise no specific sorting
    if (sortColumnIndex !== -1) {
        allExtractedRows.sort((a, b) => {
            // if there is a (Groep) column, sort by that first, then by date
            const groupColumnIndex = a.findIndex(column => column.name === "(Groep)");
            if (groupColumnIndex !== -1) {
                const groupA = a[groupColumnIndex].value || "";
                const groupB = b[groupColumnIndex].value || "";
                if (groupA !== groupB) {
                    return groupA.localeCompare(groupB);
                }
            }
            // Handle Period type by using the start date for sorting
            let aKey = a[sortColumnIndex].value;
            let bKey = b[sortColumnIndex].value;
            if (a[sortColumnIndex].type === "Period" || a[sortColumnIndex].type === "Period:date") {
                const periodA = a[sortColumnIndex].value.split(' - ');
                aKey = periodA[0]; // Use start date for sorting
            }
            if (b[sortColumnIndex].type === "Period" || b[sortColumnIndex].type === "Period:date") {
                const periodB = b[sortColumnIndex].value.split(' - ');
                bKey = periodB[0]; // Use start date for sorting
            }
            let timeA = new Date(aKey).getTime();
            let timeB = new Date(bKey).getTime();
            if (isNaN(timeA)) timeA = -Infinity;
            if (isNaN(timeB)) timeB = -Infinity;
            // Sort in descending order (newest first)
            return timeB - timeA;
        });
    }

    // Now, iterate through the sorted data and generate markdown
    let lastGroupValue = null;
    allExtractedRows.forEach(extractedData => {
        // If there is a (Groep) column, check if the value has changed and insert a header
        const groupColumnIndex = extractedData.findIndex(column => column.name === "(Groep)");
        if (groupColumnIndex !== -1) {
            const currentGroupValue = extractedData[groupColumnIndex].value;
            if (currentGroupValue && currentGroupValue !== lastGroupValue) {
                md_ui.push(`<tr><td colspan=${extractedData.length}><b>${currentGroupValue}</b></td></tr>`);
                lastGroupValue = currentGroupValue;
            }
        }
        doExampleRow(extractedData, md_ui);
    });
}

// maxLength: the UI wireframe truncates, the test cases show the full expected value
function extractExampleData(select, example, exampleFileName, invocations = userInvocationTable, maxLength = 200) {
    const extractedValues = select.column.map(column => {
        let evalResult;
        try {
            evalResult = fhirpath.evaluate(example, column.path, null, fhirpath_stu3_model, { userInvocationTable: invocations });
        } catch (err) {
            console.error("ERROR:", column.name, err.message, column.path);
        }

        let value = "";
        if (evalResult && evalResult.length > 0) {
            if (column.type == "date" || column.type == "dateTime" || column.type == "Period"|| column.type === "Period:date") {
                value = evalResult[0]; // Store raw date value
            } else if (column.type == "code") {
                value = evalResult[0];
                if (typeof (evalResult[0]) == "object" && evalResult[0].coding && evalResult[0].coding[0]) {
                    value = evalResult[0].coding[0].code;
                    if (!value) value = "";
                }
            } else {
                value = evalResult[0].toString();
                if (!value.startsWith("<table>")) { // if html on purpose don't replace or truncate
                    if (value.length > maxLength) value = `${value.substring(0, maxLength)}...`;
                    value = value.replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\r?\n/g, "<br/>");
                }
            }
        }
        return { name: column.name, type: column.type, value: value };
    });

    // column 0 is altijd bron en set bron obv filename
    // Assuming the first column is always the source and should be set based on the filename
    if (extractedValues.length > 0) {
        extractedValues[0].value = exampleFileName.substring(exampleFileName.indexOf('-') + 1, exampleFileName.length - 5);
    }

    return extractedValues;
}

function doExampleRow(extractedData, md_ui) {
    // special case for (Groep) column; if no value, skip this row; used in vital-signs to hide rows without a group
    if (extractedData.find(column => column.name == '(Groep)')?.value == "") {
        return;
    }

    const detailcolcount = extractedData.filter(column => column.name.charAt(0) == '+').length;
    md_ui.push(`<tr><td>${detailcolcount>0?'&#9660;':''}</td>`);
    // add column values
    extractedData.forEach((column, idx) => {
        if (column.name.charAt(0) != '+' && column.name != "(Groep)") {
            const displayValue = formatDisplayValue(column, extractedData[idx].value);
            md_ui.push(`<td>${displayValue}</td>`);
        }
    });
    // add uitklap values; only show if there is a value
    const colcount = extractedData.filter(column => column.name.charAt(0) != '+').length;
    md_ui.push(`</tr><tr><td></td><td colspan=${colcount}>`);
    extractedData.forEach((column, idx) => {
        if (column.name.charAt(0) == '+' && extractedData[idx].value != "") {
            const displayValue = formatDisplayValue(column, extractedData[idx].value);
            md_ui.push(`<b>${column.name.slice(1)}</b><br/>${displayValue}<br/>`);
        }
    });
    md_ui.push("</td></tr>");
}

function formatDisplayValue(column, displayValue) {
    if ((column.type == "date" || column.type == "dateTime") && displayValue) {
        if (!/^\d{4}(-\d{2})?$/.test(displayValue)) {
            const date = new Date(displayValue);
            displayValue = date.toLocaleDateString('nl-NL', { timeZone: 'CET' });
        }
    }
    else if ((column.type == "Period" || column.type == "Period:date") && displayValue) { // special case for Period; display as start - end
        const period = displayValue.split(' - ');
        const dateStart = new Date(period[0]);
        const dateEnd = period[1] ? new Date(period[1]) : null;
        // Check if dateEnd falls on the exact same calendar day as dateStart
        const isSameDay = dateEnd && dateStart.toLocaleDateString('nl-NL', { timeZone: 'CET' }) === dateEnd.toLocaleDateString('nl-NL', { timeZone: 'CET' });

        // Check if dates are set to midnight (or no time specified for Period:date)
        let startIsMidnight = column.type == "Period:date" || !period[0].includes('T') || "00:00" == dateStart.toLocaleTimeString('nl-NL', { timeZone: 'CET', hour: '2-digit', minute: '2-digit' });
        const endIsMidnight = column.type == "Period:date" || period[1] && !period[1].includes('T') || dateEnd && "00:00" == dateEnd.toLocaleTimeString('nl-NL', { timeZone: 'CET', hour: '2-digit', minute: '2-digit' });
        if (dateEnd && startIsMidnight && !endIsMidnight) {
            startIsMidnight = false; // if start is midnight but end is not, treat start as having a time for display purposes
        }

        // Format start display
        const displayStart = startIsMidnight
            ? dateStart.toLocaleDateString('nl-NL', { timeZone: 'CET' })
            : dateStart.toLocaleString('nl-NL', { timeZone: 'CET', year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });

        // Format end display based on same-day status
        let displayEnd = null;

        if (dateEnd) {
            if (isSameDay) {
                // Hide end date: show time if present, or omit if midnight
                displayEnd = endIsMidnight
                    ? null
                    : dateEnd.toLocaleTimeString('nl-NL', { timeZone: 'CET', hour: '2-digit', minute: '2-digit' });
            } else {
                // Different day: standard date or full date+time
                displayEnd = endIsMidnight
                    ? dateEnd.toLocaleDateString('nl-NL', { timeZone: 'CET' })
                    : dateEnd.toLocaleString('nl-NL', { timeZone: 'CET', year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
            }
        }
        displayValue = displayStart;
        if (displayEnd) {
            displayValue += ' - ' + displayEnd;
        }
        displayValue = displayValue.replaceAll(',','');
    }
    return displayValue;
}