  var t = function (s, p) { return window.RxI18n.t(s, p); };
  const meds = [];
  const $ = (id)=>document.getElementById(id);
  let generated = false;      // ¿hay una infografía generada en #output? (para regenerarla al cambiar de idioma)
  let cimaView = null;        // cómo repintar #cima_results (cambio de idioma en caliente)
  let imgView = null;         // ídem #cimaImgBody

  function escapeHtml(str){
    return (str||"").replace(/[&<>"']/g, (c)=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  }

  function sanitizeLines(text, max=8){
    return (text||"").split("\n").map(s=>s.trim().replace(/^[-•]\s*/, "")).filter(Boolean).slice(0, max);
  }

  function renderMedList(){
    const counterRow = $("count").closest(".counterRow");
    counterRow.setAttribute("translate", "no");
    counterRow.innerHTML = `<span class="badge">${t("💊 <span id=\"count\">{n}</span> medicamentos añadidos", {n: meds.length.toString()})}</span><span class="tiny">${t("Añada tantos como necesite para representar el tratamiento real.")}</span>`;
    if (!meds.length){
      $("medList").innerHTML = `<div class="emptyList">${t("Todavía no hay medicamentos añadidos. Complete los campos del tratamiento y pulse “Añadir medicamento”.")}</div>`;
      return;
    }
    $("medList").innerHTML = meds.map((m,i)=>{
      const src = m.cima?.nregistro ? `<div class="medListMeta">${t("<b>Fuente:</b> CIMA/AEMPS · nregistro {n}", {n: escapeHtml(m.cima.nregistro)})}</div>` : "";
      const notes = (m.warn||[]).length ? `<div class="medListMeta">${t("<b>Alertas:</b> {v}", {v: escapeHtml((m.warn||[]).slice(0,2).join(" · "))})}</div>` : "";
      return `
        <article class="medListCard">
          <div class="medListCardHeader">
            <div>
              <h3 class="medListTitle">${escapeHtml(m.name)}</h3>
              <div class="medListMeta">${t("<b>Cómo se toma:</b> {v}", {v: escapeHtml(m.dose || t("Pendiente de completar"))})}</div>
              ${m.indication ? `<div class="medListMeta">${t("<b>Para qué:</b> {v}", {v: escapeHtml(m.indication)})}</div>` : ""}
              ${notes}${src}
              <div class="medListActions">
                <button class="miniBtn" type="button" data-action="edit" data-index="${i}">${t("Editar")}</button>
                <button class="miniBtn danger" type="button" data-action="delete" data-index="${i}">${t("Eliminar")}</button>
              </div>
            </div>
            <span class="medListIndex">${i+1}</span>
          </div>
        </article>`;
    }).join("");
    [...$("medList").querySelectorAll("button[data-action]")].forEach((button)=>{
      button.addEventListener("click", ()=>{
        const index = Number(button.getAttribute("data-index"));
        const action = button.getAttribute("data-action");
        if (action === "edit") editMedication(index);
        if (action === "delete") deleteMedication(index);
      });
    });
  }

  function editMedication(index){
    const med = meds[index];
    if (!med) return;
    $("m_name").value = med.name || "";
    $("m_ind").value = med.indication || "";
    $("m_dose").value = med.dose || "";
    $("m_benefit").value = med.benefit || "";
    $("m_ae").value = (med.ae || []).map(x=>`- ${x}`).join("\n");
    $("m_warn").value = (med.warn || []).map(x=>`- ${x}`).join("\n");
    $("m_notes").value = (med.notes || []).map(x=>`- ${x}`).join("\n");
    if (med.cima?.nregistro){
      window.__lastCima = { nregistro: med.cima.nregistro, nombre: med.name || "", url_cima: med.cima.url };
    } else {
      window.__lastCima = null;
    }
    meds.splice(index, 1);
    renderMedList();
    hideCimaImgPanel();
    $("m_name").scrollIntoView({behavior:"smooth", block:"center"});
    $("m_name").focus();
  }

  function deleteMedication(index){
    if (index < 0 || index >= meds.length) return;
    meds.splice(index, 1);
    renderMedList();
    if (!meds.length){
      $("outputWrap").style.display = "none";
      $("print").disabled = true;
      generated = false;
    }
  }

  function resetMedInputs(){
    ["m_name","m_ind","m_dose","m_benefit","m_ae","m_warn","m_notes"].forEach(id=>$(id).value="");
    $("m_name").focus();
  }

  function addMedication(obj){
    meds.push(obj);
    renderMedList();
  }

  function computeTags(){
    const course = $("course").value;
    const lit = $("lit").value;
    const age = $("age").value;
    const ctx = $("ctx").value;
    const hasWarn = meds.some(m=>m.warn?.length);
    const hasNormal = meds.some(m=>m.ae?.length);
    const anyCima = meds.some(m=>m.cima?.nregistro);
    const LIT = { baja: t("Alfabetización: baja"), media: t("Alfabetización: media"), alta: t("Alfabetización: alta") };
    const AGE = { joven: t("Edad: joven"), adulto: t("Edad: adulto"), mayor: t("Edad: mayor") };
    const CTX = { general: t("Contexto: general"), laboral: t("Contexto: laboral"), cuidador: t("Contexto: cuidador"), jubilado: t("Contexto: jubilado") };
    const tags = [
      course==="cronico" ? {t:t("Proceso crónico"), cls:"ok"} : {t:t("Proceso agudo"), cls:"ok"},
      {t: meds.length===1 ? t("{n} medicamento", {n: meds.length}) : t("{n} medicamentos", {n: meds.length}), cls:""},
      {t: LIT[lit] || t("Alfabetización: {v}", {v: lit}), cls:""},
      {t: AGE[age] || t("Edad: {v}", {v: age}), cls:""},
      {t: CTX[ctx] || t("Contexto: {v}", {v: ctx}), cls:""}
    ];
    if (hasWarn) tags.push({t:t("Señales de alarma"), cls:"danger"});
    if (hasNormal) tags.push({t:t("Efectos esperables"), cls:"warn"});
    if (anyCima) tags.push({t:t("CIMA/AEMPS"), cls:""});
    return tags;
  }

  function pickTopMessages(){
    const scored = meds.map(m=>{
      let s=0;
      if ((m.warn||[]).length) s+=5;
      if ((m.benefit||"").length>20) s+=2;
      if ((m.notes||[]).length) s+=1;
      return {m,s};
    }).sort((a,b)=>b.s-a.s);

    return scored.slice(0,3).map(x=>{
      const m=x.m;
      const w=(m.warn||[])[0];
      const b=(m.benefit||"");
      if (w) return t("Prioridad: <b>{name}</b> — vigilar: {w}", {name: escapeHtml(m.name), w: escapeHtml(w)});
      if (b) return t("Clave: <b>{name}</b> — {b}", {name: escapeHtml(m.name), b: escapeHtml(b)});
      return t("Clave: <b>{name}</b>", {name: escapeHtml(m.name)});
    });
  }

  function bullets(items, fallback){
    const values = items && items.length ? items : [fallback];
    return values.slice(0,6).map(x=>`<li>${escapeHtml(x)}</li>`).join("");
  }

  function buildOutput(){
    const course = $("course").value;
    const indication = $("indication").value.trim();
    const goals = sanitizeLines($("goals").value, 6);
    const eduGoal = $("edu_goal").value.trim();
    const pharmName = $("pharm_name").value.trim();
    const center = $("center").value.trim();
    const contact = $("contact").value.trim();
    const date = $("date").value.trim();

    const headerLines = [];
    if (indication) headerLines.push(t("<b>Indicación principal:</b> {v}", {v: escapeHtml(indication)}));
    if (goals.length) headerLines.push(t("<b>Objetivos en salud:</b> {v}", {v: goals.map(g=>escapeHtml(g)).join(" · ")}));
    if (eduGoal) headerLines.push(t("<b>Objetivo educativo:</b> {v}", {v: escapeHtml(eduGoal)}));
    if (!headerLines.length) headerLines.push(t("Información adaptada para facilitar el uso correcto del tratamiento."));

    const tags = computeTags();
    const topMsgs = pickTopMessages();

    const medCards = meds.map((m)=>{
      const notes = (m.notes||[]).slice(0,4);
      const cimaLine = m.cima?.nregistro
        ? `<li>${t("<b>Fuente:</b> <a href=\"{url}\" target=\"_blank\" rel=\"noopener\">CIMA/AEMPS</a> · nregistro {n}", {url: escapeHtml(m.cima.url), n: escapeHtml(m.cima.nregistro)})}</li>`
        : "";
      return `
        <article class="patientMedCard">
          <header class="patientMedHeader">
            <span class="iconBadge">💊</span>
            <div>
              <h4>${escapeHtml(m.name)}</h4>
              <p>${m.benefit ? escapeHtml(m.benefit) : t("Información revisada por el farmacéutico para este paciente.")}</p>
            </div>
          </header>
          <div class="patientMedBody">
            <section class="infoTile"><h5><span class="iconBadge">🎯</span>${t("Para qué sirve")}</h5><ul>${m.indication ? `<li>${escapeHtml(m.indication)}</li>` : `<li>${t("Según la indicación explicada por tu equipo sanitario.")}</li>`}${cimaLine}</ul></section>
            <section class="infoTile"><h5><span class="iconBadge">🕒</span>${t("Cómo tomarlo")}</h5><ul>${m.dose ? `<li>${escapeHtml(m.dose)}</li>` : `<li>${t("Según la pauta indicada por tu equipo sanitario.")}</li>`}${course==="cronico" ? `<li>${t("La regularidad es más importante que hacerlo perfecto.")}</li>` : `<li>${t("Completa la duración indicada aunque mejores.")}</li>`}</ul></section>
            <section class="infoTile normal"><h5><span class="iconBadge">🙂</span>${t("Qué puede ser normal notar")}</h5><ul>${bullets(m.ae, t("Si notas molestias leves al inicio, suele ser transitorio."))}</ul></section>
            <section class="infoTile warning"><h5><span class="iconBadge">🚨</span>${t("Cuándo debe avisar")}</h5><ul>${bullets(m.warn, t("Si aparece un síntoma intenso, persistente o preocupante, consulta."))}</ul></section>
            ${notes.length ? `<section class="infoTile precautions"><h5><span class="iconBadge">🛡️</span>${t("Precauciones relevantes")}</h5><ul>${notes.map(n=>`<li>${escapeHtml(n)}</li>`).join("")}</ul></section>` : ""}
          </div>
        </article>`;
    }).join("");

    const contactBlock = (pharmName || center || contact || date) ? `
      <div class="contactBlock">
        <b>${t("Tu referencia de contacto")}</b>
        ${pharmName ? `<div>${t("<b>Farmacéutico/a:</b> {v}", {v: escapeHtml(pharmName)})}</div>` : ""}
        ${center ? `<div>${t("<b>Centro/Servicio:</b> {v}", {v: escapeHtml(center)})}</div>` : ""}
        ${contact ? `<div>${t("<b>Contacto:</b> {v}", {v: escapeHtml(contact)})}</div>` : ""}
        ${date ? `<div>${t("<b>Fecha:</b> {v}", {v: escapeHtml(date)})}</div>` : ""}
      </div>` : "";

    const sourcesBlock = `
      <div class="sourcesBlock">
        <h4>${t("Fuentes y recursos fiables")}</h4>
        <ul>
          <li><a href="https://www.ema.europa.eu/" target="_blank" rel="noopener">${t("Agencia Europea del Medicamento (EMA)")}</a></li>
          <li><a href="https://www.aemps.gob.es/" target="_blank" rel="noopener">${t("Agencia Española de Medicamentos y Productos Sanitarios (AEMPS)")}</a></li>
          <li><a href="https://cima.aemps.es/" target="_blank" rel="noopener">${t("CIMA – Centro de Información online de Medicamentos (AEMPS)")}</a></li>
          <li><a href="https://www.sefh.es/" target="_blank" rel="noopener">${t("Sociedad Española de Farmacia Hospitalaria (SEFH)")}</a></li>
          <li><a href="https://www.sefh.es/escuela-de-pacientes.php" target="_blank" rel="noopener">${t("Escuela de Pacientes de la SEFH")}</a></li>
        </ul>
      </div>`;

    return `
      <div class="patientLead">
        <div>
          <h3>${t("Tu tratamiento, explicado de forma clara")}</h3>
          <p class="sub">${headerLines.join("<br>")}</p>
        </div>
        <div class="printOnly"><b>RxPlain</b><br>${t("Infografía revisable para paciente")}</div>
      </div>
      <div class="tags">${tags.slice(0,8).map(x=>`<span class="tag ${x.cls||""}">${escapeHtml(x.t)}</span>`).join("")}</div>
      <div class="priorityBox"><h4>${t("Mensajes prioritarios (máx. 3)")}</h4><ul>${topMsgs.length ? topMsgs.map(x=>`<li>${x}</li>`).join("") : `<li>${t("Integra el tratamiento en una rutina estable y pregunta si algo no queda claro.")}</li>`}</ul></div>
      <div class="medCards">${medCards}</div>
      ${contactBlock}
      ${sourcesBlock}
      <div class="authorBox">${t("<b>RxPlain ha sido creada por {autor} en febrero de 2026</b> como herramienta de apoyo para la traducción farmacoterapéutica y la educación sanitaria en el ámbito de la Farmacia Hospitalaria.<br><small>Su finalidad es facilitar una comunicación más clara, personalizada y útil con los pacientes. No sustituye el juicio clínico del farmacéutico ni la ficha técnica o prospecto. Uso orientado a farmacéuticos de hospital en España.</small>", {autor: window.RxI18n.pick("Ramón Morillo", "<span lang=\"es\">Ramón Morillo</span>")})}</div>
      <p class="foot">${t("RxPlain · Creada por {autor} · Febrero 2026 · Farmacia Hospitalaria · España · Material informativo adaptado al perfil indicado. No sustituye la consulta con profesionales sanitarios.", {autor: window.RxI18n.pick("Ramón Morillo", "<span lang=\"es\">Ramón Morillo</span>")})}</p>`;
  }

  function addCurrentMedication(){
    const name = $("m_name").value.trim();
    if (!name) { alert(t("Falta el nombre del medicamento.")); return; }
    const cima = window.__lastCima ? { ...window.__lastCima } : null;
    addMedication({
      name,
      indication: $("m_ind").value.trim(),
      dose: $("m_dose").value.trim(),
      benefit: $("m_benefit").value.trim(),
      ae: sanitizeLines($("m_ae").value, 8),
      warn: sanitizeLines($("m_warn").value, 8),
      notes: sanitizeLines($("m_notes").value, 6),
      cima: cima ? { nregistro: cima.nregistro, url: cima.url_cima } : null
    });
    window.__lastCima = null;
    setCima(()=>{ $("cima_results").innerHTML = `<div class="tiny">${t("Puede buscar otro medicamento en CIMA/AEMPS.")}</div>`; });
    hideCimaImgPanel();
    resetMedInputs();
  }

  function loadExampleData(){
    meds.length=0;
    addMedication({name:t("Atorvastatina"),indication:t("Reducir colesterol LDL y bajar el riesgo cardiovascular"),dose:t("1 vez al día, preferentemente por la noche, con o sin comida"),benefit:t("Ayuda a prevenir infarto e ictus a largo plazo"),ae:[t("Molestias digestivas leves al inicio"),t("Dolor muscular leve: coméntalo si aparece")],warn:[t("Dolor muscular intenso o debilidad marcada"),t("Ictericia u orina muy oscura")],notes:[t("Evitar pomelo en grandes cantidades"),t("Avisar si se añaden antibióticos nuevos")],cima:null});
    addMedication({name:t("Enalapril/Hidroclorotiazida"),indication:t("Controlar la presión arterial"),dose:t("1 vez al día por la mañana"),benefit:t("Reduce el riesgo de complicaciones por hipertensión"),ae:[t("Mareo al inicio: levántate despacio"),t("Aumento de la diuresis")],warn:[t("Hinchazón de cara/labios o dificultad para respirar"),t("Desmayo o mareo intenso persistente")],notes:[t("Hidratación adecuada"),t("Control analítico según indicación médica")],cima:null});
    addMedication({name:t("Metformina"),indication:t("Mejorar control de glucosa en diabetes tipo 2"),dose:t("Con comidas (desayuno y/o cena), según pauta"),benefit:t("Ayuda a controlar el azúcar y protege a largo plazo"),ae:[t("Náuseas o diarrea al inicio: suele mejorar")],warn:[t("Vómitos persistentes o gran debilidad"),t("Síntomas intensos tras deshidratación")],notes:[t("Tomarla con comida reduce molestias"),t("En pruebas con contraste, avisa al equipo sanitario")],cima:null});
    $("age").value="adulto"; $("course").value="cronico"; $("lit").value="media"; $("ctx").value="general";
    $("indication").value=t("Riesgo cardiovascular elevado");
    $("goals").value=[t("Controlar presión arterial y LDL"),t("Reducir riesgo de eventos cardiovasculares"),t("Facilitar adherencia y minimizar efectos adversos")].map(g=>"- "+g).join("\n");
    $("edu_goal").value=t("Integrar el tratamiento en 2 momentos del día y reconocer señales de alarma reales sin alarmismo.");
    renderMedList();
    setCima(()=>{ $("cima_results").innerHTML = `<div class="tiny">${t("Si quiere, pruebe a buscar en CIMA/AEMPS: escriba “atorv” o “metfor”.")}</div>`; });
    document.getElementById("patientProfile").scrollIntoView({behavior:"smooth", block:"start"});
  }

  $("addMed").addEventListener("click", addCurrentMedication);
  $("loadExample").addEventListener("click", loadExampleData);
  // Desde la portada, cargar el ejemplo lleva a la Infografía para verlo.
  $("loadExampleHero").addEventListener("click", ()=>{ if (window.RxTabs) window.RxTabs.show("infografia"); loadExampleData(); });

  $("generate").addEventListener("click", ()=>{
    if (meds.length===0){ alert(t("Añade al menos 1 medicamento.")); return; }
    $("output").innerHTML = buildOutput();
    generated = true;
    $("outputWrap").style.display = "block";
    $("print").disabled = false;
    $("outputWrap").scrollIntoView({behavior:"smooth", block:"start"});
  });

  $("print").addEventListener("click", ()=>{
    if (!$("output").innerHTML.trim()) return;
    window.print();
  });

  $("clearAll").addEventListener("click", ()=>{
    meds.length = 0;
    renderMedList();
    $("output").innerHTML = "";
    generated = false;
    $("outputWrap").style.display="none";
    $("print").disabled = true;
    resetMedInputs();
    $("cima_query").value = "";
    setCima(()=>{ $("cima_results").innerHTML = `<div class="tiny">${t("Escriba un nombre para buscar en CIMA/AEMPS (opcional).")}</div>`; });
    ["indication","goals","edu_goal","pharm_name","center","contact","date"].forEach(id=>$(id).value="");
    window.__lastCima = null;
    hideCimaImgPanel();
  });

  const CIMA_API_BASE = "https://cima.aemps.es/cima/rest";

  function debounce(fn, ms){
    let t; return (...args)=>{ clearTimeout(t); t=setTimeout(()=>fn(...args), ms); };
  }

  async function cimaSearchByName(q){
    const url = `${CIMA_API_BASE}/medicamentos?nombre=${encodeURIComponent(q)}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(t("No se pudo consultar CIMA"));
    return res.json();
  }

  async function cimaGetByNregistro(nregistro){
    const url = `${CIMA_API_BASE}/medicamento?nregistro=${encodeURIComponent(nregistro)}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(t("No se pudo obtener detalle del medicamento"));
    return res.json();
  }

  function clasificarFotosCima(fotos){
    if (!Array.isArray(fotos) || !fotos.length) return { formaFarmac: [], materialAs: [] };
    const formaFarmac = fotos.filter(f => f.tipo === "formafarmac");
    const materialAs  = fotos.filter(f => f.tipo === "materialas");
    return { formaFarmac, materialAs };
  }

  function setCima(fn){ cimaView = fn; fn(); }
  function setImg(fn){ imgView = fn; fn(); }
  function showCimaImgPanel(){ $("cimaImgPanel").style.display = "block"; }
  function hideCimaImgPanel(){ imgView = null; $("cimaImgPanel").style.display = "none"; $("cimaImgBody").innerHTML = ""; }

  function renderCimaFotos(fotos, nombre){
    const body = $("cimaImgBody");
    const { formaFarmac, materialAs } = clasificarFotosCima(fotos);
    if (!formaFarmac.length && !materialAs.length){
      body.innerHTML = `<div class="cimaImgPanel__msg">${t("CIMA no dispone de imágenes para este medicamento/presentación.")}</div>`;
      showCimaImgPanel();
      return;
    }
    let html = "";
    if (formaFarmac.length){
      html += `<div class="cimaImgPanel__group"><h3>${t("Forma farmacéutica")}</h3><div class="cimaImgPanel__grid">${formaFarmac.map(f => `<div class="cimaImgPanel__card" data-full="${escapeHtml(f.url || "")}"><img src="${escapeHtml(f.url || "")}" alt="${t("Forma farmacéutica – {v}", {v: escapeHtml(nombre)})}" loading="lazy" /></div>`).join("")}</div></div>`;
    }
    if (materialAs.length){
      html += `<div class="cimaImgPanel__group"><h3>${t("Material de acondicionamiento")}</h3><div class="cimaImgPanel__grid">${materialAs.map(f => `<div class="cimaImgPanel__card" data-full="${escapeHtml(f.url || "")}"><img src="${escapeHtml(f.url || "")}" alt="${t("Acondicionamiento – {v}", {v: escapeHtml(nombre)})}" loading="lazy" /></div>`).join("")}</div></div>`;
    }
    body.innerHTML = html;
    showCimaImgPanel();
    [...body.querySelectorAll(".cimaImgPanel__card")].forEach(card => {
      card.addEventListener("click", () => {
        const src = card.getAttribute("data-full");
        if (src) openCimaModal(src);
      });
    });
  }

  function openCimaModal(src){
    const modal = $("cimaModal");
    const img = $("cimaModalImg");
    img.src = src;
    modal.classList.add("open");
  }

  function closeCimaModal(){
    const modal = $("cimaModal");
    modal.classList.remove("open");
    $("cimaModalImg").src = "";
  }

  $("cimaModal").addEventListener("click", (e) => {
    if (e.target === $("cimaModal") || e.target === $("cimaModalClose")) closeCimaModal();
  });
  $("cimaModalClose").addEventListener("click", closeCimaModal);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeCimaModal(); });

  function renderCimaResults(items){
    const box = $("cima_results");
    if (!items || !items.length){
      setCima(()=>{ box.innerHTML = `<div class="tiny">${t("Sin resultados.")}</div>`; });
      hideCimaImgPanel();
      return;
    }
    setCima(()=>{ box.innerHTML = items.slice(0, 8).map((m)=>`
      <div class="resultItem" data-nregistro="${escapeHtml(m.nregistro||"")}">
        <div class="resultTitle">${m.nombre ? `<span lang="es">${escapeHtml(m.nombre)}</span>` : t("Medicamento")}</div>
        <div class="resultMeta">${t("nregistro: {n}", {n: escapeHtml(m.nregistro || "—")})}${m.pactivos ? ` · ${t("PA: {v}", {v: `<span lang="es">${escapeHtml(m.pactivos)}</span>`})}` : ""}</div>
      </div>`).join("");
    [...box.querySelectorAll(".resultItem")].forEach(bindResult); });
    hideCimaImgPanel();
  }

  function bindResult(el){
    const box = $("cima_results");
    el.addEventListener("click", async ()=>{
      const nregistro = el.getAttribute("data-nregistro");
      if (!nregistro) return;
      setImg(()=>{ $("cimaImgBody").innerHTML = `<div class="cimaImgPanel__loading">${t("Cargando imágenes desde CIMA/AEMPS…")}</div>`; });
      showCimaImgPanel();
      try{
        const detail = await cimaGetByNregistro(nregistro);
        $("m_name").value = detail.nombre || "";
        window.__lastCima = { nregistro, nombre: detail.nombre || "", url_cima: `https://cima.aemps.es/cima/publico/home.html#medicamento?${encodeURIComponent(nregistro)}`, fotos: detail.fotos || [] };
        setCima(()=>{ box.innerHTML = `<div class="tiny">${t("Seleccionado: <b>{name}</b> (nregistro {n}). Complete los campos y pulse “Añadir medicamento”.", {name: `<span lang="es">${escapeHtml(detail.nombre || "")}</span>`, n: escapeHtml(nregistro)})}</div>`; });
        setImg(()=>renderCimaFotos(detail.fotos || [], detail.nombre || ""));
      }catch(e){
        const reason = e.message;
        setImg(()=>{ $("cimaImgBody").innerHTML = `<div class="cimaImgPanel__msg">${t("No se pudieron cargar las imágenes. {v}", {v: escapeHtml(reason)})}</div>`; });
        showCimaImgPanel();
        alert(t("Error al cargar detalle desde CIMA. {v}", {v: reason}));
      }
    });
  }

  const onCimaInput = debounce(async ()=>{
    const q = $("cima_query").value.trim();
    const box = $("cima_results");
    if (q.length < 3){
      setCima(()=>{ box.innerHTML = `<div class="tiny">${t("Escriba al menos 3 letras para buscar.")}</div>`; });
      hideCimaImgPanel();
      return;
    }
    setCima(()=>{ box.innerHTML = `<div class="tiny">${t("Buscando en CIMA/AEMPS…")}</div>`; });
    try{
      const data = await cimaSearchByName(q);
      const items = Array.isArray(data) ? data : (data?.resultados || data?.items || []);
      renderCimaResults(items);
    }catch(e){
      setCima(()=>{ box.innerHTML = `<div class="tiny">${t("No se pudo consultar CIMA/AEMPS. Si persiste, revise la conexión o pruebe más tarde.")}</div>`; });
      hideCimaImgPanel();
    }
  }, 350);

  $("cima_query").addEventListener("input", onCimaInput);
  setCima(()=>{ $("cima_results").innerHTML = `<div class="tiny">${t("Escriba un nombre para buscar en CIMA/AEMPS (opcional).")}</div>`; });
  renderMedList();

  // Cambio de idioma en caliente: #output, #medList, #cima_results y #cimaImgBody son translate="no", así que se repintan aquí.
  window.RxI18n.onChange(()=>{
    $("output").setAttribute("aria-label", t("Infografía RxPlain"));
    renderMedList();
    if (generated && meds.length) $("output").innerHTML = buildOutput();
    if (cimaView) cimaView();
    if (imgView) imgView();
  });
  $("output").setAttribute("aria-label", t("Infografía RxPlain"));
