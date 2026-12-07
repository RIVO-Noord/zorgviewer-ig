### Opstarten zorgviewer: Epic

Eerst opstarten Zorgviewer Host, inloggen en patiënt selectie en vervolgens opstarten van de Zorgviewer.

**Van toepassing zijnde standaarden en documentatie**:
* [SMART-on-FHIR 1.0.0](http://hl7.org/fhir/smart-app-launch/1.0.0/)
* [EHR Launch](http://hl7.org/fhir/smart-app-launch/1.0.0/#ehr-launch-sequence)
* [Epic SSO Launching](https://appmarket.epic.com/Article/Index?docid=launching)

<div>
{% include Zorgviewer-seq-1-fhir.svg %}
</div>

**Token Attributes mapping op FHIR tabel**:

| Scope | Name/Path | Value | FHIR Path |
|--|--|--|--|
| Practitioner FHIR ID | practitioner | ``ABCD..`` | Practitioner.id |
| Patient FHIR ID | patient | ``WXYZ..`` | Patient.id |
{: .grid .table-striped}

Benodigde SMART-on-FHIR [scopes](http://hl7.org/fhir/smart-app-launch/1.0.0/scopes-and-launch-context/index.html):
1. user/Patient.read
1. user/Practitioner.read
1. user/PractitionerRole.read