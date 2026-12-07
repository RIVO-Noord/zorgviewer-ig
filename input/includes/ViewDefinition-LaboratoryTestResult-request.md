**Standaard**

1. Opvragen (search) laatst bekende labuitslag per type (inclusief materiaalsoort) voor een patient

    `GET <ontsluiten-bronsysteem-base>/Observation/$lastn?patient=<fhir_patient_id>&category=http://snomed.info/sct|275711006&_include=Observation:specimen`

**Sanday**

Niet uit Standaard: 1 (laatst bekende labuitslag per type (inclusief materiaalsoort) voor een patient). Wel:

1. Opvragen (search) labuitslagen per type voor een patient

    `GET <ontsluiten-bronsysteem-base>/Observation?patient=<fhir_patient_id>&category=http://hl7.org/fhir/observation-category|laboratory`
