#### Standaard

**Vitale gegevens**

```
GET <ontsluiten-bronsysteem-base>/Observation?patient=<fhir_patient_id>&category=vital-signs
```

#### Zorgplatform

_Vervangt de standaard requests: vitale gegevens_

**Bloeddruk (BgZ)**

```
GET <ontsluiten-bronsysteem-base>/Observation?patient=<fhir_patient_id>&code=http://loinc.org|85354-9
```

**Gewicht (BgZ)**

```
GET <ontsluiten-bronsysteem-base>/Observation?patient=<fhir_patient_id>&code=http://loinc.org|29463-7
```

**Lengte (BgZ)**

```
GET <ontsluiten-bronsysteem-base>/Observation?patient=<fhir_patient_id>&code=http://loinc.org|8302-2,http://loinc.org|8306-3,http://loinc.org|8308-9
```
