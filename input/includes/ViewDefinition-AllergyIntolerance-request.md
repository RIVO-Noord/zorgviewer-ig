**Standaard**

1. Opvragen (search) allergieën en intoleranties

    `GET <ontsluiten-bronsysteem-base>/AllergyIntolerance?patient=<fhir_patient_id>`

**CGM / Sanday**

Niet uit Standaard: 1 (allergieën en intoleranties). Wel:

1. Opvragen (search) allergieën en intoleranties, alleen medicatie categorie

    `GET <ontsluiten-bronsysteem-base>/AllergyIntolerance?patient=<fhir_patient_id>&category=medication`
