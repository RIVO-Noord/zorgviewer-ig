# Generation routes and file references

Two views of the same files:

1. **Generation**: which tool turns which files into which files.
2. **References**: which file type points to which other file type, and through which field.

Legend: rounded boxes are tools. Green boxes are generated files. Blue boxes are hand-written files, or files written by a skill.

## 1. Generation

```mermaid
flowchart LR
    %% sources
    ZIB["zib profile URL<br/>(zibs.nl / simplifier)"]
    LOCALEX["_local/examples<br/>(originals, gitignored)"]
    VD["images/ViewDefinition-*.json"]
    LIB["resources/Library-*[-Vendor].json"]
    EX["examples/*.json"]
    BUNDLE["testdata/Bundle-Testpatient1.json"]
    CS["capabilities/CapabilityStatement-<br/>OntsluitenBronsysteem*.json"]
    VOC["vocabulary/ConceptMap-*, ValueSet-*"]
    PROF["profiles/StructureDefinition-*.json"]
    INTRO["intro-notes/*-intro.md"]
    PAGE["pagecontent/*.md"]
    PUML["images-source/*.plantuml"]
    IGJSON["zorgviewer-ig.json"]
    GIT["git diff since last tag"]
    FODIFF["temp/fo-diff.log"]
    XLSX[".xlsx / screenshots"]

    %% generators
    G_zib(["skill: zib-fhir-generator"])
    G_anon(["anonymize.js"])
    G_uvm(["updateviewmd.js<br/>(+ datarequirements.js, dosage.js)"])
    G_ts(["viewdef-to-testscript.js"])
    G_igex(["updateigex.js"])
    G_cl(["changelog.js + Gemini"])
    G_fo(["skills: fo-generator /<br/>fo-viewdef-generator"])
    G_mock(["skill: mockup-forge"])
    G_pub(["IG Publisher<br/>(CI: main.yml / publish.yml)"])

    %% generated
    VMD["includes/ViewDefinition-*.md"]
    UI["includes/ViewDefinition-*-ui.md"]
    REQ["includes/ViewDefinition-*-request.md"]
    TC["includes/ViewDefinition-*-testcases.md"]
    TS["testscripts/TestScript-*[-Vendor].json"]
    CL["includes/generated-changelog.md"]
    WIKI["FO wiki markdown<br/>(separate repo)"]
    MOCK["mockup HTML / PNG"]
    OUT["output/ (IG website)"]

    ZIB --> G_zib --> PROF & VD & INTRO & EX
    LOCALEX --> G_anon --> EX
    VD & LIB & EX & BUNDLE & VOC --> G_uvm --> VMD & UI & REQ & TC
    VD & LIB & BUNDLE & CS --> G_ts --> TS
    EX & PROF --> G_igex --> IGJSON
    GIT & FODIFF --> G_cl --> CL
    ZIB & VD --> G_fo --> WIKI
    UI & XLSX --> G_mock --> MOCK
    IGJSON & PROF & LIB & CS & VOC & EX & VD & PAGE & INTRO & PUML & VMD & UI & REQ & TC & CL --> G_pub --> OUT

    classDef tool fill:#fff3cd,stroke:#b8860b
    classDef gen fill:#d4edda,stroke:#2e7d32
    classDef src fill:#e3f2fd,stroke:#1565c0
    class G_zib,G_anon,G_uvm,G_ts,G_igex,G_cl,G_fo,G_mock,G_pub tool
    class VMD,UI,REQ,TC,TS,CL,WIKI,MOCK,OUT gen
    class ZIB,LOCALEX,VD,LIB,EX,BUNDLE,CS,VOC,PROF,INTRO,PAGE,PUML,IGJSON,GIT,FODIFF,XLSX src
```

The npm scripts are run from `script/`: `npm run updateviewmd`, `npm run testscripts`, `npm run updateigex`, `npm run anonymize`. `changelog.js` is run from the repo root.

- The CI workflows run **only** the IG Publisher. Every generated include must therefore be committed.
- `updateviewmd` deletes `-request.md` and `-testcases.md` when a view has nothing to put in them.
- `viewdef-to-testscript.js` wipes `input/testscripts/` before it writes the TestScripts.
- The IG does not load `testscripts/` or `testdata/` (yet).
- `output/`, `temp/` and the mockups are not committed.

## 2. References between file types

```mermaid
flowchart LR
    VD["ViewDefinition-*.json"]
    LIB["Library-*[-Vendor].json"]
    CSV["CapabilityStatement-<br/>OntsluitenBronsysteem-Vendor"]
    CSG["CapabilityStatement-<br/>OntsluitenBronsysteem"]
    PROF["Zorgviewer profile<br/>StructureDefinition-*"]
    ZIBSD["Nictiz zib profile<br/>(package)"]
    EX["examples/*.json"]
    BUNDLE["testdata/Bundle-Testpatient1"]
    TS["TestScript-*[-Vendor]"]
    IGJSON["zorgviewer-ig.json"]
    PAGE["pagecontent/*.md"]
    MENU["includes/menu.xml"]
    INTRO["intro-notes/*-intro.md"]
    INC["includes/ViewDefinition-*<br/>(.md, -ui, -request)"]
    TC["includes/*-testcases.md"]
    CL["includes/generated-changelog.md"]
    IMG["images/*.png, *.svg from plantuml"]

    VD -. "extension data-requirements .valueUri" .-> LIB
    VD -. "filter paths on meta.profile (informal)" .-> PROF
    LIB -. "relatedArtifact[depends-on] (vendor only)" .-> CSV
    CSV -. "instantiates" .-> CSG
    CSV & CSG -. "rest.resource.profile" .-> PROF
    PROF -. "baseDefinition" .-> ZIBSD
    EX -. "meta.profile" .-> ZIBSD
    TS -. "metadata.capability" .-> CSV
    TS -. "fixture → Bundle/testpatient1" .-> BUNDLE
    TS -. "operation.params = Library fhirQueryPattern" .-> LIB
    TS -. "description names the view" .-> VD
    IGJSON -. "definition.resource.exampleCanonical" .-> PROF
    IGJSON -. "definition.resource.reference" .-> EX & CSG & CSV
    IGJSON -. "definition.page nameUrl" .-> PAGE
    MENU -. "href" .-> PAGE
    INTRO -. "file name StructureDefinition-X-intro" .-> PROF
    INTRO -. "Liquid include" .-> INC
    INTRO -. "link to .json" .-> VD
    PAGE -. "Liquid include" .-> TC & CL & IMG
```

Notes on the references:

- **Naming is the glue.** A ViewDefinition id, its include names and its Library id all share the same `<View>` name.
  - A vendor Library `Library-<View>-<Vendor>` produces `TestScript-<View>-<Vendor>`.
  - That `<Vendor>` must match a CapabilityStatement `OntsluitenBronsysteem-<Vendor>`. Otherwise `viewdef-to-testscript.js` stops with an error.
- **A vendor Library overrides the generic Library** per resource type. The details are in [DESIGN-data-requirements.md](DESIGN-data-requirements.md).
- **Examples point to the zib, not to the Zorgviewer profile.** Only the IG json links an example to a Zorgviewer profile. `updateigex.js` writes that link, guessing the profile from the example's file-name prefix.
- **Libraries carry no profile or ValueSet references.** All filtering is in the `cqf-fhirQueryPattern` query string.
