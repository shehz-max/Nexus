"use strict";
/* Listing Distribution Validator — client-side port of validate_listings.py.
   Synthetic demo only. Nothing is submitted anywhere. */

const REQUIRED = ["business_name","primary_category","address_line_1","city","state","postal_code","country","phone_e164","website_url","hours","latitude","longitude"];
const CATEGORY_MAP = {
  "Plumber":"Home Services > Plumbing","HVAC Contractor":"Home Services > Heating & Air Conditioning",
  "Electrician":"Home Services > Electricians","Roofing Contractor":"Home Services > Roofing",
  "Dentist":"Health > Dentists","Bakery":"Food > Bakeries","Cafe":"Food > Coffee Shops",
  "Auto Repair":"Automotive > Auto Repair","Hair Salon":"Beauty > Hair Salons",
  "Law Firm":"Professional Services > Lawyers","Cleaning Service":"Home Services > Cleaning",
  "Landscaper":"Home Services > Landscaping","Pest Control":"Home Services > Pest Control",
  "Real Estate Agency":"Real Estate > Agencies","Gym":"Fitness > Gyms"
};
const PHONE_RE=/^\+[1-9]\d{7,14}$/, EMAIL_RE=/^[^@\s]+@[^@\s]+\.[^@\s]+$/,
      URL_RE=/^https:\/\/[^\s/$.?#].[^\s]*$/i, US_POSTAL_RE=/^\d{5}(-\d{4})?$/,
      HOURS_RE=/\b([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d\b/;
const norm = t => String(t||"").toLowerCase().replace(/[^a-z0-9]/g,"");
const val = (r,f) => String(r[f]||"").trim();

function parseCSV(text){
  const rows=[]; let row=[], field="", inQ=false;
  text = text.replace(/^\uFEFF/,"");
  for(let i=0;i<text.length;i++){
    const c=text[i], n=text[i+1];
    if(inQ){
      if(c==='"' && n==='"'){ field+='"'; i++; }
      else if(c==='"'){ inQ=false; }
      else field+=c;
    } else if(c==='"'){ inQ=true; }
    else if(c===","){ row.push(field); field=""; }
    else if(c==="\n" || c==="\r"){
      if(c==="\r" && n==="\n") i++;
      row.push(field); field="";
      if(row.some(x=>x.trim()!=="")) rows.push(row);
      row=[];
    } else field+=c;
  }
  row.push(field);
  if(row.some(x=>x.trim()!=="")) rows.push(row);
  if(!rows.length) return {headers:[], records:[]};
  const headers=rows[0].map(h=>h.trim());
  const records=rows.slice(1).map(cells=>{
    const o={}; headers.forEach((h,i)=>o[h]=(cells[i]||"").trim()); return o;
  });
  return {headers, records};
}

function toCSV(headers, records){
  const esc=v=>{ v=String(v??""); return /[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v; };
  return [headers.join(","), ...records.map(r=>headers.map(h=>esc(r[h])).join(","))].join("\n")+"\n";
}

function validate(rows){
  const count=fn=>{ const m=new Map(); rows.forEach(r=>{const k=fn(r); m.set(k,(m.get(k)||0)+1);}); return m; };
  const nameKeys=count(r=>norm(r.business_name)+norm(r.postal_code));
  const phoneKeys=count(r=>norm(r.phone_e164));
  const addrKeys=count(r=>norm(r.address_line_1)+norm(r.postal_code));
  return rows.map((r,i)=>{
    const errors=[];
    REQUIRED.forEach(f=>{ if(!val(r,f)) errors.push("missing "+f); });
    if(val(r,"phone_e164") && !PHONE_RE.test(val(r,"phone_e164"))) errors.push("phone not E.164 (e.g. +15550100101)");
    if(val(r,"email") && !EMAIL_RE.test(val(r,"email"))) errors.push("email format invalid");
    ["website_url","logo_url","cover_image_url"].forEach(f=>{
      if(val(r,f) && !URL_RE.test(val(r,f))) errors.push(f+" must be a valid https URL");
    });
    if(["US","USA"].includes(val(r,"country").toUpperCase()) && val(r,"postal_code") && !US_POSTAL_RE.test(val(r,"postal_code")))
      errors.push("US postal code invalid");
    if(val(r,"hours") && !HOURS_RE.test(val(r,"hours"))) errors.push("hours must contain HH:MM-HH:MM ranges");
    const lat=Number(val(r,"latitude")), lng=Number(val(r,"longitude"));
    if(val(r,"latitude")==="" || Number.isNaN(lat)) errors.push("latitude not numeric");
    else if(lat<-90||lat>90) errors.push("latitude out of range");
    if(val(r,"longitude")==="" || Number.isNaN(lng)) errors.push("longitude not numeric");
    else if(lng<-180||lng>180) errors.push("longitude out of range");
    if(val(r,"primary_category") && !(val(r,"primary_category") in CATEGORY_MAP))
      errors.push("category '"+val(r,"primary_category")+"' has no aggregator mapping");
    if(nameKeys.get(norm(r.business_name)+norm(r.postal_code))>1) errors.push("duplicate business_name + postal_code");
    if(phoneKeys.get(norm(r.phone_e164))>1) errors.push("duplicate phone number");
    if(addrKeys.get(norm(r.address_line_1)+norm(r.postal_code))>1) errors.push("duplicate address + postal_code");
    return {row:i+1, business_name:r.business_name||"", city:r.city||"",
      status:errors.length?"FAIL":"PASS",
      aggregator_category:CATEGORY_MAP[val(r,"primary_category")]||"",
      errors:errors.join("; ")};
  });
}

function brokenDataset(records){
  const pick=i=>({...records[i], demo_label:"DEMO BROKEN - DO NOT SUBMIT"});
  const a=pick(0); a.phone_e164="555-0100";                       // bad phone + duplicate of e
  const b=pick(1); b.city="";                                     // missing city
  const c=pick(2); c.primary_category="Wizard Services";          // unmapped category
  const d=pick(3); d.latitude="999";                              // latitude out of range
  const e=pick(0); e.phone_e164="+15550100999";                   // duplicate name/address of a
  return [a,b,c,d,e];
}

if (typeof module!=="undefined" && module.exports){
  module.exports={parseCSV,toCSV,validate,brokenDataset,CATEGORY_MAP,REQUIRED};
}

/* ---------------- Browser UI ---------------- */
if (typeof document!=="undefined"){
  const $=id=>document.getElementById(id);
  let currentHeaders=[], currentRecords=[], lastResults=[], demoCache=null;

  const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

  function setStatus(msg, kind){
    const el=$("status"); el.textContent=msg; el.className="status "+(kind||"");
  }
  function loadRecords(headers, records, label){
    currentHeaders=headers; currentRecords=records;
    $("datasetLabel").textContent=label+" · "+records.length+" rows · "+headers.length+" fields";
    runValidation();
  }
  async function loadDemo(){
    if(!demoCache){
      if(typeof window!=="undefined" && window.__DEMO_CSV__){
        demoCache=parseCSV(window.__DEMO_CSV__);
      } else {
        const res=await fetch("demo-listings.csv");
        if(!res.ok) throw new Error("demo CSV not found");
        demoCache=parseCSV(await res.text());
      }
    }
    return demoCache;
  }
  function runValidation(){
    if(!currentRecords.length){ setStatus("Load a dataset first.","warn"); return; }
    const t0=performance.now();
    lastResults=validate(currentRecords);
    const ms=Math.max(1,Math.round(performance.now()-t0));
    const pass=lastResults.filter(r=>r.status==="PASS").length;
    const fail=lastResults.length-pass;
    $("statRows").textContent=lastResults.length;
    $("statPass").textContent=pass;
    $("statFail").textContent=fail;
    $("statRate").textContent=Math.round(pass/lastResults.length*100)+"%";
    $("statTime").textContent=ms+" ms";
    renderTable($("filter").value);
    setStatus(fail===0
      ? "All "+pass+" rows passed. Dataset is submission-ready on data quality."
      : fail+" of "+lastResults.length+" rows failed. Fix the listed errors before any submission.",
      fail===0?"ok":"warn");
    $("downloadQa").disabled=false;
  }
  function renderTable(filter){
    const rows=lastResults.filter(r=>filter==="ALL"||r.status===filter);
    $("resultsBody").innerHTML=rows.map(r=>
      "<tr><td>"+r.row+"</td>"+
      '<td><span class="badge '+r.status.toLowerCase()+'">'+r.status+"</span></td>"+
      "<td>"+esc(r.business_name)+"</td><td>"+esc(r.city)+"</td>"+
      "<td>"+esc(r.aggregator_category||"—")+"</td>"+
      '<td class="errors">'+esc(r.errors||"—")+"</td></tr>").join("")
      || '<tr><td colspan="6" class="empty">No rows match this filter.</td></tr>';
  }
  function download(name, text, type){
    const a=document.createElement("a");
    a.href=URL.createObjectURL(new Blob([text],{type:type||"text/csv"}));
    a.download=name; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),2000);
  }

  document.addEventListener("DOMContentLoaded",()=>{
    $("loadClean").addEventListener("click",async()=>{
      try{ const d=await loadDemo(); loadRecords(d.headers,d.records,"Clean synthetic demo (25 locations)"); }
      catch(e){ setStatus("Could not load demo dataset: "+e.message,"warn"); }
    });
    $("loadBroken").addEventListener("click",async()=>{
      try{ const d=await loadDemo(); loadRecords(d.headers,brokenDataset(d.records),"Error-injection demo (5 deliberately broken rows)"); }
      catch(e){ setStatus("Could not load demo dataset: "+e.message,"warn"); }
    });
    $("upload").addEventListener("change",e=>{
      const f=e.target.files[0]; if(!f) return;
      f.text().then(t=>{ const d=parseCSV(t);
        if(!d.records.length){ setStatus("That file has no data rows.","warn"); return; }
        loadRecords(d.headers,d.records,"Uploaded: "+f.name);
      });
    });
    $("pasteBtn").addEventListener("click",()=>{
      const d=parseCSV($("paste").value);
      if(!d.records.length){ setStatus("Paste CSV with a header row first.","warn"); return; }
      loadRecords(d.headers,d.records,"Pasted CSV");
    });
    $("filter").addEventListener("change",e=>renderTable(e.target.value));
    $("downloadQa").addEventListener("click",()=>{
      if(!lastResults.length) return;
      download("listing-qa-report.csv",
        toCSV(["row","business_name","city","status","aggregator_category","errors"],lastResults));
    });
    $("downloadTemplate").addEventListener("click",async()=>{
      const d=await loadDemo();
      download("listing-template.csv", toCSV(d.headers, d.records.slice(0,2)));
    });
    $("loadClean").click();
  });
}
