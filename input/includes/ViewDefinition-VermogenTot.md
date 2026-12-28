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
<td>Lookup adhv uri (AGB-Z of OID) <code>&lt;adressering-base&gt;/Organization?identifier=&lt;meta.tag.code&gt;</code> en gebruik dan <code>Organization.name</code></td>
</tr>
<tr>
<td>Datum</td>
<td><samp>effectivePeriod.start</samp></td>
<td><code>dateTime</code></td>
<td>nvt</td>
<td></td>
</tr>
<tr>
<td>Vermogen</td>
<td><samp>code.text | code.coding[0].display</samp></td>
<td><code>string</code></td>
<td>VermogenTot*</td>
<td></td>
</tr>
<tr>
<td>Waarde</td>
<td><samp>iif(valueCodeableConcept.text.exists(), valueCodeableConcept.text, valueCodeableConcept.coding[0].display)</samp></td>
<td><code>string</code></td>
<td>Waarde</td>
<td></td>
</tr>
<tr>
<td>Details</td>
<td><samp>'&lt;table&gt;' + component.select('&lt;tr valign="top"&gt;&lt;td style="white-space: nowrap"&gt;' + code.coding.display + '&lt;/td&gt;&lt;td&gt;' + iif(valueCodeableConcept.text.exists(), valueCodeableConcept.text, valueCodeableConcept.coding[0].display) + '&lt;/td&gt;&lt;/tr&gt;').join('\n') + '&lt;/table&gt;'</samp></td>
<td><code>string</code></td>
<td>Details</td>
<td></td>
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