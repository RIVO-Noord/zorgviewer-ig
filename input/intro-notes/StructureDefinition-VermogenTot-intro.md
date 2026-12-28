{% include profile-note.md %}

{% include future-note.md %}

### Zorginformatiebouwstenen

De volgende vermogen tot zibs vallen onder het thema zelfzorg. Allen in de informatiestandaard [eOverdracht](https://informatiestandaarden.nictiz.nl/wiki/vpk:V3.1_FHIR_eOverdracht)

* [ZIB VermogenTotDrinken](https://zibs.nl/wiki/VermogenTotDrinken-v3.1(2017NL))
* [ZIB VermogenTotEten](https://zibs.nl/wiki/VermogenTotEten-v3.1(2017NL))
* [ZIB VermogenTotMondverzorging](https://zibs.nl/wiki/VermogenTotMondverzorging-v3.1(2017NL))
* [ZIB VermogenTotToiletgang](https://zibs.nl/wiki/VermogenTotToiletgang-v3.1(2017NL))
* [ZIB VermogenTotUiterlijkeVerzorging](https://zibs.nl/wiki/VermogenTotUiterlijkeVerzorging-v1.0(2017NL))
* [ZIB VermogenTotZelfstandigMedicatiegebruik](https://zibs.nl/wiki/VermogenTotZelfstandigMedicatiegebruik-v1.0(2017NL))
* [ZIB VermogenTotVerpleegtechnischeHandelingen](https://zibs.nl/wiki/VermogenTotVerpleegtechnischeHandelingen-v1.0(2017NL))
* [ZIB VermogenTotZichKleden](https://zibs.nl/wiki/VermogenTotZichKleden-v3.1(2017NL))
* [ZIB VermogenTotZichWassen](https://zibs.nl/wiki/VermogenTotZichWassen-v3.1(2017NL))

### View Definition

[ViewDefinition voor Vitalegegevens](ViewDefinition-VermogenTot.json)

{% include ViewDefinition-VermogenTot-ui.md %}

{% include ViewDefinition-VermogenTot.md %}

### Request

N.B. Geen standaard query gevonden.

1. Opvragen (search) vermogen tot ([Epic](https://vendorservices.epic.com/Sandbox/Index?api=10125), Observation.Search (Activities of Daily Living) (STU3))

    `GET {{bronsysteemBaseUrl}}/Observation?patient={{patientId}}&category=http://snomed.info/sct|118228005`

{% include bronsysteem-herkennen.md %}