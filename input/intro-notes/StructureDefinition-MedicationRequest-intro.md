{% include profile-note.md %}

### Zorginformatiebouwsteen

[ZIB Medicatieafspraak](https://zibs.nl/wiki/Medicatieafspraak-v1.0.1(2017NL))

### View Definition

[ViewDefinition voor MedicationRequest](ViewDefinition-MedicationRequest.json)

{% include ViewDefinition-MedicationRequest-ui.md %}

{% include ViewDefinition-MedicationRequest.md %}

### Request

1. Opvragen (search) medicatie afspraken

    `GET {{bronsysteemBaseUrl}}/MedicationRequest?category=http://snomed.info/sct|16076005&_include=MedicationRequest:medication&patient={{patientId}}`

{% include bronsysteem-herkennen.md %}