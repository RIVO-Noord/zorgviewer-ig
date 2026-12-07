#### 🚀 Nieuw

* **Profielen & Specificaties**:
  * `input/profiles/StructureDefinition-DiagnosticReport.json`: Nieuw FHIR STU3 profiel toegevoegd voor het ontsluiten van diagnostische verslagen (Pathologie, Cytologie, Laboratorium en Microbiologie). Elementen zoals `category`, `code`, `effectiveDateTime`, `performer.display` en `result` zijn gemarkeerd als `mustSupport`.
  * `input/intro-notes/StructureDefinition-DiagnosticReport-intro.md`: Technische documentatie en zoekinstructie (`GET /DiagnosticReport?patient=<id>&_include=DiagnosticReport:result:Observation`) toegevoegd voor bronsystemen (gericht op Epic).
* **ViewDefinitions & UI Wireframes**:
  * `input/images/ViewDefinition-BurgerlijkeStaat.json`, `input/includes/ViewDefinition-BurgerlijkeStaat.md` & `*-ui.md`: Nieuwe ViewDefinition, veldmapping en wireframe toegevoegd voor het tonen van de burgerlijke staat (`Patient.maritalStatus`).
  * `input/images/ViewDefinition-DiagnosticReport.json`, `input/includes/ViewDefinition-DiagnosticReport.md` & `*-ui.md`: Nieuwe ViewDefinition en wireframe toegevoegd voor diagnostische verslagen inclusief weergave van onderliggende resultaatcomponenten.
  * `input/images/ViewDefinition-Patient.json`, `input/includes/ViewDefinition-Patient.md` & `*-ui.md`: Nieuwe ViewDefinition en wireframe toegevoegd voor basis-patiëntgegevens (naam, geboortedatum, berekende leeftijd en BSN).
* **Voorbeelddata**:
  * `input/examples/DiagnosticReport-Epic.json`: Nieuwe voorbeeld-Bundle toegevoegd met Epic DiagnosticReport- en Observation-resources voor pathologie, cytologie en kweekverslagen.
* **Anonimiseringstooling & Testdata**:
  * `script/anonymize.js`: Nieuw script toegevoegd voor het structureel en geautomatiseerd anonimiseren van FHIR-voorbeeldbestanden (vervangen van persoons- en organisatienamen, format-preserving scrambling van identificatienummers en omzetten van base-URL's).
  * `script/anonymize-fakes.json`: Centrale pool toegevoegd met consistente fictieve FHIR-entiteiten (Patient, Practitioner, RelatedPerson en Organization).
  * `script/anonymize-paths.json`: Configuratiebestand toegevoegd met paden, rollen en regels voor anonimisering.
* **Analysetooling & Skills**:
  * `skills/get-devops-changes.js`: Script toegevoegd om geautomatiseerd work-itemwijzigingen en wiki-revisies op te halen uit Azure DevOps binnen een opgegeven datumbereik.
  * `skills/check-rolecodes/SKILL.md`: Validatieskill toegevoegd om rolcodes en ConceptMaps te controleren op geldigheid en semantiek tegen officiële terminologiebronnen (SNOMED CT en RoleCodeNL).
  * `skills/dhd-trex-api.md`: Referentiedocumentatie toegevoegd voor de DHD T-Rex REST API voor het opzoeken en mappen van diagnoses en verrichtingen (DBC, ICD-10, SNOMED CT).
  * `skills/mockup-forge/*`: Modus E toegevoegd aan mockup-forge inclusief converters (`viewdefinition-to-html.py`, `batch-viewdefinition-mockups.py`), testsuite (`test_viewdefinition_to_html.py`) en documentatie voor het automatisch omzetten van ViewDefinition wireframes naar HTML en high-res PNG mockups.

#### 🛠️ Gewijzigd

* **Profielen & IG-configuratie**:
  * `input/profiles/StructureDefinition-Patient.json`: `Patient.maritalStatus` gemarkeerd als `mustSupport` en beschrijving uitgebreid met burgerlijke staat.
  * `input/zorgviewer-ig.json`: Groepering uitgebreid met `group-misc` voor algemene CapabilityStatements en AuditEvent; defaulttaal geëxpliciteerd op `en`.
  * `input/intro-notes/StructureDefinition-Patient-intro.md`: Introductiepagina uitgebreid met documentatie en weergaven voor Burgerlijke Staat en Patiënt-basisgegevens.
  * `input/intro-notes/CapabilityStatement-OntsluitenBronsysteem-Epic-intro.md`: Lijst met benodigde Epic STU3 API's geherstructureerd naar een matrix per functioneel Zorgviewer-onderdeel.
  * `input/intro-notes/StructureDefinition-Appointment-intro.md`: Toelichting aangescherpt dat afspraken conform eAfspraak gemodelleerd worden i.p.v. zib Contact.
  * `input/intro-notes/StructureDefinition-*-intro.md`: Interne verwijzingen naar zib-definities gestroomlijnd in ContactenAfspraken, ContactenEpisodes, Medicatiegegevens en Probleemlijst.
* **ViewDefinitions & Presentatie**:
  * `input/images/ViewDefinition-Medicatiegegevens.json` & `input/includes/ViewDefinition-Medicatiegegevens.md`: Kolommen 'Start' en 'Eind' samengevoegd tot één kolom 'Datum' (`Period:date`).
  * `input/images/ViewDefinition-*.json`: Titels en kolomdefinities redactioneel gecorrigeerd (o.a. 'diagnoses' i.p.v. 'diagnosen' in `ViewDefinition-Probleemlijst.json`).
  * `input/includes/ViewDefinition-*.md`: HTML-entities en newlines in FHIRPath-expressies gestandaardiseerd (`\n`, `&lt;`, `&gt;`).
  * `input/includes/ViewDefinition-*-ui.md`: Wireframe tabellen opnieuw gegenereerd met de geanonimiseerde testdataset.
* **Terminologie & Waardelijsten**:
  * `input/vocabulary/ValueSet-RoleCodelist.json`: SNOMED CT beroepscodes toegevoegd voor praktijkondersteuning en administratie (personeel voor ondersteunende diensten `224610007`, praktijkverpleegkundige `159002008`, administratief medewerker `106353008`, financieel medewerker `63804002` en praktijkmanager `159481007`).
  * `input/vocabulary/ValueSet-ACPTreatmentCodelist.json`: Volgorde van behandelgrenzen gecorrigeerd via conceptvolgorde (reanimatie en beademing bovenaan).
* **Architectuur & Documentatie**:
  * `input/images-source/Zorgviewer-comp-1.plantuml`: Architectuurdiagram gemoderniseerd met generieke blokken voor directe bronsysteemontsluiting en ontsluiting via platformen (zoals Zorgplatform/VIPLive).
  * `input/pagecontent/design.md` & `design2.md`: Termen en actorenbeschrijvingen genormaliseerd naar 'Actoren'.
* **Scripts & Automatisering**:
  * `script/check-rolcode.js`: Validatie uitgebreid met ondersteuning voor `ConceptMap-sanday-rolcode.json` en verbeterde controle op doelsystemen.
  * `script/updateviewmd.js`: Ondersteuning toegevoegd voor de FHIRPath-functie `leeftijd()`, datumsortering op periodes verfijnd en afkapping van geneste HTML-tabellen voorkomen.
  * `script/changelog.js`: AI-model bijgewerkt naar `gemini-3.8-flash` en bufferlimiet voor grote git diffs verhoogd.
  * `script/package.json`: NPM-commando `"anonymize"` toegevoegd.
  * `skills/README.md`: Handleiding en instructies voor het opvragen van DevOps-wijzigingen toegevoegd.

#### 🧹 Onderhoud

* **Versiebeheer & Publicatie**:
  * `fhir.hl7.nl/package-list.json`, `publication-request.json` & `input/zorgviewer-ig.json`: Versienummer opgehoogd naar `1.28.0` (publicatiedatum 7 december 2026).
  * `input/images/package-feed.xml`: Feed bijgewerkt met release `1.28.0` en Publisher versie `v3.0.9`.
  * `input/pagecontent/changes.md`: Wijzigingshistorie aangevuld met release `1.28.0` en voorbereiding voor `1.29.0`.
* **CI/CD & Repository**:
  * `.github/workflows/main.yml` & `.github/workflows/publish.yml`: GitHub Actions bijgewerkt naar actuele versies (`setup-java@v6`, `checkout@v7`, `deploy-pages@v5`, `configure-pages@v6`, `upload-pages-artifact@v5`) en workflow-naam verduidelijkt.
  * `.gitignore`: `__pycache__` toegevoegd.
* **Opschoning & Templates**:
  * `input/pagecontent/searchform.md` & `rivonoord-template/content/assets/images/search.png`: Verouderd zoekformulier en bijbehorende afbeelding verwijderd.
  * `rivonoord-template/includes/_append.fragment-header.html`: Zoekfunctionaliteit verwijderd uit de header.
  * `rivonoord-template/package/package.json`: Base template referentie bijgewerkt naar `fhir2.base.template`.
  * `script/replaceHostnames.js`: Verwijderd; functionaliteit is overgenomen door `anonymize.js`.
  * `script/README.md`: Documentatie en gebruiksinstructies voor het anonimiseren toegevoegd.
* **Gegevensopschoning in Voorbeelden**:
  * `input/examples/*`: Alle voorbeelden geanonimiseerd en geharmoniseerd met consistente testentiteiten (zoals patiënt `Jan Testmans`, behandelaar `Lisette Testartsma`, contactpersoon `Henriette Mantelzorgsma` en organisatie `Ziekenhuis Proefstad`).