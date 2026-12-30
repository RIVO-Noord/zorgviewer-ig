{% include profile-note.md %}

### Zorginformatiebouwstenen

De volgende zibs vallen min of meer onder het thema vitale gegevens.

| Gegevensset | zib | Zib element met de hoofdwaarde |
| ----------- | --- | ------------------------------- |
| BgZ[^2], eOverdracht, NUTS HA-VVT UC1[^1] | [ZIB Bloeddruk](https://zibs.nl/wiki/Bloeddruk-v3.1(2017NL)) | SystolischeBloeddruk/DiastolischeBloeddruk |
| BgZ[^2], eOverdracht, NUTS HA-VVT UC1[^1] | [ZIB Gewicht](https://zibs.nl/wiki/Lichaamsgewicht-v3.1(2017NL)) | GewichtWaarde |
| BgZ[^2], eOverdracht, NUTS HA-VVT UC1[^1] | [ZIB Lengte](https://zibs.nl/wiki/Lichaamslengte-v3.1(2017NL)) | LengteWaarde |
| eOverdracht, NUTS HA-VVT UC1[^1] | [ZIB Temperatuur](https://zibs.nl/wiki/Lichaamstemperatuur-v3.1(2017NL)) | TemperatuurWaarde |
| eOverdracht, NUTS HA-VVT UC1[^1] | [ZIB Ademhaling](https://zibs.nl/wiki/Ademhaling-v3.1(2017NL)) | Ademfrequentie |
| eOverdracht | [ZIB Polsfrequentie](https://zibs.nl/wiki/Polsfrequentie-v3.1(2017NL)) | PolsfrequentieWaarde |
| Huisarts zelfmetingen[^3] | [ZIB AlgemeneMeting](https://zibs.nl/wiki/AlgemeneMeting-v3.0(2017NL)) | Uitslag/UitslagWaarde |
| Zibs2017 | [ZIB O2Saturatie](https://zibs.nl/wiki/O2Saturatie-v3.1(2017NL)) | SpO2Waarde |
| Zibs2017 | [ZIB Hartfrequentie](https://zibs.nl/wiki/Hartfrequentie-v3.1(2017NL)) | HartfrequentieWaarde |

[^1]: [NUTS HA-VVT UC1](https://wiki.nuts.nl/books/samenwerken-huisarts-en-thuiszorg/page/zorgtoepassing-ha-vvt-inzage-dossier-v11)
[^2]: [BgZ 2017](https://informatiestandaarden.nictiz.nl/wiki/MedMij:V2020.01/FHIR_BGZ_2017)
[^3]: [Huisartsgegevensset](https://informatiestandaarden.nictiz.nl/wiki/MedMij:V2020.01/FHIR_GP_Data)

### View Definition

[ViewDefinition voor Vitalegegevens](ViewDefinition-VitalSign.json)

{% include ViewDefinition-VitalSign-ui.md %}

{% include ViewDefinition-VitalSign.md %}

Voor het groeperen van vitale gegevens kan de [ConceptMap Vitale gegevens groepen](ConceptMap-vital-signs-groups.html) worden gebruikt. Deze map koppelt codes uit LOINC, NHG Tabel 45 en SNOMED CT aan LOINC-groepen.

### Zoeken naar codes

* [LOINC](https://terminologie.nictiz.nl/art-decor/loinc) - `system=http://loinc.org`
* [NHG Tabel 45 Diagnostische Bepalingen Diagnostisch](https://bepalingen.nhg.org/labcodes/determinations?q%5Bapplication_kind_cont%5D=D) `system=https://referentiemodel.nhg.org/tabellen/nhg-tabel-45-diagnostische-bepalingen`
* [SNOMED CT waarneembare entiteiten](https://terminologie.nictiz.nl/art-decor/snomed-ct) - `system=http://snomed.info/sct`

### Request

N.B. Eerste request is optimaal en wordt ondersteund door **Epic, Sanday en CGM**. De "officiele" BgZ requests zijn nodig voor uitvragen van **Zorgplatform**.

1. Opvragen (search) vitale gegevens

    `GET <ontsluiten-bronsysteem-base>/Observation?patient=<fhir_patient_id>&category=vital-signs`

1. Opvragen (search) bloeddruk (BgZ)

    `GET <ontsluiten-bronsysteem-base>/Observation?patient=<fhir_patient_id>&code=http://loinc.org|85354-9`

1. Opvragen (search) gewicht (BgZ)

    `GET <ontsluiten-bronsysteem-base>/Observation?patient=<fhir_patient_id>&code=http://loinc.org|29463-7`

1. Opvragen (search) lengte (BgZ)

    `GET <ontsluiten-bronsysteem-base>/Observation?patient=<fhir_patient_id>&code=http://loinc.org|8302-2,http://loinc.org|8306-3,http://loinc.org|8308-9`

1. Opvragen (search) vital signs (NUTS HA-VVT UC1[^1])

    `GET <ontsluiten-bronsysteem-base>/Observation?patient=<fhir_patient_id>&_profile=http://nictiz.nl/fhir/StructureDefinition/zib-BloodPressure&_sort=-date&_count=5`

    `GET <ontsluiten-bronsysteem-base>/Observation?patient=<fhir_patient_id>&_profile=http://nictiz.nl/fhir/StructureDefinition/zib-BodyHeight&_sort=-date&_count=5`

    `GET <ontsluiten-bronsysteem-base>/Observation?patient=<fhir_patient_id>&_profile=http://nictiz.nl/fhir/StructureDefinition/zib-BodyTemperature&_sort=-date&_count=5`

    `GET <ontsluiten-bronsysteem-base>/Observation?patient=<fhir_patient_id>&_profile=http://nictiz.nl/fhir/StructureDefinition/zib-Respiration&_sort=-date&_count=5`

{% include bronsysteem-herkennen.md %}