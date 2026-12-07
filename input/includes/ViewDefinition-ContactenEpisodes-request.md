**Standaard**

1. Opvragen (search) contacten inclusief ziekenhuis opnames

    `GET <ontsluiten-bronsysteem-base>/Encounter?patient=<fhir_patient_id>&class=http://hl7.org/fhir/v3/ActCode|IMP,http://hl7.org/fhir/v3/ActCode|ACUTE,http://hl7.org/fhir/v3/ActCode|NONAC,http://hl7.org/fhir/v3/ActCode|AMB`

2. Opvragen (search) zorgepisodes inclusief problemen

    `GET <ontsluiten-bronsysteem-base>/EpisodeOfCare?patient=<fhir_patient_id>&_include=Condition:diagnosis`

**Sanday**

Niet uit Standaard: 1 (contacten inclusief ziekenhuis opnames). Wel:

1. Opvragen (search) afspraken (Sanday)

    `GET <ontsluiten-bronsysteem-base>/Encounter?patient=<fhir_patient_id>`
