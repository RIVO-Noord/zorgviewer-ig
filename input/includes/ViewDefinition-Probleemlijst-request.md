**Actieve en gesloten problemen**

```
GET <ontsluiten-bronsysteem-base>/Condition?patient=<fhir_patient_id>
```

**Zorgepisodes inclusief problemen**

```
GET <ontsluiten-bronsysteem-base>/EpisodeOfCare?patient=<fhir_patient_id>&_include=Condition:diagnosis
```
