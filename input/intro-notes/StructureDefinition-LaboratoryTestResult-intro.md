{% include profile-note.md %}

### Zorginformatiebouwsteen

[ZIB Laboratorium uitslag](https://zibs.nl/wiki/LaboratoriumUitslag-v4.1(2017NL))

### View Definition

[ViewDefinition voor labuitslagen](ViewDefinition-LaboratoryTestResult.json)

{% include ViewDefinition-LaboratoryTestResult-ui.md %}

{% include ViewDefinition-LaboratoryTestResult.md %}

### Zoeken naar codes

* [LOINC lab-uitslagen](https://terminologie.nictiz.nl/art-decor/loinc) - `system=http://loinc.org`
* [NHG Tabel 45 Diagnostische Bepalingen Labcodes](https://bepalingen.nhg.org/labcodes/determinations?q%5Bapplication_kind_cont%5D=L) `system=https://referentiemodel.nhg.org/tabellen/nhg-tabel-45-diagnostische-bepalingen`

### Request

{% include ViewDefinition-LaboratoryTestResult-request.md %}

<blockquote class="stu-note" markdown="1">
N.B. Sanday: alleen klinische chemie resultaten zijn op dit moment beschikbaar.
</blockquote>

{% include bronsysteem-herkennen.md %}
