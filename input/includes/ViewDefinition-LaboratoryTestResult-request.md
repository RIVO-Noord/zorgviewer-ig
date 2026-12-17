#### Standaard

**Laatst bekende labuitslag per type (inclusief materiaalsoort) voor een patient**

```
GET <ontsluiten-bronsysteem-base>/Observation/$lastn?patient=<fhir_patient_id>&category=http://snomed.info/sct|275711006&_include=Observation:specimen
```

#### Sanday

_Vervangt de standaard requests: laatst bekende labuitslag per type (inclusief materiaalsoort) voor een patient_

**Labuitslagen per type voor een patient**

```
GET <ontsluiten-bronsysteem-base>/Observation?patient=<fhir_patient_id>&category=http://hl7.org/fhir/observation-category|laboratory
```
