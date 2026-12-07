1. Opvragen (search) actieve en gesloten problemen

    `GET <ontsluiten-bronsysteem-base>/Condition?patient=<fhir_patient_id>`

2. Opvragen (search) zorgepisodes inclusief problemen

    `GET <ontsluiten-bronsysteem-base>/EpisodeOfCare?patient=<fhir_patient_id>&_include=Condition:diagnosis`
