{% include profile-note.md %}

### Zorginformatiebouwsteen

[ZIB Alert](https://zibs.nl/wiki/Alert-v3.2(2017NL))

### View Definition

[ViewDefinition voor Alerts](ViewDefinition-Flag.json)

{% include ViewDefinition-Flag-ui.md %}

{% include ViewDefinition-Flag.md %}

### Request

1. Opvragen (search) alerts

    `GET {{bronsysteemBaseUrl}}/Flag?patient={{patientId}}`

{% include bronsysteem-herkennen.md %}