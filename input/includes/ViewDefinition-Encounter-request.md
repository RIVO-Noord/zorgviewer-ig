#### Standaard

**Contacten inclusief ziekenhuis opnames**

```
GET <ontsluiten-bronsysteem-base>/Encounter?patient=<fhir_patient_id>&class=http://hl7.org/fhir/v3/ActCode|IMP,http://hl7.org/fhir/v3/ActCode|ACUTE,http://hl7.org/fhir/v3/ActCode|NONAC,http://hl7.org/fhir/v3/ActCode|AMB
```

#### Sanday

_Vervangt de standaard requests: contacten inclusief ziekenhuis opnames_

**Afspraken (Sanday)**

```
GET <ontsluiten-bronsysteem-base>/Encounter?patient=<fhir_patient_id>
```
