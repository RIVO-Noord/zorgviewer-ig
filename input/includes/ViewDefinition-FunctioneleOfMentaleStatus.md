### Gegevensherkomst
<table class="grid">
<thead>
<th>Label</th>
<th>FHIR Path Expression</th>
<th>FHIR Type</th>
<th>Zib element</th>
<th>Toelichting of regels</th>
</thead>
<tbody>
<tr>
<td>Bron</td>
<td><samp>meta.extension('http://hl7.org/fhir/4.0/StructureDefinition/extension-Meta.source').valueUri</samp></td>
<td><code>string</code></td>
<td>nvt</td>
<td>Lookup adhv uri (AGB-Z of OID) <code>&lt;adressering-base&gt;/Organization?identifier=&lt;bron-uri&gt;</code> en gebruik dan <code>Organization.name</code></td>
</tr>
<tr>
<td>Datum</td>
<td><samp>effectivePeriod.start</samp></td>
<td><code>dateTime</code></td>
<td>StatusDatum</td>
<td>Datum waarop de status is vastgesteld; ook een gedeeltelijke datum is mogelijk.</td>
</tr>
<tr>
<td>Status</td>
<td><samp>iif(code.text.exists(), code.text, code.coding[0].display)</samp></td>
<td><code>string</code></td>
<td>StatusNaam</td>
<td></td>
</tr>
<tr>
<td>Mate van beperking</td>
<td><samp>iif(valueCodeableConcept.text.exists(), valueCodeableConcept.text, valueCodeableConcept.coding[0].display)</samp></td>
<td><code>string</code></td>
<td>StatusWaarde</td>
<td>Beoordeeld zonder gebruik van een eventueel hulpmiddel.</td>
</tr>
<tr>
<td>Hulpmiddel</td>
<td><samp>extension('http://nictiz.nl/fhir/StructureDefinition/zib-FunctionalOrMentalStatus-MedicalDevice').valueReference.select(iif(display.exists(), display, reference)).join(', ')</samp></td>
<td><code>string</code></td>
<td>Hulpmiddel</td>
<td>Weergave of referentie van het hulpmiddel; voor verdere gegevens moet de referentie worden opgehaald.</td>
</tr>
<tr>
<td>Toelichting</td>
<td><samp>comment</samp></td>
<td><code>string</code></td>
<td>Toelichting</td>
<td></td>
</tr>
</tbody>
</table>