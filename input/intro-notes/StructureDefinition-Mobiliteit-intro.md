{% include profile-note.md %}

{% include future-note.md %}

### Zorginformatiebouwsteen

[ZIB Mobiliteit](https://zibs.nl/wiki/Mobiliteit-v3.1(2017NL))

### View Definition

[ViewDefinition voor Mobiliteit](ViewDefinition-Mobiliteit.json)

{% include ViewDefinition-Mobiliteit-ui.md %}

{% include ViewDefinition-Mobiliteit.md %}

### Request

1. Opvragen (search) Mobiliteit

    `GET {{bronsysteemBaseUrl}}/Observation?patient={{patientId}}&code=http://snomed.info/sct|301438001`

{% include bronsysteem-herkennen.md %}
