# Design: data requirements, generated request sections, test cases and TestScripts

Status: draft, reconstructed from PR #24 (branch `feature_test_script_generation`).

## Problem

Every view (ViewDefinition in `input/images`) needs a set of FHIR search requests to the source systems (`OntsluitenBronsysteem`). Those requests were written by hand in the intro-notes of each profile page, and some vendors (CGM, Sanday, Zorgplatform) need different queries. The test cases for the test patient were hand-written tables in `testcases.md`. There was no machine-readable source for either, so:

- the documented requests, the test cases and the actual views could drift apart;
- there was no way to test a source system automatically against what a view needs.

## Goals

1. One machine-readable source per view for its search requests, generic and per vendor.
2. Generate the request section of each view page from that source.
3. Generate the test case tables in `testcases.md` from a test patient fixture.
4. Generate TestScripts (STU3) that check a source system returns the data a view needs, for the test patient.
5. Keep the local, non-anonymized examples (`input/examples/_*`) out of everything that's generated or published.

## Non-goals

- Running the TestScripts. This change only generates them; the test engine and the test environment are out of scope.
- Changing what the views show or which requests they make. The view-request extensions hold the existing requests.

## Design

### Data model

- **view-request extension on the ViewDefinition** (`StructureDefinition-view-request.json`, repeatable), one per request, with sub-extensions:
  - `query` (required): the exact query, e.g. `Observation?patient={{context.patientId}}&code=...`. Placeholders are `{{context.patientId}}` and `{{context.bsn}}`. The resource type is the start of the query;
  - `label`: a short description for the docs;
  - `capability` (repeatable): an `OntsluitenBronsysteem-<vendor>` CapabilityStatement. Makes it a deviating request for those vendors, so vendors that need the same request share it; without it the request is generic.
- The requests used to live in one Library per view (plus one per vendor) that the view pointed to. They moved onto the ViewDefinition because only the scripts in this folder read them: one file per view instead of a view plus a Library per vendor, and no naming glue between them. SQL on FHIR leaves fetching the data out of scope, so the extension fills a gap rather than bending the spec.

### Resolving requests (`script/datarequirements.js`)

- `searchesFor(viewDef)` → `{ generic: [...], vendors: { capabilityUrl: [...] } }`. A request without a query, or with a `capability` that isn't an OntsluitenBronsysteem CapabilityStatement, is an error.
- `searchesForVendor(s, capUrl)`: the vendor's own requests, plus the generic ones **for resource types the vendor doesn't cover**. A vendor's requests override whole resource types, not single requests: if it has one `Observation` request, all generic `Observation` requests are dropped for that vendor.
- `requestGroups(s)` (for the docs): the generic list first ("Standaard"), then a section per vendor with its extra requests and a note naming the standard requests it replaces. Vendors with the same differences share a section (header lists them, comma separated); vendors without differences get none. Consecutive requests with the same label share one title.

### Generated outputs

| Output | Script | Source | Committed |
|---|---|---|---|
| `input/includes/ViewDefinition-<view>-request.md`: numbered list of `GET` requests, grouped by "Standaard" and vendor when vendors differ. Included by the intro-notes, replacing the hand-written lists. | `updateviewmd.js` | ViewDefinition (view-request) | yes |
| `input/includes/ViewDefinition-<view>-testcases.md`: one table per row the view produces for the fixture, without `Bron`, `(...)` and time-dependent (`leeftijd()`) columns. An empty main column shows "geen vaste waarde" (tester picks it), an empty detail (`+`) column "geen". Included by `testcases.md`. | `updateviewmd.js` | `input/testdata/Bundle-*.json` | yes |
| `input/includes/ViewDefinition-<view>-ui.md`: wireframe with example rows. Now skips `input/examples/_*`, so views that only had local examples show "Geen voorbeelden beschikbaar". | `updateviewmd.js` | `input/examples` | yes |
| `input/testscripts/TestScript-<view>[-<vendor>].json` | `viewdef-to-testscript.js` (`npm run testscripts`) | ViewDefinition, fixture, CapabilityStatements | see open questions |

The generated includes are committed because CI only runs the IG Publisher.

### Test patient fixture

`input/testdata/Bundle-Testpatient1.json`: a `collection` Bundle with `identifier.value` "Testpatiënt 1" holding the expected data (now: Patient, three Conditions, a mobility Observation). It's the expected result for both the test case tables and the TestScript assertions. Add Bundles to `input/testdata` for more patients.

### TestScripts

Per view: one generic TestScript, plus one per vendor with its own requests. Each request becomes one test:

- operation `read` (query `Type/id`) or `search` (also `Type/$operation`), with `${patientId}` / `${bsn}` as variables;
- asserts: HTTP 200, response type (Bundle or the resource), and "the Bundle contains rows for this view" (`forEach` exists). That last one is hard only when the fixture has rows for the request and it is the only search (reads not counted) for its branch; otherwise a warning;
- per fixture row the request should return, two asserts. Date-only values use `startsWith` (so `2012-08-10` matches `2012-08-10T00:00:00+02:00`), date/times with a time use FHIRPath equality (time zone aware), other values must be equal. Rows are matched to a request by its `code` parameter only:
  - hard: a row with one of the fixture row's `code.coding` (system and code) that the query asks for, and the values of its `code` and date columns. When the query has no `code` parameter the server may use its own code system, so the codings move to the warning-only assert. Without any hard condition there is no hard assert;
  - warning-only ("(teksten)"): the same plus the values of the text columns, because EHRs return their own display terms;
- one warning-only assert per column: "column filled".

Column paths with custom functions (`lookup`, `translate`, `leeftijd`, `resolve`) are cut off before the function, since a test engine doesn't know them. Paths with ViewDefinition constants (`%`), or that don't parse after cutting, aren't tested.

**Self-check** when generating: every fixture assert must pass on the fixture itself (error), and every column assert is tried against `input/examples` (warning if no example fills it). Requests with no matching `forEach` in the view, and vendor requests for unknown CapabilityStatements, are errors. Any error makes the run exit with code 1. Generic and vendor TestScripts are both checked; `input/testscripts` is cleared first.

### Build

The local, non-anonymized originals live in `_local/examples` (gitignored), outside the IG's input folders, because the IG Publisher can't exclude files and fails on their duplicate ids. So a plain IG Publisher run works, locally and in CI. There's no build script in the repo: the IG Publisher refuses scripts in the IG root.

## Acceptance criteria

- Every ViewDefinition with requests carries them as view-request extensions; `node datarequirements.js` runs without errors and lists the counts per view.
- `npm run updateviewmd` regenerates the `-request.md`, `-testcases.md` and `-ui.md` includes with no diff against what's committed.
- The view pages show the same requests as before (now from the includes), with vendor sections where vendors differ.
- `testcases.md` shows the Probleemlijst and Mobiliteit cases from the fixture with the same content as the old hand-written tables.
- `npm run testscripts` writes the TestScripts with no `[ERROR]` lines.
- Nothing from `input/examples/_*` ends up in generated files or the IG output.
- The IG builds (CI) without new errors.

## Known limits

- Matching fixture rows to requests by `code` only (`shortcut:` in `queryMatches`); extend it when a vendor splits queries on `category` or `_profile`.
- The hard asserts only use the row's `code` element for codings (`shortcut:` in `fixtureAsserts`).
- Date-only values are compared as text: a server that returns a date-only value as a UTC time (`2012-08-09T22:00:00Z`) fails.
- Vendor overrides are per resource type, not per request.
- The fixture covers only a few views; views without fixture rows get TestScripts with status, type and column asserts only.
- STU3 only.

## Decisions

- `input/testscripts` and `input/testdata` are not gitignored.
- The test data reaches the IG through the generated test case tables in `testcases.md`.
- Vendor requests in the docs: differences only, with the standard requests a vendor doesn't send.
- TestScripts: hard asserts on codes and dates, warnings on texts.

## Open questions

1. Should the TestScripts be committed and published in the IG? The IG only loads the template's folders (`input/resources`, `input/testing`, ...), so `input/testscripts` isn't loaded now. Options: generate them into `input/testing`, or add a `path-resource` parameter. Once published, the IG Publisher validates them in the PR build.
