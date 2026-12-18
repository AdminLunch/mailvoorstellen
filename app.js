{
const GROEPEN = [
  {k:"alles", t:"Alles", c:""},
  {k:"V", t:"LL bestellingen", c:"gV"},
  {k:"A", t:"LL admin", c:"gA"},
  {k:"I", t:"Koeman info", c:"gI"},
  {k:"K", t:"Koeman admin", c:"gK"}
];
const NAAM = {V:"Lunchlevering · Bestellingen", I:"Koeman · Info", A:"Lunchlevering · Administratie", K:"Koeman · Administratie"};
const BOX = {V:"bestelling@lunchlevering.nl", I:"info@koemancatering.nl", A:"admin@lunchlevering.nl", K:"admin@koemancatering.nl"};
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const BEDRIJF = {
  LL: {naam:"Lunchlevering", logo:"logo-lunchlevering.png", groepen:["V","A"], c:"gV"},
  KM: {naam:"Koeman Catering", logo:"logo-koeman.png", groepen:["I","K"], c:"gI"}
};
let tab = "alles", bedrijf = "";
try { tab = localStorage.getItem("mv-tab") || "alles"; bedrijf = localStorage.getItem("mv-bedrijf") || ""; } catch (e) {}
if (!BEDRIJF[bedrijf]) bedrijf = "";
const bewaar = () => { try { localStorage.setItem("mv-tab", tab); localStorage.setItem("mv-bedrijf", bedrijf); localStorage.setItem("mv-weergave", weergave); } catch (e) {} };
const logo = b => `<span class="logo"><img src="${BEDRIJF[b].logo}" alt=""><b>${esc(BEDRIJF[b].naam)}</b></span>`;
document.addEventListener("error", ev => { if (ev.target.tagName === "IMG") ev.target.closest(".logo")?.classList.add("geenlogo"); }, true);
let voorstellen = [], beslissingen = [], status = {}, sb = null, timer = null;
let weergave = "mail", fvragen = [], fkeuzes = [], fmeld = [], fbKlaar = true;
let acties = [], berichten = [], opdrachten = [], abKlaar = true;
const olokaal = {}, oopen = {};
try { weergave = localStorage.getItem("mv-weergave") || "mail"; } catch (e) {}
if (!["mail", "factuur", "acties", "meld"].includes(weergave)) weergave = "mail";
const DOMEIN = {LL: "lunchlevering", KM: "koeman"};
const vanBedrijf = mb => !mb || mb.includes(DOMEIN[bedrijf]);
const flokaal = {}, fopen = {};
const FB_BEDRIJF = {LL: "lunchlevering", KM: "koeman"};
const FB_NAAM = {lunchlevering: "Facturatie · Exact", koeman: "Facturatie · SnelStart"};
const lokaal = {}, open = {}, volledig = {};

function tijd(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return iso || "";
  const vandaag = new Date().toDateString() === d.toDateString();
  return vandaag ? d.toLocaleTimeString("nl-NL", {hour:"2-digit", minute:"2-digit"})
                 : d.toLocaleString("nl-NL", {weekday:"short", day:"numeric", month:"short", hour:"2-digit", minute:"2-digit"});
}
function kleur(g) { return (GROEPEN.find(x => x.k === g) || {}).c || ""; }

function melding(tekst, fout) {
  $("#meld").innerHTML = tekst ? `<div class="melding${fout ? " fout" : ""}">${esc(tekst)}</div>` : "";
}

function toonStatus() {
  const el = $("#pc");
  if (!status.laatste_ronde) { el.textContent = "Wachten op de pc…"; return; }
  const min = (Date.now() - new Date(status.laatste_ronde)) / 60000;
  el.className = min > 5 ? "oud" : "";
  el.textContent = min > 5
    ? `De pc heeft sinds ${tijd(status.laatste_ronde)} niets doorgegeven. Je keuzes worden verwerkt zodra hij weer aan staat.`
    : `Pc bijgewerkt om ${tijd(status.laatste_ronde)}`;
}

function uitslagVan(nr) {
  const l = lokaal[nr];
  if (!l) return null;
  if (l.fout) return {k:"fout", t:l.fout};
  const b = beslissingen.find(x => x.id === l.id);
  if (!l.id) return {k:"", t:"Bezig met doorgeven…"};
  if (!b || !b.status) return {k:"", t:"Doorgegeven. De pc verwerkt het binnen een minuut…"};
  if (b.status === "geweigerd") return {k:"fout", t:b.resultaat};
  if (b.status === "doorgegeven") return {k:"", t:b.resultaat || "Doorgegeven, wordt verwerkt…"};
  const t = b.resultaat || "Verwerkt.";
  return {k: /^⚠️|NIET|gewijzigd/.test(t) ? "fout" : "goed", t};
}

function kaart(v) {
  const c = kleur(v.groep);
  const u = uitslagVan(v.nr);
  const bezig = v.status === "bezig" || (u && u.k !== "fout");
  const oud = parseFloat(v.oud_uren) > 24;
  const mail = v.klant_mail || "";
  const lang = mail.length > 260;
  const zelfde = voorstellen.filter(x => x.status === "open" && x.groep === v.groep && x.nr !== v.nr);
  const f = open[v.nr];
  let form = "";
  if (f === "aanpassen") form = `<div class="form"><p>Wat moet er anders? Claude maakt een nieuwe versie.</p>
    <textarea id="t-${esc(v.nr)}" placeholder="Bijvoorbeeld: zeg dat we om 10 uur leveren"></textarea>
    <div class="rij"><button data-a="stuur-aanpassing" data-nr="${esc(v.nr)}">Naar Claude sturen</button><button data-a="sluit" data-nr="${esc(v.nr)}">Annuleren</button></div></div>`;
  if (f === "tekst") form = `<div class="form"><p>Schrijf zelf de tekst. Je krijgt hem daarna nog één keer te zien om goed te keuren.</p>
    <textarea id="t-${esc(v.nr)}" style="min-height:220px">${esc(v.tekst)}</textarea>
    <div class="rij"><button data-a="stuur-tekst" data-nr="${esc(v.nr)}">Tekst opslaan</button><button data-a="sluit" data-nr="${esc(v.nr)}">Annuleren</button></div></div>`;
  if (f === "nee") form = `<div class="form"><p>${esc(v.nr)} niet versturen?</p>
    <div class="rij"><button class="nee" data-a="bevestig-nee" data-nr="${esc(v.nr)}">Ja, niet versturen</button><button data-a="sluit" data-nr="${esc(v.nr)}">Terug</button></div></div>`;
  if (f === "oud") form = `<div class="form"><p>Dit voorstel is ${Math.round(v.oud_uren)} uur oud. Klopt het nog?</p>
    <div class="rij"><button class="ja" data-a="bevestig-akkoord" data-nr="${esc(v.nr)}">Ja, toch versturen</button><button data-a="sluit" data-nr="${esc(v.nr)}">Terug</button></div></div>`;
  if (f === "samen") form = `<div class="form"><p>Samenvoegen met welk voorstel?</p>
    <select id="s-${esc(v.nr)}">${zelfde.map(x => `<option value="${esc(x.nr)}">${esc(x.nr)} · ${esc(x.onderwerp)} · ${esc(x.klant_van)}</option>`).join("")}</select>
    <div class="rij"><button data-a="stuur-samen" data-nr="${esc(v.nr)}">Samenvoegen</button><button data-a="sluit" data-nr="${esc(v.nr)}">Annuleren</button></div></div>`;
  if (f === "meer") form = `<div class="form"><div class="rij">
    <button data-a="tekst" data-nr="${esc(v.nr)}">Zelf tekst schrijven</button>
    ${zelfde.length ? `<button data-a="samen" data-nr="${esc(v.nr)}">Samenvoegen met…</button>` : ""}
    <button data-a="sluit" data-nr="${esc(v.nr)}">Sluiten</button></div></div>`;
  const knoppen = bezig ? "" : `<div class="knoppen">
    ${v.alleen_tonen ? "" : `<button class="ja" data-a="akkoord" data-nr="${esc(v.nr)}">Akkoord, versturen</button>`}
    <button data-a="aanpassen" data-nr="${esc(v.nr)}">Aanpassen</button>
    <button class="nee" data-a="nee" data-nr="${esc(v.nr)}">Niet versturen</button>
    <button data-a="meer" data-nr="${esc(v.nr)}" aria-label="Meer opties">Meer…</button></div>`;
  return `<article class="${c}" id="k-${esc(v.nr)}">
    <div class="kop"><span class="lab">${esc(NAAM[v.groep] || v.mailbox)}</span><span class="nr">${esc(v.nr)}</span>
      <span class="klein">${esc(v.klant_van)}${v.klant_datum ? " · " + esc(tijd(v.klant_datum)) : ""}</span>
      <span class="ond">${esc(v.onderwerp)}</span>
      ${v.aan ? `<span class="klein">Aan: ${esc(v.aan)}</span>` : ""}</div>
    ${v.let_op ? `<div class="letop">${esc(v.let_op)}</div>` : ""}
    ${v.alleen_tonen ? `<div class="letop">Alleen ter info, nog niet goed te keuren.</div>` : ""}
    ${v.auto_proef ? `<div class="robot">Automatisch bevestigen: ${esc(v.auto_proef)}</div>` : ""}
    ${mail ? `<div class="blok"><h3>Mail van de klant</h3><div class="mail${lang && !volledig[v.nr] ? " dicht" : ""}">${esc(mail)}</div>
      ${lang ? `<button class="meer" data-a="mail" data-nr="${esc(v.nr)}">${volledig[v.nr] ? "Minder tonen" : "Hele mail lezen"}</button>` : ""}</div>` : ""}
    <div class="blok"><h3>Ons antwoord</h3><div class="antw">${esc(v.tekst)}</div></div>
    ${v.acties ? `<div class="blok"><h3>Wat er daarna gebeurt</h3><div class="acties">${esc(v.acties)}</div></div>` : ""}
    ${u ? `<div class="uitslag ${u.k}">${esc(u.t)}</div>` : (v.status === "bezig" ? `<div class="uitslag">Je keuze wordt verwerkt…</div>` : "")}
    ${knoppen}${bezig ? "" : form}
  </article>`;
}

function fuitslag(nr) {
  const l = flokaal[nr];
  if (l?.fout) return {k: "fout", t: l.fout};
  const k = fkeuzes.find(x => x.nr === nr);
  if (l && !k) return {k: "", t: "Je keuze wordt doorgegeven…"};
  if (!k || (l && l.id && k.id !== l.id)) return l ? {k: "", t: "Je keuze wordt doorgegeven…"} : null;
  if (!k.status) return {k: "", t: "Je keuze wordt verwerkt door de pc…"};
  return {k: k.status === "verwerkt" ? "goed" : "fout", t: k.resultaat || k.status};
}


function fvraag(q) {
  const labels = (q.opties || []).map(o => o.label || "");
  if (/^W/.test(q.nr)) return "Mogen deze weekfacturen gemaakt en naar de klanten gemaild worden?";
  if (/^S/.test(q.nr)) return /VUmc/i.test(q.titel || "") ? "Mag deze VUmc-weekfactuur gemaakt en verstuurd worden?" : "Mag deze order gefactureerd worden?";
  if (labels.some(l => /^Nieuwe klant/.test(l))) return "Bij welke klant in Exact hoort deze order? Kies het juiste klantnummer.";
  return "";
}
function fknop(o, q) {
  const l = o.label || "";
  if (/^Klaarzetten voor Claude/.test(l)) return ["Ja, factureren", "Claude maakt de factuur in SnelStart (datum = leverdag), controleert de regels en mailt hem naar de klant."];
  if (/^Maak en verstuur/.test(l)) return [l, "Claude maakt deze facturen in Exact en mailt ze naar de klanten."];
  if (/^Verstuur/.test(l)) return [l, "Claude mailt deze facturen vanuit Exact naar de klanten."];
  if (/^Wacht op PO/.test(l)) return [l, "Nog niet factureren tot de klant een inkoopnummer (PO) stuurt."];
  if (/^Nog niet/.test(l)) return ["Nog niet", "Er gebeurt niets. De vraag komt later terug."];
  if (/^Later/.test(l)) return ["Later", "Je beslist later. De vraag blijft staan."];
  if (/^Niet factureren/.test(l)) return ["Niet factureren", "Deze order krijgt geen factuur, bijvoorbeeld een test, iets gratis of al betaald."];
  if (/^Nieuwe klant/.test(l)) return ["Nieuwe klant", "Er wordt een nieuwe klant in Exact aangemaakt met het factuuradres hierboven."];
  const m = l.match(/^(\d+)\s+(.*)$/);
  if (m) return [l, `De order wordt geboekt op klant ${m[1]} (${m[2]}) in Exact.`];
  return [l, ""];
}

function factuurKaart(q) {
  const c = bedrijf === "KM" ? "gI" : "gV";
  const oud = parseFloat(q.oud_uren) > 24;
  const u = fuitslag(q.nr);
  const bezig = u && !u.k;
  const f = fopen[q.nr] || {};
  const opties = q.opties || [];
  let form = "";
  if (f.zeker !== undefined) {
    const o = opties[f.zeker] || {};
    form = `<div class="form"><p>${oud ? `Deze vraag is ${Math.round(q.oud_uren)} uur oud. ` : ""}Zeker: ${esc(q.nr)} → ${esc(fknop(o, q)[0])}?${o.bevestig ? " Dit wordt echt uitgevoerd." : ""}</p>
      <div class="rij"><button class="ja" data-fa="zeker" data-nr="${esc(q.nr)}" data-i="${f.zeker}">Ja, zeker</button><button data-fa="sluit" data-nr="${esc(q.nr)}">Annuleren</button></div></div>`;
  } else if (f.eigen) {
    form = `<div class="form"><p>${q.vrij ? `Typ je antwoord voor ${esc(q.nr)}, bijvoorbeeld een PO-nummer of wat er anders moet. Dit telt als je antwoord.`
        : `Typ wat er anders moet bij ${esc(q.nr)}. Claude krijgt het door. De vraag blijft open tot hij het heeft opgepakt.`}</p>
      <textarea id="ft-${esc(q.nr)}" maxlength="2000" placeholder="Bijvoorbeeld: factuur op naam van ... / niet versturen, eerst bellen"></textarea>
      <div class="rij"><button data-fa="stuur-eigen" data-nr="${esc(q.nr)}">Doorgeven</button><button data-fa="sluit" data-nr="${esc(q.nr)}">Annuleren</button></div></div>`;
  }
  const knoppen = bezig ? "" : `<div class="fkeus">${opties.map((o, i) => { const [t, u] = fknop(o, q);
      return `<div class="fk"><button class="${o.bevestig ? "ja" : ""}" data-fa="kies" data-nr="${esc(q.nr)}" data-i="${i}">${esc(t)}</button><span>${esc(u)}</span></div>`; }).join("")}
    <div class="fk"><button data-fa="eigen" data-nr="${esc(q.nr)}">Iets anders…</button><span>Typ zelf wat er moet gebeuren.</span></div></div>`;
  return `<article class="${c}" id="f-${esc(q.nr)}">
    <div class="kop"><span class="lab">${esc(FB_NAAM[q.bedrijf] || "Facturatie")}</span><span class="nr">${esc(q.nr)}</span>
      <span class="klein">${q.versie ? esc(tijd(q.versie)) : ""}${oud ? " · " + Math.round(q.oud_uren) + " uur oud" : ""}</span>
      <span class="ond">${esc(q.titel)}</span></div>
    ${fvraag(q) ? `<div class="fvraag">${esc(fvraag(q))}</div>` : ""}
    ${q.tekst ? `<div class="blok"><div class="mail">${esc(q.tekst.replace(/\n\n?Claude zet hem in SnelStart[^\n]*(\n[^\n]*Twijfel[^\n]*)?/, "").replace(/Twijfel komt eerst terug als vraag\.\n?/, "").replace(/\(Eerder onderdeel van S\d+\.\)\n?/, "").trim())}</div></div>` : ""}
    ${opties.some(o => o.bevestig) ? `<div class="robot">Knoppen in kleur worden echt uitgevoerd (Exact of SnelStart). Je krijgt eerst nog een "Zeker?".</div>` : ""}
    ${u ? `<div class="uitslag ${u.k}">${esc(u.t)}</div>` : ""}
    ${knoppen}${bezig ? "" : form}
  </article>`;
}

function tekenFactuur(lijst) {
  if (!fbKlaar) {
    $("#lijst").innerHTML = `<p class="leeg">Het tabblad Facturatie is nog niet ingesteld in de database.</p>`;
    $("#fbmeld").innerHTML = ""; return;
  }
  const extra = fkeuzes.filter(k => !lijst.some(q => q.nr === k.nr) && flokaal[k.nr] && !k.status);
  $("#lijst").innerHTML = lijst.length
    ? `<section class="box ${bedrijf === "KM" ? "gI" : "gV"}"><h2><span>${esc(FB_NAAM[FB_BEDRIJF[bedrijf]])}</span><span class="adres">vragen van de facturatie-bot</span><span class="n">${lijst.length}</span></h2>${lijst.map(factuurKaart).join("")}</section>`
    : `<p class="leeg klaar">Geen open factuurvragen${extra.length ? "; je laatste keuze wordt nog verwerkt" : ""}.</p>`;
  const recent = fkeuzes.filter(k => k.status).slice(0, 15);
  const meld = fmeld.filter(m => !m.bedrijf || m.bedrijf === FB_BEDRIJF[bedrijf]).slice(0, 15);
  $("#fbmeld").innerHTML = `
    ${recent.length ? `<details class="af"><summary>Laatste keuzes</summary>${recent.map(k => `<div class="afrij ${k.status === "verwerkt" ? "gV" : "gA"}"><b>${esc(k.nr)}</b>${esc(k.resultaat || k.status)}<div class="klein">${esc(tijd(k.verwerkt_om || k.om))}</div></div>`).join("")}</details>` : ""}
    ${meld.length ? `<details class="af"><summary>Meldingen</summary>${meld.map(m => `<div class="afrij"><b>${esc(m.titel)}</b><div class="klein">${esc(tijd(m.om))}</div>${m.tekst ? `<details><summary>Lezen</summary><div class="antw">${esc(m.tekst)}</div></details>` : ""}</div>`).join("")}</details>` : ""}`;
}

async function fstuur(nr, i, tekst, zeker) {
  const q = fvragen.find(x => x.nr === nr);
  if (!q || !sb) return;
  flokaal[nr] = {id: null};
  delete fopen[nr];
  teken();
  const {data, error} = await sb.from("factuurkeuzes")
    .insert({nr, keuze: i, tekst: tekst || "", versie: q.versie || "", zeker: !!zeker}).select("id").single();
  if (error) {
    flokaal[nr].fout = /JWT|session|auth/i.test(error.message || "")
      ? "Je bent uitgelogd. Log opnieuw in en probeer het nog eens."
      : "Doorgeven lukte niet: " + (error.message || "onbekende fout");
  } else { flokaal[nr].id = data.id; laad(); }
  teken();
}

function ouitslag(sleutel) {
  const l = olokaal[sleutel];
  if (!l) return null;
  if (l.fout) return {k: "fout", t: l.fout};
  const o = opdrachten.find(x => x.id === l.id);
  if (!o) return {k: "", t: "Wordt doorgegeven…"};
  if (!o.status) return {k: "", t: "Wordt verwerkt door de pc…"};
  return {k: o.status === "verwerkt" ? "goed" : "fout", t: o.resultaat || o.status};
}
async function ostuur(sleutel, soort, nr, tekst) {
  if (!sb) return;
  olokaal[sleutel] = {id: null};
  delete oopen[sleutel];
  teken();
  const {data, error} = await sb.from("opdrachten").insert({soort, nr: nr || "", tekst: tekst || ""}).select("id").single();
  if (error) olokaal[sleutel].fout = /JWT|session|auth/i.test(error.message || "")
      ? "Je bent uitgelogd. Log opnieuw in en probeer het nog eens." : "Doorgeven lukte niet: " + (error.message || "onbekende fout");
  else { olokaal[sleutel].id = data.id; laad(); }
  teken();
}
const DAGEN = iso => { const d = (Date.now() - new Date(iso)) / 864e5; return isNaN(d) ? "" : d < 1 ? "vandaag" : Math.floor(d) + (Math.floor(d) === 1 ? " dag" : " dagen"); };
const SOORT = {financieel: "Financieel", taak: "Taak", mailbestelling: "Bestelmail", besluit: "Besluit"};
function actieKaart(a) {
  const c = a.kanaal === "admin" ? (bedrijf === "KM" ? "gK" : "gA") : (bedrijf === "KM" ? "gI" : "gV");
  const u = ouitslag(a.nr), bezig = u && !u.k, f = oopen[a.nr];
  const wacht = a.status === "wacht_akkoord";
  let form = "";
  if (f === "klaar") form = `<div class="form"><p>${esc(a.nr)} afvinken als klaar?</p><div class="rij"><button class="ja" data-oa="bev-klaar" data-nr="${esc(a.nr)}">Ja, klaar</button><button data-oa="sluit" data-nr="${esc(a.nr)}">Terug</button></div></div>`;
  if (f === "akkoord") form = `<div class="form"><p>Akkoord: Claude voert ${esc(a.nr)} uit${a.soort === "financieel" ? " (financieel)" : ""}?</p><div class="rij"><button class="ja" data-oa="bev-akkoord" data-nr="${esc(a.nr)}">Ja, uitvoeren</button><button data-oa="sluit" data-nr="${esc(a.nr)}">Terug</button></div></div>`;
  if (f === "nee") form = `<div class="form"><p>${esc(a.nr)} niet uitvoeren?</p><div class="rij"><button class="nee" data-oa="bev-nee" data-nr="${esc(a.nr)}">Ja, niet uitvoeren</button><button data-oa="sluit" data-nr="${esc(a.nr)}">Terug</button></div></div>`;
  const knoppen = bezig ? "" : wacht
    ? `<div class="knoppen"><button class="ja" data-oa="akkoord" data-nr="${esc(a.nr)}">Akkoord</button><button class="nee" data-oa="nee" data-nr="${esc(a.nr)}">Niet doen</button></div>`
    : `<div class="knoppen"><button class="ja" data-oa="klaar" data-nr="${esc(a.nr)}">Klaar</button><button class="nee" data-oa="nee" data-nr="${esc(a.nr)}">Vervalt</button></div>`;
  return `<article class="${c}"><div class="kop"><span class="lab">${esc(SOORT[a.soort] || a.soort || "Actie")}${a.kanaal === "admin" ? " · admin" : ""}</span><span class="nr">${esc(a.nr)}</span>
      <span class="klein">${esc(DAGEN(a.aangemaakt))}${a.door === "claude" ? " · Claude doet dit" : ""}${a.mailbox ? " · " + esc(a.mailbox) : ""}</span></div>
    <div class="blok"><div class="antw">${esc(a.tekst)}</div></div>
    ${wacht ? `<div class="letop">Wacht op jouw akkoord.</div>` : ""}
    ${u ? `<div class="uitslag ${u.k}">${esc(u.t)}</div>` : ""}${knoppen}${bezig ? "" : form}</article>`;
}
function tekenActies(lijst) {
  $("#fbmeld").innerHTML = "";
  if (!abKlaar) { $("#lijst").innerHTML = `<p class="leeg">Actiepunten zijn nog niet ingesteld in de database.</p>`; return; }
  const srt = (x, y) => (y.status === "wacht_akkoord") - (x.status === "wacht_akkoord") || parseInt(y.nr.slice(1)) - parseInt(x.nr.slice(1));
  const groep = (titel, sub, c, rij) => rij.length ? `<section class="box ${c}"><h2><span>${titel}</span><span class="adres">${sub}</span><span class="n">${rij.length}</span></h2>${rij.sort(srt).map(actieKaart).join("")}</section>` : "";
  const km = bedrijf === "KM";
  $("#lijst").innerHTML = lijst.length
    ? groep("Bestellingen", "actiepunten", km ? "gI" : "gV", lijst.filter(a => a.kanaal !== "admin"))
      + groep("Administratie", "actiepunten", km ? "gK" : "gA", lijst.filter(a => a.kanaal === "admin"))
    : `<p class="leeg klaar">Geen open actiepunten.</p>`;
  const klaar = acties.filter(a => (a.status === "klaar" || a.status === "afgewezen") && vanBedrijf(a.mailbox));
  if (klaar.length) $("#fbmeld").innerHTML = `<details class="af"><summary>Afgerond, laatste dagen</summary>${klaar.map(a =>
    `<div class="afrij ${a.status === "klaar" ? "gV" : "gA"}"><b>${esc(a.nr)}</b>${esc(a.tekst)}<div class="klein">${a.status === "klaar" ? "klaar" : "niet uitgevoerd"}${a.uitkomst ? " · " + esc(a.uitkomst) : ""}</div></div>`).join("")}</details>`;
}
function tekenMeld() {
  $("#fbmeld").innerHTML = "";
  if (!abKlaar) { $("#lijst").innerHTML = `<p class="leeg">Meldingen zijn nog niet ingesteld in de database.</p>`; return; }
  const aan = status.automatisch !== "uit";
  const u = ouitslag("auto"), bezig = u && !u.k;
  const auto = `<article class="${aan ? "gV" : "gA"}"><div class="kop"><span class="lab">Automatisch bevestigen</span>
      <span class="ond">Staat ${aan ? "AAN" : "UIT"}</span></div>
    <div class="blok klein">${aan ? "Zekere bestellingen voor bestelling@ en info@ worden zonder voorstel bevestigd. Twijfel komt gewoon als voorstel." : "Alle bestellingen komen als voorstel. Niets gaat automatisch."}</div>
    ${u ? `<div class="uitslag ${u.k}">${esc(u.t)}</div>` : ""}
    ${bezig ? "" : `<div class="knoppen"><button class="${aan ? "nee" : "ja"}" data-oa="${aan ? "auto_uit" : "auto_aan"}">${aan ? "Uitzetten" : "Aanzetten"}</button></div>`}</article>`;
  const uo = ouitslag("opm");
  const opm = `<article><div class="kop"><span class="lab">Opmerking voor Claude</span></div>
    <div class="form" style="margin-top:8px"><p>Iets wat Claude moet weten of doen, zonder voorstelnummer.</p><textarea id="opm" maxlength="2000"></textarea>
    <div class="rij"><button data-oa="opm">Doorgeven</button></div></div>${uo ? `<div class="uitslag ${uo.k}">${esc(uo.t)}</div>` : ""}</article>`;
  const ICON = {verzonden: "✓", "auto-verzonden": "◆", fout: "!", "auto-fout": "!", overgeslagen: "–", "auto-overgeslagen": "–"};
  const lijst = berichten.filter(b => vanBedrijf(b.mailbox));
  const regels = lijst.map(b => `<div class="afrij ${/fout/.test(b.soort) ? "gA" : /auto/.test(b.soort) ? "gI" : "gV"}">
      <b>${esc(ICON[b.soort] || "•")} ${esc(b.titel)}</b><div class="klein">${esc(tijd(b.om))}${b.kanaal ? " · " + esc(b.kanaal) : ""}</div>
      ${b.tekst && b.tekst.trim() !== b.titel ? `<details><summary>Lezen</summary><div class="antw">${esc(b.tekst)}</div></details>` : ""}</div>`).join("");
  $("#lijst").innerHTML = auto + opm + `<section class="box"><h2><span>Meldingen</span><span class="adres">laatste 3 dagen</span><span class="n">${lijst.length}</span></h2>${regels || `<p class="klein">Nog geen meldingen.</p>`}</section>`;
}

function teken() {
  document.documentElement.dataset.bedrijf = bedrijf || "";
  if (!bedrijf) delete document.documentElement.dataset.bedrijf;
  const openLijst = voorstellen.filter(v => v.status !== "afgehandeld");
  $("#wissel").hidden = !bedrijf;
  $("#nav").hidden = !bedrijf;
  $("#afblok").hidden = !bedrijf;
  if (!bedrijf) {
    $("#fbmeld").innerHTML = "";
    $("#lijst").innerHTML = `<div class="kies"><h2>Kies een bedrijf</h2>${Object.keys(BEDRIJF).map(b => {
      const n = openLijst.filter(v => BEDRIJF[b].groepen.includes(v.groep)).length;
      return `<button class="bedrijf ${BEDRIJF[b].c}" data-bedrijf="${b}">${logo(b)}<span class="tel">${n} open</span>
        <span class="klein">${BEDRIJF[b].groepen.map(g => esc(NAAM[g].split(" · ")[1])).join(" en ")}</span></button>`;
    }).join("")}</div>`;
    return;
  }
  const mijn = BEDRIJF[bedrijf].groepen;
  if (tab !== "alles" && !mijn.includes(tab)) tab = "alles";
  $("#wissel").innerHTML = `${logo(bedrijf)}<span class="wis">Wissel</span>`;
  const fMijn = fvragen.filter(q => q.bedrijf === FB_BEDRIJF[bedrijf]);
  const nMail = openLijst.filter(v => mijn.includes(v.groep)).length;
  const aMijn = acties.filter(a => (a.status === "open" || a.status === "wacht_akkoord") && vanBedrijf(a.mailbox));
  const knop = (w, t, n) => `<button data-weergave="${w}" aria-pressed="${weergave === w}">${t}${n === null ? "" : `<span class="n">${n}</span>`}</button>`;
  const wissel = `<span class="weergave">${knop("mail", "Mail", nMail)}${knop("factuur", "Facturatie", fMijn.length)}${knop("acties", "Acties", aMijn.length)}${knop("meld", "Meldingen", null)}</span>`;
  $("#afblok").hidden = weergave !== "mail";
  if (weergave === "factuur") { $("#tabs").innerHTML = wissel; return tekenFactuur(fMijn); }
  if (weergave === "acties") { $("#tabs").innerHTML = wissel; return tekenActies(aMijn); }
  if (weergave === "meld") { $("#tabs").innerHTML = wissel; return tekenMeld(); }
  $("#tabs").innerHTML = wissel + GROEPEN.filter(g => g.k === "alles" || mijn.includes(g.k)).map(g => {
    const n = openLijst.filter(v => mijn.includes(v.groep) && (g.k === "alles" || v.groep === g.k)).length;
    const t = g.k === "alles" ? "Alles" : NAAM[g.k].split(" · ")[1];
    return `<button class="${g.c}" data-tab="${g.k}" aria-pressed="${tab === g.k}">${esc(t)}<span class="n">${n}</span></button>`;
  }).join("");
  $("#fbmeld").innerHTML = "";
  const zicht = openLijst.filter(v => mijn.includes(v.groep) && (tab === "alles" || v.groep === tab))
    .sort((a, b) => (b.versie || "").localeCompare(a.versie || ""));
  const sectie = g => {
    const rij = zicht.filter(v => v.groep === g.k);
    if (!rij.length) return "";
    return `<section class="box ${g.c}"><h2><span>${esc(NAAM[g.k])}</span><span class="adres">${esc(BOX[g.k])}</span><span class="n">${rij.length}</span></h2>${rij.map(kaart).join("")}</section>`;
  };
  $("#lijst").innerHTML = zicht.length ? GROEPEN.filter(g => mijn.includes(g.k) && (tab === "alles" || tab === g.k)).map(sectie).join("")
    : `<p class="leeg klaar">Niets om goed te keuren${tab === "alles" ? "" : " in deze mailbox"}.</p>`;
  const af = voorstellen.filter(v => v.status === "afgehandeld" && mijn.includes(v.groep) && (tab === "alles" || v.groep === tab));
  $("#af").innerHTML = af.length ? af.map(v => `<div class="afrij ${kleur(v.groep)}"><b>${esc(v.nr)}</b>${esc(v.onderwerp)}
      <div class="klein">${esc(v.status_tekst)}${v.status_om ? " · " + esc(tijd(v.status_om)) : ""}</div>
      ${v.tekst ? `<details><summary>Tekst</summary><div class="antw">${esc(v.tekst)}</div></details>` : ""}</div>`).join("")
    : `<p class="klein">Nog niets afgehandeld.</p>`;
}

async function stuur(nr, soort, tekst, zeker) {
  const v = voorstellen.find(x => x.nr === nr);
  if (!v || !sb) return;
  lokaal[nr] = {id: null, soort};
  delete open[nr];
  teken();
  const {data, error} = await sb.from("beslissingen")
    .insert({nr, soort, tekst: tekst || "", versie: v.versie || "", zeker: !!zeker}).select("id").single();
  if (error) {
    lokaal[nr].fout = /JWT|session|auth/i.test(error.message || "")
      ? "Je bent uitgelogd. Log opnieuw in en probeer het nog eens."
      : "Doorgeven lukte niet: " + (error.message || "onbekende fout");
  } else {
    lokaal[nr].id = data.id;
    laad();
  }
  teken();
}

document.addEventListener("click", ev => {
  const t = ev.target.closest("button");
  if (!t) return;
  if (t.dataset.tab) { tab = t.dataset.tab; bewaar(); teken(); scrollTo({top:0}); return; }
  if (t.dataset.bedrijf) { bedrijf = t.dataset.bedrijf; tab = "alles"; bewaar(); teken(); scrollTo({top:0}); return; }
  if (t.id === "wissel") { bedrijf = ""; bewaar(); teken(); scrollTo({top:0}); return; }
  if (t.dataset.weergave) { weergave = t.dataset.weergave; bewaar(); teken(); scrollTo({top:0}); return; }
  if (t.dataset.oa) {
    const oa = t.dataset.oa, nr = t.dataset.nr;
    if (oa === "auto_uit" || oa === "auto_aan") return ostuur("auto", oa, "", "");
    if (oa === "opm") { const w = ($("#opm")?.value || "").trim(); if (w.length < 2) return; return ostuur("opm", "opmerking", "", w); }
    if (olokaal[nr]?.fout) delete olokaal[nr];
    if (oa === "klaar" || oa === "akkoord" || oa === "nee") oopen[nr] = oa;
    else if (oa === "sluit") delete oopen[nr];
    else if (oa === "bev-klaar") return ostuur(nr, "klaar", nr);
    else if (oa === "bev-akkoord") return ostuur(nr, "akkoord", nr);
    else if (oa === "bev-nee") return ostuur(nr, "afgewezen", nr);
    teken(); return;
  }
  if (t.dataset.fa) {
    const nr = t.dataset.nr, i = parseInt(t.dataset.i, 10), q = fvragen.find(x => x.nr === nr);
    if (!q) return;
    const fa = t.dataset.fa;
    if (flokaal[nr]?.fout) delete flokaal[nr];
    if (fa === "kies") {
      const o = (q.opties || [])[i];
      if (!o) return;
      if (o.bevestig || parseFloat(q.oud_uren) > 24) fopen[nr] = {zeker: i}; else return fstuur(nr, i, "", false);
    } else if (fa === "zeker") return fstuur(nr, i, "", true);
    else if (fa === "eigen") fopen[nr] = {eigen: true};
    else if (fa === "stuur-eigen") {
      const w = (document.getElementById("ft-" + nr)?.value || "").trim();
      if (w.length < 2) return;
      return fstuur(nr, -1, w, true);
    } else if (fa === "sluit") delete fopen[nr];
    teken(); return;
  }
  const nr = t.dataset.nr, a = t.dataset.a;
  if (!a) return;
  const v = voorstellen.find(x => x.nr === nr);
  
  if (!v) return;
  const waarde = () => (document.getElementById("t-" + nr)?.value || "").trim();
  if (a === "mail") volledig[nr] = !volledig[nr];
  else if (a === "sluit") delete open[nr];
  else if (a === "akkoord") { if (parseFloat(v.oud_uren) > 24) open[nr] = "oud"; else return stuur(nr, "akkoord"); }
  else if (a === "bevestig-akkoord") return stuur(nr, "akkoord", "", true);
  else if (a === "nee" || a === "aanpassen" || a === "tekst" || a === "samen" || a === "meer") open[nr] = a;
  else if (a === "bevestig-nee") return stuur(nr, "nee");
  else if (a === "stuur-aanpassing") { if (waarde().length < 3) return; return stuur(nr, "aanpassing", waarde()); }
  else if (a === "stuur-tekst") { if (waarde().length < 10) return; return stuur(nr, "tekst", waarde()); }
  else if (a === "stuur-samen") return stuur(nr, "samenvoegen", document.getElementById("s-" + nr)?.value || "");
  if (lokaal[nr]?.fout && a !== "mail") delete lokaal[nr];
  teken();
});


// ---------------------------------------------------------------- inloggen (Supabase, met code-app)
const C = window.MV_CONFIG || {};
function scherm(html) { $("#inlog").innerHTML = html; $("#app").hidden = true; $("#uit").hidden = !html.includes("data-uit"); $("#ververs").hidden = true; $("#wissel").hidden = true; }
function inlogScherm(fout) {
  scherm(`<form class="inlog" id="f-inlog"><h2>Inloggen</h2><p>Alleen voor de eigenaar.</p>
    <label for="e">E-mailadres</label><input id="e" type="email" autocomplete="username" required>
    <label for="w">Wachtwoord</label><input id="w" type="password" autocomplete="current-password" required>
    <button type="submit">Inloggen</button>${fout ? `<p class="fout">${esc(fout)}</p>` : ""}</form>`);
  $("#e").focus();
}
function codeScherm(fout) {
  scherm(`<form class="inlog" id="f-code" data-uit><h2>Code</h2><p>Vul de 6 cijfers uit je code-app in.</p>
    <label for="c">Code</label><input id="c" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required>
    <button type="submit">Bevestigen</button>${fout ? `<p class="fout">${esc(fout)}</p>` : ""}</form>`);
  $("#c").focus();
}
let nieuwFactor = null;
function koppelScherm(qr, geheim, fout) {
  scherm(`<form class="inlog" id="f-koppel" data-uit><h2>Code-app koppelen</h2>
    <p>Eenmalig. Scan dit met een code-app (bijvoorbeeld Google Authenticator of Microsoft Authenticator) en vul de code in.</p>
    <img class="qr" alt="QR-code voor de code-app" src="${esc(qr)}">
    <p>Lukt scannen niet? Voer deze sleutel in de app in:</p><code>${esc(geheim)}</code>
    <label for="c">Code uit de app</label><input id="c" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required>
    <button type="submit">Koppelen</button>${fout ? `<p class="fout">${esc(fout)}</p>` : ""}</form>`);
}

let nieuwWw = false;
function wachtwoordScherm(fout) {
  scherm(`<form class="inlog" id="f-ww"><h2>Kies je wachtwoord</h2>
    <p>Welkom. Kies een wachtwoord van minstens 10 tekens. Daarna koppel je eenmalig de code-app.</p>
    <label for="w1">Nieuw wachtwoord</label><input id="w1" type="password" autocomplete="new-password" minlength="10" required>
    <label for="w2">Nog een keer</label><input id="w2" type="password" autocomplete="new-password" minlength="10" required>
    <button type="submit">Opslaan</button>${fout ? `<p class="fout">${esc(fout)}</p>` : ""}</form>`);
}

async function verder() {
  const {data: s} = await sb.auth.getSession();
  if (!s.session) return inlogScherm(nieuwWw ? "Deze uitnodigingslink is verlopen of al gebruikt. Vraag een nieuwe aan." : undefined);
  if (nieuwWw) return wachtwoordScherm();
  const {data: aal, error} = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error) return inlogScherm("Inloggen lukte niet: " + error.message);
  if (aal.currentLevel === "aal2") return start();
  const {data: f} = await sb.auth.mfa.listFactors();
  const totp = (f?.totp || []).filter(x => x.status === "verified");
  if (totp.length) return codeScherm();
  // Nog geen code-app: eerst oude, niet afgemaakte koppelingen opruimen, dan een nieuwe maken.
  for (const x of (f?.all || []).filter(x => x.status !== "verified")) await sb.auth.mfa.unenroll({factorId: x.id});
  const {data: e, error: fe} = await sb.auth.mfa.enroll({factorType: "totp", friendlyName: "Telefoon " + new Date().toLocaleDateString("nl-NL")});
  if (fe) return inlogScherm("Code-app koppelen lukte niet: " + fe.message);
  nieuwFactor = e.id;
  koppelScherm(e.totp.qr_code, e.totp.secret);
}

document.addEventListener("submit", async ev => {
  ev.preventDefault();
  const f = ev.target, knop = f.querySelector("button"); knop.disabled = true;
  try {
    if (f.id === "f-inlog") {
      const {error} = await sb.auth.signInWithPassword({email: $("#e").value.trim(), password: $("#w").value});
      if (error) return inlogScherm("E-mailadres of wachtwoord klopt niet.");
      return verder();
    }
    if (f.id === "f-ww") {
      const a = $("#w1").value, b = $("#w2").value;
      if (a !== b) return wachtwoordScherm("De twee wachtwoorden zijn niet hetzelfde.");
      const {error} = await sb.auth.updateUser({password: a});
      if (error) return wachtwoordScherm("Opslaan lukte niet: " + error.message);
      nieuwWw = false; history.replaceState(null, "", location.pathname);
      return verder();
    }
    const code = $("#c").value.trim();
    if (f.id === "f-koppel") {
      const {error} = await sb.auth.mfa.challengeAndVerify({factorId: nieuwFactor, code});
      if (error) { knop.disabled = false; f.querySelector(".fout")?.remove(); f.insertAdjacentHTML("beforeend", `<p class="fout">Code klopt niet, probeer de volgende.</p>`); return; }
      return verder();
    }
    if (f.id === "f-code") {
      const {data: fl} = await sb.auth.mfa.listFactors();
      const id = (fl?.totp || []).find(x => x.status === "verified")?.id;
      const {error} = await sb.auth.mfa.challengeAndVerify({factorId: id, code});
      if (error) return codeScherm("Code klopt niet. Wacht op de volgende code en probeer opnieuw.");
      return verder();
    }
  } finally { knop.disabled = false; }
});

$("#uit").addEventListener("click", async () => { clearInterval(timer); await sb.auth.signOut(); inlogScherm(); });

async function laad() {
  const [v, b, s, fv, fk, fm, ap, be, op] = await Promise.all([
    sb.from("voorstellen").select("*"),
    sb.from("beslissingen").select("id,nr,status,resultaat,om").order("om", {ascending: false}).limit(200),
    sb.from("status").select("sleutel,waarde"),
    sb.from("factuurvragen").select("*").order("nr"),
    sb.from("factuurkeuzes").select("id,nr,status,resultaat,om,verwerkt_om").order("om", {ascending: false}).limit(100),
    sb.from("factuurmeldingen").select("*").order("om", {ascending: false}).limit(30),
    sb.from("actiepunten").select("*"),
    sb.from("berichten").select("*").order("om", {ascending: false}).limit(60),
    sb.from("opdrachten").select("id,soort,nr,status,resultaat,om").order("om", {ascending: false}).limit(100)
  ]);
  fbKlaar = !(fv.error || fk.error || fm.error);
  abKlaar = !(ap.error || be.error || op.error);
  if (abKlaar) { acties = ap.data || []; berichten = be.data || []; opdrachten = op.data || []; }
  if (fbKlaar) { fvragen = fv.data || []; fkeuzes = fk.data || []; fmeld = fm.data || []; }
  const fout = v.error || b.error || s.error;
  if (fout) {
    if (/JWT|expired|aal/i.test(fout.message || "")) return verder();
    melding("Even geen verbinding. De pagina probeert het vanzelf opnieuw.", false);
    return;
  }
  melding("");
  voorstellen = (v.data || []).map(x => ({...x, alleen_tonen: x.alleen_tonen ? "ja" : ""}));
  beslissingen = b.data || [];
  status = Object.fromEntries((s.data || []).map(x => [x.sleutel, x.waarde]));
  if (!voorstellen.length && !status.laatste_ronde) melding("Nog geen voorstellen. Kom je hier net? Dan staat je account misschien nog niet op de toegangslijst van de pc.", false);
  teken(); toonStatus();
}
function start() {
  $("#inlog").innerHTML = ""; $("#app").hidden = false; $("#uit").hidden = false; $("#ververs").hidden = false;
  laad();
  clearInterval(timer); timer = setInterval(() => { if (!document.hidden) laad(); }, 20000);
}
document.addEventListener("visibilitychange", () => { if (!document.hidden && !$("#app").hidden) laad(); });
setInterval(() => { if (!$("#app").hidden) toonStatus(); }, 60000);
$("#ververs").addEventListener("click", async () => {
  const k = $("#ververs"); k.disabled = true; k.textContent = "Bezig…";
  try { await laad(); } finally { k.disabled = false; k.textContent = "Vernieuwen"; }
});

if (!window.supabase || !C.url || !C.key) {
  scherm(`<div class="inlog"><h2>Nog niet ingesteld</h2><p>De koppeling met Supabase ontbreekt (config.js).</p></div>`);
} else {
  nieuwWw = /type=(invite|recovery)/.test(location.hash);
  sb = window.supabase.createClient(C.url, C.key, {auth: {persistSession: true, autoRefreshToken: true, detectSessionInUrl: true}});
  verder();
}
}
