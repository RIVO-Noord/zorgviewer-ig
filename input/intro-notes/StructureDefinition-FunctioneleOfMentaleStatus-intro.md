{% include profile-note.md %}

{% include future-note.md %}

### Zorginformatiebouwsteen

[ZIB FunctioneleOfMentaleStatus](https://zibs.nl/wiki/FunctioneleOfMentaleStatus-v3.1(2017NL))

Het voorbeeld is een vereenvoudiging van het [Nictiz-voorbeeld](https://simplifier.net/packages/nictiz.fhir.nl.stu3.zib2017/2.3.2/files/package/examples/zib-functionalormentalstatus-01.json).

### View Definition

[ViewDefinition voor functionele en mentale status](ViewDefinition-FunctioneleOfMentaleStatus.json)

{% include ViewDefinition-FunctioneleOfMentaleStatus-ui.md %}

{% include ViewDefinition-FunctioneleOfMentaleStatus.md %}

### Request

1. Opvragen van de laatst bekende functionele of mentale status volgens de [BgZ 2017](https://informatiestandaarden.nictiz.nl/wiki/MedMij:V2020.01/FHIR_BGZ_2017)

    `GET {{bronsysteemBaseUrl}}/Observation/$lastn?patient={{patientId}}&category=http://snomed.info/sct|118228005,http://snomed.info/sct|384821006`

1. Opvragen van functionele of menale status ([Epic](https://vendorservices.epic.com/Sandbox/Index?api=10125), Observation.Search (Activities of Daily Living) (STU3))

    `GET {{bronsysteemBaseUrl}}/Observation/?patient={{patientId}}&category=functional-mental-status`

De BgZ-query groepeert op `Observation.code` en geeft de laatste observatie per status terug. Daardoor kunnen meerdere observaties worden teruggegeven. De parameter `patient` is toegevoegd voor de Zorgviewer; de BgZ-specificatie gaat uit van een reeds vastgestelde patiëntcontext.

De zib koppelt StatusDatum aan `effectivePeriod.start`. De BgZ-specificatie merkt op dat StatusDatum een datum is en geen periode. Een verwijzing naar een hulpmiddel wordt niet automatisch door deze query opgehaald.

{% include bronsysteem-herkennen.md %}
