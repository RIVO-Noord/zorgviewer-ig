{% include profile-note.md %}

### Zorginformatiebouwstenen

De volgende zibs vallen onder het thema intoxicaties.

- [ZIB Alcoholgebruik](https://zibs.nl/wiki/AlcoholGebruik-v3.1(2017NL)) - BgZ[^1]
- [ZIB Drugsgebruik](https://zibs.nl/wiki/DrugsGebruik-v3.2(2017NL)) - BgZ[^1]
- [ZIB Tabakgebruik](https://zibs.nl/wiki/TabakGebruik-v3.1(2017NL)) - BgZ[^1]
- [ZIB AlgemeneMeting](https://www.zibs.nl/wiki/AlgemeneMeting-v3.0(2017NL)) - Huisartsgegevens[^2]

[^1]: [BgZ 2017](https://informatiestandaarden.nictiz.nl/wiki/MedMij:V2020.01/FHIR_BGZ_2017)
[^2]: [Huisartsgegevens](https://informatiestandaarden.nictiz.nl/wiki/MedMij:V2020.01/FHIR_GP_Data)

### View Definition

[ViewDefinition voor intoxicaties](ViewDefinition-Intoxicaties.json)

{% include ViewDefinition-Intoxicaties-ui.md %}

{% include ViewDefinition-Intoxicaties.md %}

### Zoeken naar codes

* [NHG Tabel 45 Diagnostische Bepalingen Diagnostisch](https://bepalingen.nhg.org/labcodes/determinations?q%5Bapplication_kind_cont%5D=D) `system=https://referentiemodel.nhg.org/tabellen/nhg-tabel-45-diagnostische-bepalingen`

### Request

N.B. BgZ gebruikt de categorie 'social-history' en HIS'en gebruiken 'vital-signs' voor het intoxicaties. Bij deze algemene queries komen altijd teveel gegevens terug.

{% include ViewDefinition-Intoxicaties-request.md %}

N.B. HIS'en includeren bij alcoholgebruik ook de FiveShot vragenlijst antwoorden (NHG Tabel 45 codes 2418-2422). Let op dat de komma-notatie van codes niet altijd wordt ondersteund.

N.B. CGM slaat alcoholgebruik op zonder SNOMED-CT code; gebruik NHG Tabel 45 code 1591.

{% include bronsysteem-herkennen.md %}
