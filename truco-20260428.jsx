import { useState, useEffect } from "react";

// Cargar fuente Inter
const fontLink = document.createElement("link");
fontLink.href = "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap";
fontLink.rel = "stylesheet";
document.head.appendChild(fontLink);

// ─── Lógica de Truco ───────────────────────────────────────────────
const ENVIDO_CANTOS = [
  { id: "envido", label: "Envido", pts: 2 },
  { id: "realenvido", label: "Real Envido", pts: 3 },
  { id: "faltaenvido", label: "Falta Envido", pts: null },
];

const TRUCO_CANTOS = [
  { id: "truco", label: "Truco", pts: 1, ptsGanados: 2 },
  { id: "retruco", label: "Retruco", pts: 2, ptsGanados: 3 },
  { id: "vale4", label: "Vale Cuatro", pts: 3, ptsGanados: 4 },
];

// Calcula puntos del envido según cadena de cantos
function calcEnvidoPts(cadena, ganadorPts, perdedorPts, totalMax) {
  // Si no hay cantos, 0 puntos
  if (cadena.length === 0) return { ganador: 0, perdedor: 0 };

  let acumulado = 0;
  let esFalta = false;

  for (const c of cadena) {
    if (c === "faltaenvido") {
      esFalta = true;
      break;
    } else if (c === "envido") {
      acumulado += 2;
    } else if (c === "realenvido") {
      acumulado += 3;
    }
  }

  if (esFalta) {
    // Falta envido: gana lo que le falta al que va perdiendo para llegar a 30
    const maxPts = 30;
    const faltaGanador = maxPts - ganadorPts;
    const faltaPerdedor = maxPts - perdedorPts;
    const puntajeAlPerdedor = acumulado; // por los cantos previos
    // El ganador se lleva lo que le falta al perdedor (contando desde donde está el perdedor)
    return { ganador: Math.max(faltaPerdedor, 1) + puntajeAlPerdedor, perdedor: puntajeAlPerdedor };
  }

  return { ganador: acumulado, perdedor: acumulado - (cadena.includes("envido") ? 2 : 3) < 0 ? 0 : acumulado - 2 };
}

// Calcula puntos del truco según cadena
function calcTrucoPts(cadena) {
  if (cadena.length === 0) return { si: 2, no: 1 };
  const last = cadena[cadena.length - 1];
  const map = { truco: { si: 2, no: 1 }, retruco: { si: 3, no: 2 }, vale4: { si: 4, no: 3 } };
  return map[last] || { si: 2, no: 1 };
}

const PUNTOS_MAX = 30;

// ─── Lógica Pica Pica (6 jugadores) ───────────────────────────────
// Estructura: 5 malas + 5 buenas = 10 manos totales por set
// Cada set tiene: mano 1 (par 1v1), mano 2 (par 1v1), mano 3 (par 1v1), redonda (6v6)
// Jugadores: A1,A2,A3 vs B1,B2,B3
// Malas: mano1=A1vB1, mano2=A2vB2, mano3=A3vB3, redonda=todos
// Buenas: igual estructura
function getPicaPicaInfo(numMano) {
  // numMano: 1 a 10 (5 malas + 5 buenas)
  // Cada "vuelta" son 4 manos: 3 pica pica + 1 redonda
  // Malas: manos 1-5, Buenas: manos 6-10
  const esBuenas = numMano > 5;
  const manoEnSet = esBuenas ? numMano - 5 : numMano;
  const tipo = manoEnSet === 4 ? "redonda" : "picapica";
  const parNum = tipo === "picapica" ? manoEnSet : null; // 1, 2 o 3
  return { esBuenas, manoEnSet, tipo, parNum };
}

// ─── Componente principal ──────────────────────────────────────────
export default function TrucoApp() {
  const [equipos, setEquipos] = useState(["Nosotros", "Ellos"]);
  const [puntaje, setPuntaje] = useState([0, 0]);
  const [fase, setFase] = useState("config"); // config | menu | jugada | ganador
  const [jugada, setJugada] = useState(null);
  const [historial, setHistorial] = useState([]);
  const [editandoNombre, setEditandoNombre] = useState(null);
  const [nombreTemp, setNombreTemp] = useState("");
  const [numJugadores, setNumJugadores] = useState(2);
  const [numMano, setNumMano] = useState(1);
  const [numManoInicioPP, setNumManoInicioPP] = useState(null);

  // ── Nueva jugada ──
  function nuevaJugada() {
    setJugada({
      envidoCadena: [],    // ids de cantos de envido en orden
      trucoCadena: [],     // ids de cantos de truco en orden
      turnoEnvido: 0,      // quién cantó último en envido (0 o 1)
      turnoTruco: 0,
      envidoFase: "inicio", // inicio | cantando | cerrado
      trucoFase: "inicio",
      envidoGanador: null, // 0 | 1 | null (no se jugó)
      trucoGanador: null,
      noQuieroEnvido: false,
      noQuieroTruco: false,
    });
    setFase("jugada");
  }

  function cantarEnvido(cantoId, equipo) {
    setJugada(prev => {
      if (!prev || prev.envidoFase === "cerrado") return prev;
      // Validar secuencia lógica
      const nueva = { ...prev, envidoCadena: [...prev.envidoCadena, cantoId], turnoEnvido: equipo, envidoFase: "cantando" };
      // Si es falta envido, cerrar
      if (cantoId === "faltaenvido") nueva.envidoFase = "esperandoRespuesta";
      return nueva;
    });
  }

  function responderEnvido(quiero, equipo) {
    setJugada(prev => {
      if (!prev) return prev;
      if (!quiero) {
        return { ...prev, envidoFase: "cerrado", noQuieroEnvido: true, envidoGanador: prev.turnoEnvido };
      }
      // Si el último canto fue falta envido, ya no se puede subir más → pedir ganador
      const ultimo = prev.envidoCadena[prev.envidoCadena.length - 1];
      if (ultimo === "faltaenvido") {
        return { ...prev, envidoFase: "cantando", turnoEnvido: equipo };
      }
      return { ...prev, envidoFase: "cantando", turnoEnvido: equipo };
    });
  }

  function resetEnvido() {
    setJugada(prev => prev ? ({
      ...prev,
      envidoCadena: [],
      envidoFase: "inicio",
      envidoGanador: null,
      noQuieroEnvido: false,
      turnoEnvido: 0,
    }) : prev);
  }

  function cerrarEnvido(ganador) {
    setJugada(prev => prev ? { ...prev, envidoFase: "cerrado", envidoGanador: ganador } : prev);
  }

  function cantarTruco(cantoId, equipo) {
    setJugada(prev => {
      if (!prev || prev.trucoFase === "cerrado") return prev;
      const nueva = { ...prev, trucoCadena: [...prev.trucoCadena, cantoId], turnoTruco: equipo, trucoFase: "cantando" };
      if (cantoId === "vale4") nueva.trucoFase = "esperandoRespuesta";
      return nueva;
    });
  }

  function responderTruco(quiero, equipo) {
    setJugada(prev => {
      if (!prev) return prev;
      if (!quiero) {
        return { ...prev, trucoFase: "cerrado", noQuieroTruco: true, trucoGanador: prev.turnoTruco };
      }
      // Si el último canto fue vale4 y dicen quiero → pedir ganador
      if (prev.trucoCadena[prev.trucoCadena.length - 1] === "vale4") {
        return { ...prev, trucoFase: "esperandoGanador", turnoTruco: equipo };
      }
      // Quiero / Subo más → ahora le toca cantar al que respondió (puede subir)
      return { ...prev, trucoFase: "cantando", turnoTruco: equipo };
    });
  }

  function cerrarTruco(ganador) {
    setJugada(prev => prev ? { ...prev, trucoFase: "cerrado", trucoGanador: ganador } : prev);
  }

  function confirmarJugada() {
    if (!jugada) return;

    let nuevoPuntaje = [...puntaje];
    const registro = [];

    // ── Envido ──
    if (jugada.envidoCadena.length > 0 && jugada.envidoGanador !== null) {
      const ptsEnv = calcPtsEnvido(jugada, nuevoPuntaje);
      nuevoPuntaje[0] += ptsEnv[0];
      nuevoPuntaje[1] += ptsEnv[1];
      const gEq = jugada.envidoGanador;
      registro.push({
        tipo: "envido",
        cantos: jugada.envidoCadena,
        ganador: gEq,
        pts: ptsEnv,
        noQuiero: jugada.noQuieroEnvido,
      });
    }

    // ── Truco ──
    if (jugada.trucoCadena.length > 0) {
      const gEq = jugada.trucoGanador;
      const { si, no } = calcTrucoPts(jugada.trucoCadena);
      const pts = jugada.noQuieroTruco ? no : si;
      nuevoPuntaje[gEq] += pts;

      registro.push({
        tipo: "truco",
        cantos: jugada.trucoCadena,
        ganador: gEq,
        pts: gEq === 0 ? [pts, 0] : [0, pts],
        noQuiero: jugada.noQuieroTruco,
      });
    }

    // Clamp a 30
    nuevoPuntaje = nuevoPuntaje.map(p => Math.min(p, PUNTOS_MAX));

    setHistorial(prev => [...prev, { registro, puntajeAntes: [...puntaje], puntajeDespues: [...nuevoPuntaje] }]);
    setPuntaje(nuevoPuntaje);
    setJugada(null);
    setFase("menu");
    if (numJugadores === 6) {
      const nextMano = numMano + 1;
      setNumMano(nextMano);
      // Si con este puntaje recién arranca el PP, guardar esta mano como inicio
      const ptsAntes = Math.max(puntaje[0], puntaje[1]);
      const ptsDespues = Math.max(nuevoPuntaje[0], nuevoPuntaje[1]);
      if (ptsAntes < 5 && ptsDespues >= 5 && numManoInicioPP === null) {
        setNumManoInicioPP(nextMano);
      }
    }

    // ¿Hay ganador?
    if (nuevoPuntaje[0] >= PUNTOS_MAX || nuevoPuntaje[1] >= PUNTOS_MAX) {
      setFase("ganador");
    }
  }

  function reiniciar() {
    setPuntaje([0, 0]);
    setHistorial([]);
    setFase("config");
    setJugada(null);
    setNumMano(1);
    setNumManoInicioPP(null);
  }

  function iniciarPartido(nj) {
    setNumJugadores(nj);
    setFase("menu");
    setPuntaje([0, 0]);
    setHistorial([]);
    setNumMano(1);
    setNumManoInicioPP(null);
  }

  function deshacerUltima() {
    if (historial.length === 0) return;
    const ultima = historial[historial.length - 1];
    setPuntaje(ultima.puntajeAntes);
    setHistorial(prev => prev.slice(0, -1));
  }

  const [verReglas, setVerReglas] = useState(false);

  // ── Renderizado ──
  return (
    <div style={s.root}>
      {verReglas && <PantallaReglas onVolver={() => setVerReglas(false)} />}
      <div style={s.phone}>
        {/* Header */}
        <div style={s.header}>
          <span style={s.headerTitle}>🃏 TRUCO</span>
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            {fase === "menu" && historial.length > 0 && (
              <button style={s.btnUndo} onClick={deshacerUltima}>↩ Deshacer</button>
            )}
            <button style={s.btnReglas} onClick={() => setVerReglas(true)}>📖 Reglas</button>
          </div>
        </div>

        {/* Marcador */}
        <Marcador
          equipos={equipos}
          puntaje={puntaje}
          editandoNombre={editandoNombre}
          nombreTemp={nombreTemp}
          onEditNombre={(i) => { setEditandoNombre(i); setNombreTemp(equipos[i]); }}
          onChangeNombre={(v) => setNombreTemp(v)}
          onGuardarNombre={(i) => {
            const nuevo = [...equipos];
            nuevo[i] = nombreTemp || equipos[i];
            setEquipos(nuevo);
            setEditandoNombre(null);
          }}
        />

        {/* Contenido según fase */}
        {fase === "config" && (
          <PantallaConfig onIniciar={iniciarPartido} />
        )}

        {fase === "menu" && (
          <div style={s.menuContainer}>
            {numJugadores === 6 && (
              <BarraPicaPica puntaje={puntaje} numMano={numMano} numManoInicioPP={numManoInicioPP ?? numMano} />
            )}
            <button style={s.btnNueva} onClick={nuevaJugada}>+ Nueva Jugada</button>
            {historial.length > 0 && (
              <Historial historial={historial} equipos={equipos} />
            )}
            <button style={s.btnReiniciar} onClick={reiniciar}>Reiniciar Partido</button>
          </div>
        )}

        {fase === "jugada" && jugada && (
          <PanelJugada
            jugada={jugada}
            equipos={equipos}
            puntaje={puntaje}
            onCantarEnvido={cantarEnvido}
            onResponderEnvido={responderEnvido}
            onCerrarEnvido={cerrarEnvido}
            onResetEnvido={resetEnvido}
            onCantarTruco={cantarTruco}
            onResponderTruco={responderTruco}
            onCerrarTruco={cerrarTruco}
            onConfirmar={confirmarJugada}
            onCancelar={() => { setJugada(null); setFase("menu"); }}
          />
        )}

        {fase === "ganador" && (
          <PantallaGanador
            equipos={equipos}
            puntaje={puntaje}
            onReiniciar={reiniciar}
          />
        )}

        {/* Banner Publicidad */}
        <div style={s.adBanner}>
          <span style={s.adLabel}>Publicidad</span>
          <div style={s.adContent}>
            <span style={s.adIcon}>📢</span>
            <div>
              <p style={s.adTitle}>Tu anuncio aquí</p>
              <p style={s.adSub}>Google AdMob · Banner 320×50</p>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}

// ─── Pantalla de Configuración ────────────────────────────────────
function PantallaConfig({ onIniciar }) {
  return (
    <div style={sc.overlay}>
      <div style={sc.content}>
        <div style={sc.emoji}>
          <svg width="56" height="80" viewBox="0 0 56 80" fill="none" xmlns="http://www.w3.org/2000/svg">
            {/* Carta */}
            <rect x="1" y="1" width="54" height="78" rx="6" fill="#0b1c38" stroke="#ffffff" strokeWidth="1.5"/>
            {/* Espada — hoja */}
            <polygon points="28,8 31,38 25,38" fill="#ffffff"/>
            {/* Guardia */}
            <rect x="18" y="38" width="20" height="4" rx="2" fill="#ffffff"/>
            {/* Mango */}
            <rect x="26" y="42" width="4" height="12" rx="2" fill="#ffffff"/>
            {/* Pomo */}
            <ellipse cx="28" cy="56" rx="5" ry="3.5" fill="#ffffff"/>
            {/* Número 1 arriba izq */}
            <text x="6" y="18" fontSize="13" fontWeight="bold" fill="#ffffff" fontFamily="Inter, sans-serif">1</text>
            {/* Número 1 abajo der (invertido) */}
            <text x="50" y="68" fontSize="13" fontWeight="bold" fill="#ffffff" fontFamily="Inter, sans-serif" textAnchor="middle" transform="rotate(180 50 65)">1</text>
          </svg>
        </div>
        <h1 style={sc.titulo}>TRUCO</h1>
        <p style={sc.sub}>¿Cuántos jugadores?</p>
        <div style={sc.opcionesGrid}>
          {[2, 4, 6].map(n => (
            <button key={n} style={sc.btnJugadores} onClick={() => onIniciar(n)}>
              <span style={sc.numJug}>{n}</span>
              <span style={sc.labelJug}>
                {n === 2 ? "Mano a mano" : n === 4 ? "Dos parejas" : "Pica Pica"}
              </span>
              {n === 6 && <span style={sc.badge}>⚡ 6 jugadores</span>}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

const sc = {
  overlay: {
    flex: 1,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  content: {
    width: "100%",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: 16,
  },
  emoji: { fontSize: 56, lineHeight: 1 },
  titulo: {
    fontSize: 32,
    fontWeight: "700",
    color: "#ffffff",
    letterSpacing: 6,
    margin: 0,
    textShadow: "0 0 20px #ffffff66",
  },
  sub: {
    fontSize: 14,
    color: "#6a90c0",
    margin: 0,
    letterSpacing: 0.5,
  },
  opcionesGrid: {
    display: "flex",
    flexDirection: "column",
    gap: 10,
    width: "100%",
    marginTop: 8,
  },
  btnJugadores: {
    background: "#0e1e3a",
    border: "1px solid #2a5090",
    borderRadius: 12,
    padding: "16px 20px",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    gap: 14,
    width: "100%",
    transition: "all 0.15s",
  },
  numJug: {
    fontSize: 28,
    fontWeight: "700",
    color: "#ffffff",
    minWidth: 36,
    textAlign: "center",
  },
  labelJug: {
    fontSize: 15,
    color: "#c8ddf5",
    fontWeight: "500",
    flex: 1,
    textAlign: "left",
  },
  badge: {
    fontSize: 11,
    color: "#a8d4f0",
    background: "#0a2040",
    border: "1px solid #1a4a80",
    padding: "3px 8px",
    borderRadius: 20,
  },
};

// ─── Indicador Pica Pica (automático) ─────────────────────────────
// Reglas:
// - malas < 5 pts → Redonda (todavía no llegaron al pica pica)
// - malas >= 5 y buenas < 5 → Pica Pica (alterna: Par1, Par2, Par3, Redonda)
// - buenas >= 5 → Redonda (terminó el pica pica)

const PICA_PICA_SEQ = [
  { tipo: "pp", label: "Pica Pica · Par 1", sub: "Juegan J1 vs J1" },
  { tipo: "pp", label: "Pica Pica · Par 2", sub: "Juegan J2 vs J2" },
  { tipo: "pp", label: "Pica Pica · Par 3", sub: "Juegan J3 vs J3" },
  { tipo: "red", label: "Redonda", sub: "Juegan los 6 juntos" },
];

function getPicaPicaEstado(puntaje, numMano, numManoInicioPP) {
  const pts = Math.max(puntaje[0], puntaje[1]);
  const ptsMalas = Math.min(pts, 15);
  const ptsBuenas = pts > 15 ? pts - 15 : 0;

  if (ptsMalas < 5) {
    return {
      modo: "pre",
      label: "Redonda",
      sub: "Juegan los 6 juntos",
      detalle: `PP arranca a los 5 pts (${ptsMalas}/5)`,
    };
  }
  if (ptsBuenas >= 5) {
    return {
      modo: "post",
      label: "Redonda",
      sub: "Juegan los 6 juntos",
      detalle: "Terminó el Pica Pica",
    };
  }
  // Contar desde cuándo arrancó el PP para no depender del numMano global
  const manoDesdeInicio = numMano - numManoInicioPP;
  const idx = ((manoDesdeInicio % 4) + 4) % 4;
  const actual = PICA_PICA_SEQ[idx];
  const set = ptsBuenas > 0 ? "Buenas" : "Malas";
  return { modo: "pp", ...actual, detalle: set, idxActual: idx };
}

function BarraPicaPica({ puntaje, numMano, numManoInicioPP }) {
  const estado = getPicaPicaEstado(puntaje, numMano, numManoInicioPP);
  const esRedonda = estado.modo !== "pp";

  return (
    <div style={spp.container}>
      <p style={spp.encabezado}>⚡ Pica Pica</p>

      <div style={{ ...spp.manoActual, ...(esRedonda ? spp.manoRedonda : {}) }}>
        <span style={spp.manoIcono}>{esRedonda ? "🔵" : "⚡"}</span>
        <div style={{ flex: 1 }}>
          <p style={spp.manoLabel}>{estado.label}</p>
          <p style={spp.manoSub}>{estado.sub}</p>
        </div>
        <span style={{ ...spp.badge, ...(estado.modo === "pp" ? spp.badgePP : {}) }}>
          {estado.detalle}
        </span>
      </div>

      {estado.modo === "pp" && (
        <div style={spp.secuencia}>
          {PICA_PICA_SEQ.map((item, i) => (
            <div key={i} style={{
              ...spp.slot,
              ...(i < estado.idxActual ? spp.slotPasado : {}),
              ...(i === estado.idxActual ? spp.slotActual : {}),
              ...(item.tipo === "red" ? spp.slotRedonda : {}),
            }}>
              <span style={spp.slotIcono}>{item.tipo === "red" ? "🔵" : `${i + 1}`}</span>
              <span style={spp.slotLabel}>{item.tipo === "red" ? "Redonda" : `Par ${i + 1}`}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const spp = {
  container: {
    background: "#0b1c38",
    border: "1px solid #1a4a80",
    borderRadius: 12,
    padding: "12px 14px",
    display: "flex",
    flexDirection: "column",
    gap: 10,
  },
  encabezado: {
    margin: 0,
    fontSize: 11,
    fontWeight: "700",
    color: "#4a7aaa",
    textTransform: "uppercase",
    letterSpacing: 1,
  },
  manoActual: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    background: "#1a3a6a",
    borderRadius: 10,
    padding: "10px 14px",
    border: "1px solid #2a5a9a",
  },
  manoRedonda: {
    background: "#0f2035",
    border: "1px solid #1a4060",
  },
  manoIcono: { fontSize: 22, flexShrink: 0 },
  manoLabel: {
    margin: 0,
    fontSize: 15,
    fontWeight: "600",
    color: "#ffffff",
  },
  manoSub: {
    margin: "2px 0 0",
    fontSize: 12,
    color: "#a8d4f0",
  },
  badge: {
    flexShrink: 0,
    fontSize: 10,
    color: "#6a90c0",
    background: "#0a1a30",
    border: "1px solid #1a3a6a",
    padding: "3px 7px",
    borderRadius: 20,
  },
  badgePP: {
    color: "#ffffff",
    border: "1px solid #5a4a10",
    background: "#1a1500",
  },
  secuencia: {
    display: "flex",
    gap: 5,
  },
  slot: {
    flex: 1,
    background: "#0e1e3a",
    border: "1px solid #1a3a6a",
    borderRadius: 8,
    padding: "7px 4px",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: 3,
  },
  slotPasado: {
    background: "#0a1525",
    border: "1px solid #0f2030",
    opacity: 0.4,
  },
  slotActual: {
    background: "#1a3a6a",
    border: "2px solid #ffffff",
    boxShadow: "0 0 8px #ffffff40",
  },
  slotRedonda: {
    background: "#0a2040",
  },
  slotIcono: {
    fontSize: 14,
    fontWeight: "700",
    color: "#a8d4f0",
  },
  slotLabel: {
    fontSize: 9,
    color: "#4a7aaa",
    textAlign: "center",
  },
};

// ─── Marcador ──────────────────────────────────────────────────────
function Marcador({ equipos, puntaje, editandoNombre, nombreTemp, onEditNombre, onChangeNombre, onGuardarNombre }) {
  return (
    <div style={s.marcador}>
      {[0, 1].map(i => (
        <div key={i} style={{ ...s.equipo, ...(i === 0 ? s.equipoLeft : s.equipoRight) }}>
          {editandoNombre === i ? (
            <div style={s.editRow}>
              <input
                style={s.inputNombre}
                value={nombreTemp}
                onChange={e => onChangeNombre(e.target.value)}
                onKeyDown={e => e.key === "Enter" && onGuardarNombre(i)}
                autoFocus
                maxLength={10}
              />
              <button style={s.btnOk} onClick={() => onGuardarNombre(i)}>✓</button>
            </div>
          ) : (
            <button style={s.nombreEquipo} onClick={() => onEditNombre(i)}>
              {equipos[i]} ✏️
            </button>
          )}
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "center", gap: 4 }}>
            <div style={s.puntajeBig}>{puntaje[i]}</div>
            <div style={s.puntajeSub}>/ 30</div>
          </div>
          <div style={s.barraContainer}>
            <div style={{ ...s.barra, width: `${(puntaje[i] / 30) * 100}%`, background: i === 0 ? "#a8d4f0" : "#ffffff" }} />
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── Panel de Jugada ───────────────────────────────────────────────
function PanelJugada({ jugada, equipos, puntaje, onCantarEnvido, onResponderEnvido, onCerrarEnvido, onResetEnvido, onCantarTruco, onResponderTruco, onCerrarTruco, onConfirmar, onCancelar }) {
  const [seccion, setSeccion] = useState("envido"); // envido | truco

  const envidoListo = jugada.envidoFase === "cerrado" || jugada.envidoCadena.length === 0;
  const trucoListo = jugada.trucoFase === "cerrado" || jugada.trucoCadena.length === 0;
  const puedeConfirmar = (jugada.envidoGanador !== null || jugada.envidoCadena.length === 0) &&
    (jugada.trucoGanador !== null || jugada.trucoCadena.length === 0) &&
    (jugada.trucoCadena.length > 0 || jugada.envidoCadena.length > 0);

  // Qué cantos de truco están disponibles según la cadena actual
  const siguienteTruco = () => {
    const c = jugada.trucoCadena;
    if (c.length === 0) return ["truco"];
    if (c[c.length - 1] === "truco") return ["retruco"];
    if (c[c.length - 1] === "retruco") return ["vale4"];
    return [];
  };

  const puedeCantar = (tipo) => {
    if (tipo === "envido") return jugada.envidoFase !== "cerrado";
    if (tipo === "truco") return jugada.trucoFase !== "cerrado" && jugada.trucoFase !== "esperandoGanador";
    return false;
  };

  return (
    <div style={s.panelJugada}>
      {/* Tabs */}
      <div style={s.tabs}>
        <button style={{ ...s.tab, ...(seccion === "envido" ? s.tabActive : {}) }} onClick={() => setSeccion("envido")}>
          Envido {jugada.envidoCadena.length > 0 ? (jugada.envidoFase === "cerrado" ? "✓" : "…") : ""}
        </button>
        <button style={{ ...s.tab, ...(seccion === "truco" ? s.tabActive : {}) }} onClick={() => setSeccion("truco")}>
          Truco {jugada.trucoCadena.length > 0 ? (jugada.trucoFase === "cerrado" ? "✓" : "…") : ""}
        </button>
      </div>

      {/* ── Sección Envido ── */}
      {seccion === "envido" && (
        <div style={s.seccion}>
          <CadenaDisplay cantos={jugada.envidoCadena} equipos={equipos} tipo="envido" />

          {jugada.envidoFase !== "cerrado" && (
            <>
              <p style={s.instruccion}>¿Quién canta?</p>
              {jugada.envidoCadena.length > 0 && (
                <div style={s.turnoIndicador}>
                  <span style={s.turnoTexto}>⏳ Le toca responder a <strong>{equipos[1 - jugada.turnoEnvido]}</strong></span>
                </div>
              )}
              <div style={s.equiposRow}>
                {[0, 1].map(eq => (
                  <div key={eq} style={{ ...s.equipoCol, ...(jugada.envidoCadena.length > 0 && jugada.turnoEnvido === eq ? s.equipoColBloqueado : {}) }}>
                    <p style={s.equipoLabel}>{equipos[eq]}</p>
                    <div style={s.cantoGrid}>
                      {ENVIDO_CANTOS.map(c => {
                        const cadena = jugada.envidoCadena;
                        const ultimo = cadena[cadena.length - 1];
                        const bloqueadoTurno = cadena.length > 0 && jugada.turnoEnvido === eq;
                        let disabled = bloqueadoTurno;

                        if (!disabled) {
                          // Secuencia válida del envido:
                          // vacío      → puede cantar: envido, realenvido, faltaenvido
                          // envido     → puede cantar: envido(2do), realenvido, faltaenvido
                          // envido+envido → puede cantar: realenvido, faltaenvido
                          // realenvido → puede cantar: faltaenvido
                          // faltaenvido → nadie puede cantar más
                          if (cadena.includes("faltaenvido")) {
                            disabled = true;
                          } else if (ultimo === "realenvido") {
                            // solo se puede agregar faltaenvido
                            if (c.id !== "faltaenvido") disabled = true;
                          } else if (cadena.filter(x => x === "envido").length >= 2) {
                            // ya hubo envido+envido, solo real o falta
                            if (c.id === "envido") disabled = true;
                          } else if (ultimo === "envido") {
                            // después de un envido: otro envido, real o falta — todo permitido
                          }
                          // Si la cadena está vacía o el último fue envido, todo disponible
                        }

                        return (
                          <button
                            key={c.id}
                            style={{ ...s.btnCanto, ...(disabled ? s.btnDisabled : {}) }}
                            onClick={() => !disabled && onCantarEnvido(c.id, eq)}
                            disabled={disabled}
                          >
                            {c.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              {jugada.envidoCadena.length > 0 && (
                <div style={s.respuestaRow}>
                  <p style={s.instruccion}>Respuesta al canto:</p>
                  <div style={s.botonesRespuesta}>
                    <button style={s.btnNoQuiero} onClick={() => { onResponderEnvido(false, 1 - jugada.turnoEnvido); onCerrarEnvido(jugada.turnoEnvido); }}>
                      No Quiero
                    </button>
                    <button style={s.btnSonBuenas} onClick={() => onResponderEnvido(true, 1 - jugada.turnoEnvido)}>
                      Quiero
                    </button>
                  </div>
                </div>
              )}

              {jugada.envidoCadena.length > 0 && jugada.envidoFase === "cantando" && (
                <div style={s.ganadorSection}>
                  <p style={s.instruccion}>¿Quién ganó el envido?</p>
                  <div style={s.botonesGanador}>
                    {[0, 1].map(eq => (
                      <button key={eq} style={s.btnGanador} onClick={() => onCerrarEnvido(eq)}>
                        🏆 {equipos[eq]}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {jugada.envidoFase === "cerrado" && jugada.envidoCadena.length > 0 && (
            <div style={s.cerradoBox}>
              <span style={s.cerradoBadge}>
                {jugada.noQuieroEnvido ? "No Quiero" : "Quiero"} → 🏆 {equipos[jugada.envidoGanador]}
              </span>
              <button style={s.btnEditar} onClick={onResetEnvido}>Rehacer</button>
            </div>
          )}

          {jugada.envidoCadena.length === 0 && jugada.envidoFase !== "cerrado" && (
            <button style={s.btnSaltear} onClick={() => setSeccion("truco")}>
              Sin envido → ir al Truco
            </button>
          )}
        </div>
      )}

      {/* ── Sección Truco ── */}
      {seccion === "truco" && (
        <div style={s.seccion}>
          <CadenaDisplay cantos={jugada.trucoCadena} equipos={equipos} tipo="truco" />

          {jugada.trucoFase !== "cerrado" && jugada.trucoFase !== "esperandoGanador" && (
            <>
              <p style={s.instruccion}>¿Quién canta?</p>
              {jugada.trucoCadena.length > 0 && (
                <div style={s.turnoIndicador}>
                  <span style={s.turnoTexto}>⏳ Le toca responder a <strong>{equipos[1 - jugada.turnoTruco]}</strong></span>
                </div>
              )}
              <div style={s.equiposRow}>
                {[0, 1].map(eq => (
                  <div key={eq} style={{ ...s.equipoCol, ...(jugada.trucoCadena.length > 0 && jugada.turnoTruco === eq ? s.equipoColBloqueado : {}) }}>
                    <p style={s.equipoLabel}>{equipos[eq]}</p>
                    <div style={s.cantoGrid}>
                      {siguienteTruco().map(tid => {
                        const tc = TRUCO_CANTOS.find(t => t.id === tid);
                        const bloqueado = jugada.trucoCadena.length > 0 && jugada.turnoTruco === eq;
                        return (
                          <button
                            key={tc.id}
                            style={{ ...s.btnCanto, ...(bloqueado ? s.btnDisabled : {}) }}
                            onClick={() => !bloqueado && onCantarTruco(tc.id, eq)}
                            disabled={bloqueado}
                          >
                            {tc.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              {jugada.trucoCadena.length > 0 && (
                <div style={s.respuestaRow}>
                  <p style={s.instruccion}>Respuesta:</p>
                  <div style={s.botonesRespuesta}>
                    <button style={s.btnNoQuiero} onClick={() => { onResponderTruco(false, 1 - jugada.turnoTruco); onCerrarTruco(jugada.turnoTruco); }}>
                      No Quiero
                    </button>
                    <button style={s.btnSonBuenas} onClick={() => onResponderTruco(true, 1 - jugada.turnoTruco)}>
                      Quiero / Subo más
                    </button>
                  </div>
                </div>
              )}

              {(jugada.trucoFase === "cantando" || jugada.trucoCadena[jugada.trucoCadena.length - 1] === "vale4") && jugada.trucoCadena.length > 0 && (
                <div style={s.ganadorSection}>
                  <p style={s.instruccion}>¿Quién ganó el truco?</p>
                  <div style={s.botonesGanador}>
                    {[0, 1].map(eq => (
                      <button key={eq} style={s.btnGanador} onClick={() => onCerrarTruco(eq)}>
                        🏆 {equipos[eq]}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {jugada.trucoFase === "esperandoGanador" && (
            <div style={s.ganadorSection}>
              <p style={s.instruccion}>¿Quién ganó la mano?</p>
              <div style={s.botonesGanador}>
                {[0, 1].map(eq => (
                  <button key={eq} style={s.btnGanador} onClick={() => onCerrarTruco(eq)}>
                    🏆 {equipos[eq]}
                  </button>
                ))}
              </div>
            </div>
          )}

          {jugada.trucoFase === "cerrado" && jugada.trucoCadena.length > 0 && (
            <div style={s.cerradoBox}>
              <span style={s.cerradoBadge}>
                {jugada.noQuieroTruco ? "No Quiero" : "Quiero"} → 🏆 {equipos[jugada.trucoGanador]}
              </span>
            </div>
          )}

          {jugada.trucoCadena.length === 0 && (
            <p style={{ ...s.instruccion, color: "#888", textAlign: "center", marginTop: 8 }}>
              Cantá "Truco" para empezar
            </p>
          )}
        </div>
      )}

      {/* Resumen de puntos a sumar */}
      {(jugada.envidoCadena.length > 0 || jugada.trucoCadena.length > 0) && (
        <ResumenPuntos jugada={jugada} equipos={equipos} puntaje={puntaje} />
      )}

      {/* Botones finales */}
      <div style={s.botonesFinales}>
        <button style={s.btnCancelar} onClick={onCancelar}>Cancelar</button>
        <button
          style={{ ...s.btnConfirmar, ...(puedeConfirmar ? {} : s.btnDisabled) }}
          onClick={puedeConfirmar ? onConfirmar : undefined}
          disabled={!puedeConfirmar}
        >
          Sumar Puntos ✓
        </button>
      </div>
    </div>
  );
}

// ─── Cadena de cantos visual ───────────────────────────────────────
function CadenaDisplay({ cantos, equipos, tipo }) {
  if (cantos.length === 0) return null;
  const lista = tipo === "envido" ? ENVIDO_CANTOS : TRUCO_CANTOS;
  return (
    <div style={s.cadena}>
      {cantos.map((c, i) => {
        const info = lista.find(x => x.id === c);
        return (
          <span key={i} style={s.cadenaItem}>
            {info?.label || c}
            {i < cantos.length - 1 && <span style={s.cadenaFlecha}> → </span>}
          </span>
        );
      })}
    </div>
  );
}

// ─── Resumen de puntos ─────────────────────────────────────────────
function calcPtsEnvido(jugada, puntajeActual) {
  if (jugada.envidoCadena.length === 0 || jugada.envidoGanador === null) return [0, 0];
  const gEq = jugada.envidoGanador;
  const pEq = gEq === 0 ? 1 : 0;
  const cadena = jugada.envidoCadena;

  function valorCadena(c) {
    let t = 0;
    for (const x of c) {
      if (x === "envido") t += 2;
      else if (x === "realenvido") t += 3;
    }
    return t;
  }

  let pts = 0;
  if (cadena.includes("faltaenvido")) {
    if (jugada.noQuieroEnvido) {
      pts = Math.max(valorCadena(cadena.filter(x => x !== "faltaenvido")), 1);
    } else {
      pts = Math.max(PUNTOS_MAX - puntajeActual[pEq], 1);
    }
  } else if (jugada.noQuieroEnvido) {
    pts = Math.max(valorCadena(cadena.slice(0, -1)), 1);
  } else {
    pts = valorCadena(cadena);
  }

  const resultado = [0, 0];
  resultado[gEq] = pts;
  return resultado;
}

function ResumenPuntos({ jugada, equipos, puntaje }) {
  const pts = [0, 0];

  const ptsEnvido = calcPtsEnvido(jugada, puntaje);
  pts[0] += ptsEnvido[0];
  pts[1] += ptsEnvido[1];

  // Truco
  if (jugada.trucoCadena.length > 0 && jugada.trucoGanador !== null) {
    const gEq = jugada.trucoGanador;
    const { si, no } = calcTrucoPts(jugada.trucoCadena);
    pts[gEq] += jugada.noQuieroTruco ? no : si;
  }

  if (pts[0] === 0 && pts[1] === 0) return null;

  return (
    <div style={s.resumen}>
      <p style={s.resumenTitulo}>Puntos a sumar:</p>
      <div style={s.resumenRow}>
        {[0, 1].map(i => pts[i] > 0 && (
          <span key={i} style={{ ...s.resumenChip, background: i === 0 ? "#ffffff22" : "#7ab8e022", color: i === 0 ? "#a8d4f0" : "#ffffff", border: `1px solid ${i === 0 ? "#a8d4f0" : "#ffffff"}` }}>
            {equipos[i]}: +{pts[i]}
          </span>
        ))}
      </div>
    </div>
  );
}

// ─── Historial ─────────────────────────────────────────────────────
function Historial({ historial, equipos }) {
  return (
    <div style={s.historial}>
      <p style={s.histTitulo}>Historial</p>
      {[...historial].reverse().slice(0, 5).map((h, i) => (
        <div key={i} style={s.histItem}>
          {h.registro.map((r, j) => (
            <span key={j} style={s.histDetalle}>
              {r.tipo === "envido" ? "🃏" : "♣️"} {equipos[r.ganador]} +{r.pts[r.ganador]}
            </span>
          ))}
          <span style={s.histPuntaje}>{h.puntajeDespues[0]} – {h.puntajeDespues[1]}</span>
        </div>
      ))}
    </div>
  );
}

// ─── Pantalla de Reglas ────────────────────────────────────────────
const REGLAS_ES = `**El Truco** es un juego de cartas para 2, 4 o 6 jugadores (en equipos). Se juega con una baraja española de 40 cartas. El objetivo es llegar a **30 puntos** primero.

**La mano**
Cada jugador recibe 3 cartas. En cada ronda se juegan hasta 3 bazas (cartas enfrentadas). Gana la baza quien tenga la carta más alta según el orden del truco.

**Orden de las cartas (de mayor a menor)**
1 de Espadas • 1 de Bastos • 7 de Espadas • 7 de Oros • 3 • 2 • 1 (Copas/Oros) • Rey • Caballo • Sota • 7 (resto) • 6 • 5 • 4

**El Envido** (se canta antes de jugar cartas)
Suma los puntos de las 2 cartas del mismo palo (figuras valen 0). Si tenés 2 palos distintos, usás el palo con más puntos y sumás 20. Sin par, la carta más alta.
• Envido = 2 pts • Real Envido = 3 pts • Falta Envido = lo que le falta al rival para ganar
• Si el rival dice "No Quiero", cobra el que cantó. Si dice "Quiero", cobra el ganador del envido.

**El Truco** (se canta en cualquier momento)
• Truco → vale 2 pts (si no quieren, 1 pt)
• Retruco → vale 3 pts (si no quieren, 2 pts)
• Vale Cuatro → vale 4 pts (si no quieren, 3 pts)
El que canta espera respuesta del rival antes de poder subir.

**Irse al Mazo**
Un jugador puede retirarse sin jugar. El rival gana la mano.

**Mentir está permitido.** El truco es un juego de engaño y estrategia. ¡Disfrutalo!`;

const IDIOMAS = [
  { code: "es", label: "🇦🇷 Español" },
  { code: "en", label: "🇺🇸 English" },
  { code: "pt", label: "🇧🇷 Português" },
  { code: "fr", label: "🇫🇷 Français" },
  { code: "it", label: "🇮🇹 Italiano" },
  { code: "de", label: "🇩🇪 Deutsch" },
  { code: "nl", label: "🇳🇱 Nederlands" },
  { code: "pl", label: "🇵🇱 Polski" },
  { code: "ru", label: "🇷🇺 Русский" },
  { code: "uk", label: "🇺🇦 Українська" },
  { code: "zh", label: "🇨🇳 中文" },
  { code: "ja", label: "🇯🇵 日本語" },
  { code: "ko", label: "🇰🇷 한국어" },
  { code: "ar", label: "🇸🇦 العربية" },
  { code: "hi", label: "🇮🇳 हिन्दी" },
  { code: "tr", label: "🇹🇷 Türkçe" },
  { code: "id", label: "🇮🇩 Indonesia" },
  { code: "vi", label: "🇻🇳 Tiếng Việt" },
  { code: "th", label: "🇹🇭 ภาษาไทย" },
  { code: "he", label: "🇮🇱 עברית" },
  { code: "sv", label: "🇸🇪 Svenska" },
  { code: "ro", label: "🇷🇴 Română" },
];

function PantallaReglas({ onVolver }) {
  const [idiomaActual, setIdiomaActual] = useState("es");
  const [textoMostrado, setTextoMostrado] = useState(REGLAS_ES);
  const [cargando, setCargando] = useState(false);
  const [cache, setCache] = useState({ es: REGLAS_ES });
  const [showSelector, setShowSelector] = useState(false);

  async function traducir(code, label) {
    setShowSelector(false);
    if (code === "es") { setTextoMostrado(REGLAS_ES); setIdiomaActual("es"); return; }
    if (cache[code]) { setTextoMostrado(cache[code]); setIdiomaActual(code); return; }
    setCargando(true);
    setIdiomaActual(code);
    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "claude-sonnet-4-20250514",
          max_tokens: 1000,
          messages: [{
            role: "user",
            content: `Translate the following card game rules to ${label.replace(/^.+ /, "")} (language code: ${code}). Keep the bold markers (**text**), bullet points and structure identical. Only translate the text, do not add explanations. Rules:\n\n${REGLAS_ES}`
          }]
        })
      });
      const data = await res.json();
      const traducido = data.content?.[0]?.text || textoMostrado;
      setCache(prev => ({ ...prev, [code]: traducido }));
      setTextoMostrado(traducido);
    } catch (e) {
      setTextoMostrado(REGLAS_ES);
    }
    setCargando(false);
  }

  // Renderizar markdown simple: **bold** y bullet points
  function renderTexto(txt) {
    return txt.split("\n").map((line, i) => {
      if (!line.trim()) return <div key={i} style={{ height: 8 }} />;
      // Procesar bold
      const parts = line.split(/\*\*(.*?)\*\*/g);
      const rendered = parts.map((p, j) => j % 2 === 1 ? <strong key={j}>{p}</strong> : p);
      const isBullet = line.trim().startsWith("•");
      return (
        <p key={i} style={{
          margin: 0,
          paddingLeft: isBullet ? 12 : 0,
          fontSize: line.startsWith("**") && line.endsWith("**") ? 15 : 13,
          lineHeight: 1.6,
          color: isBullet ? "#c8ddf5" : "#e8f0ff",
        }}>{rendered}</p>
      );
    });
  }

  const idiomaLabel = IDIOMAS.find(i => i.code === idiomaActual)?.label || "🇦🇷 Español";

  return (
    <div style={sr.overlay}>
      <div style={sr.panel}>
        {/* Header reglas */}
        <div style={sr.header}>
          <button style={sr.btnVolver} onClick={onVolver}>← Volver</button>
          <span style={sr.titulo}>📖 Reglas del Truco</span>
          <div style={{ width: 60 }} />
        </div>

        {/* Selector de idioma */}
        <div style={sr.selectorRow}>
          <button style={sr.btnIdioma} onClick={() => setShowSelector(v => !v)}>
            {idiomaLabel} ▾
          </button>
          {cargando && <span style={sr.cargando}>Traduciendo…</span>}
        </div>

        {showSelector && (
          <div style={sr.dropdownGrid}>
            {IDIOMAS.map(({ code, label }) => (
              <button
                key={code}
                style={{ ...sr.dropdownItem, ...(code === idiomaActual ? sr.dropdownItemActive : {}) }}
                onClick={() => traducir(code, label)}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {/* Contenido */}
        <div style={sr.contenido}>
          {cargando
            ? <div style={sr.loadingBox}><span style={sr.loadingDot}>⏳</span> Traduciendo reglas…</div>
            : renderTexto(textoMostrado)
          }
        </div>
      </div>
    </div>
  );
}

const sr = {
  overlay: {
    position: "fixed",
    top: 0, left: 0, right: 0, bottom: 0,
    background: "#0a1628ee",
    zIndex: 100,
    display: "flex",
    flexDirection: "column",
  },
  panel: {
    flex: 1,
    background: "linear-gradient(180deg, #0a1e40 0%, #070f20 100%)",
    display: "flex",
    flexDirection: "column",
    maxWidth: 420,
    width: "100%",
    margin: "0 auto",
    overflowY: "auto",
  },
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "14px 16px",
    borderBottom: "2px solid #ffffff",
    background: "linear-gradient(180deg, #2a6aaa 0%, #0e1e3a 100%)",
    position: "sticky",
    top: 0,
    zIndex: 10,
  },
  titulo: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#ffffff",
    letterSpacing: 1,
    textShadow: "0 0 10px #ffffff66",
  },
  btnVolver: {
    background: "none",
    border: "1px solid #2a5090",
    color: "#a8d4f0",
    padding: "6px 10px",
    borderRadius: 6,
    cursor: "pointer",
    fontSize: 13,
    fontFamily: "'Inter', sans-serif",
  },
  selectorRow: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    padding: "12px 16px 8px",
  },
  btnIdioma: {
    background: "#0e1e3a",
    border: "1px solid #2a5090",
    color: "#a8d4f0",
    padding: "8px 14px",
    borderRadius: 8,
    cursor: "pointer",
    fontSize: 14,
    fontFamily: "'Inter', sans-serif",
  },
  cargando: {
    fontSize: 12,
    color: "#6a90c0",
    fontStyle: "italic",
  },
  dropdownGrid: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: 4,
    padding: "0 16px 12px",
    maxHeight: 240,
    overflowY: "auto",
  },
  dropdownItem: {
    background: "#0e1e3a",
    border: "1px solid #1a3a6a",
    color: "#c8ddf5",
    padding: "7px 8px",
    borderRadius: 6,
    cursor: "pointer",
    fontSize: 12,
    textAlign: "left",
    fontFamily: "'Inter', sans-serif",
  },
  dropdownItemActive: {
    border: "1px solid #ffffff",
    color: "#ffffff",
    background: "#1a2a4a",
  },
  contenido: {
    padding: "16px",
    display: "flex",
    flexDirection: "column",
    gap: 4,
    flex: 1,
  },
  loadingBox: {
    textAlign: "center",
    color: "#6a90c0",
    padding: 40,
    fontSize: 15,
  },
  loadingDot: {
    fontSize: 24,
  },
};

// ─── Pantalla ganador ──────────────────────────────────────────────
function PantallaGanador({ equipos, puntaje, onReiniciar }) {
  const ganador = puntaje[0] >= 30 ? 0 : 1;
  return (
    <div style={s.ganadorPantalla}>
      <div style={s.ganadorEmoji}>🏆</div>
      <p style={s.ganadorNombre}>{equipos[ganador]}</p>
      <p style={s.ganadorSub}>¡Ganaron el partido!</p>
      <p style={s.ganadorScore}>{puntaje[0]} – {puntaje[1]}</p>
      <button style={s.btnNueva} onClick={onReiniciar}>Nuevo Partido</button>
    </div>
  );
}

// ─── Estilos ───────────────────────────────────────────────────────
const s = {
  root: {
    minHeight: "100vh",
    background: "linear-gradient(160deg, #070f20 0%, #0a1e40 50%, #070f20 100%)",
    display: "flex",
    justifyContent: "center",
    alignItems: "flex-start",
    padding: "0",
    fontFamily: "'Inter', sans-serif",
  },
  phone: {
    width: "100%",
    maxWidth: 420,
    minHeight: "100vh",
    background: "#0b1c38",
    display: "flex",
    flexDirection: "column",
    color: "#ffffff",
    overflow: "hidden",
  },
  header: {
    background: "linear-gradient(180deg, #2a6aaa 0%, #0e1e3a 100%)",
    padding: "14px 16px",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    borderBottom: "3px solid #ffffff",
    boxShadow: "0 2px 16px #ffffff30",
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#ffffff",
    letterSpacing: 2,
    textTransform: "uppercase",
    textShadow: "0 0 10px #ffffff44",
  },
  btnUndo: {
    background: "none",
    border: "1px solid #2a5090",
    color: "#c09060",
    padding: "4px 10px",
    borderRadius: 6,
    cursor: "pointer",
    fontSize: 13,
  },
  btnReglas: {
    background: "none",
    border: "1px solid #ffffff",
    color: "#ffffff",
    padding: "4px 10px",
    borderRadius: 6,
    cursor: "pointer",
    fontSize: 12,
    fontFamily: "'Inter', sans-serif",
    fontWeight: "bold",
  },
  // Marcador
  marcador: {
    display: "flex",
    background: "linear-gradient(180deg, #0e1e3a 0%, #0b1c38 100%)",
    borderBottom: "3px solid #ffffff",
    padding: "12px 8px",
    gap: 8,
  },
  equipo: {
    flex: 1,
    textAlign: "center",
    padding: "8px 4px",
  },
  equipoLeft: {},
  equipoRight: {},
  nombreEquipo: {
    background: "none",
    border: "none",
    color: "#ffffff",
    fontSize: 12,
    cursor: "pointer",
    fontFamily: "'Inter', sans-serif",
    fontWeight: "600",
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  editRow: {
    display: "flex",
    gap: 4,
    justifyContent: "center",
    alignItems: "center",
  },
  inputNombre: {
    background: "#1a3058",
    border: "1px solid #e8b84b",
    color: "#ffffff",
    padding: "4px 6px",
    borderRadius: 4,
    width: 80,
    fontSize: 13,
    fontFamily: "'Inter', sans-serif",
  },
  btnOk: {
    background: "linear-gradient(135deg, #ffffff, #e0e0e0)",
    border: "none",
    color: "#0b1c38",
    padding: "4px 8px",
    borderRadius: 4,
    cursor: "pointer",
    fontWeight: "bold",
  },
  puntajeBig: {
    fontSize: 44,
    fontWeight: "700",
    lineHeight: 1,
    color: "#ffffff",
    margin: "4px 0",
  },
  barraContainer: {
    height: 6,
    background: "#1a3058",
    borderRadius: 3,
    overflow: "hidden",
    margin: "4px 8px",
  },
  barra: {
    height: "100%",
    borderRadius: 3,
    transition: "width 0.5s ease",
  },
  puntajeSub: {
    fontSize: 28,
    fontWeight: "700",
    color: "#4a7aaa",
    lineHeight: 1,
  },
  // Menu
  menuContainer: {
    flex: 1,
    padding: "16px",
    display: "flex",
    flexDirection: "column",
    gap: 12,
  },
  btnNueva: {
    background: "linear-gradient(135deg, #ffffff, #e0e0e0)",
    border: "none",
    color: "#0b1c38",
    padding: "16px",
    borderRadius: 10,
    fontSize: 18,
    fontWeight: "bold",
    cursor: "pointer",
    letterSpacing: 1,
    fontFamily: "'Inter', sans-serif",
    width: "100%",
  },
  btnReiniciar: {
    background: "none",
    border: "1px solid #2a5090",
    color: "#6a90c0",
    padding: "10px",
    borderRadius: 8,
    fontSize: 14,
    cursor: "pointer",
    fontFamily: "'Inter', sans-serif",
    marginTop: "auto",
  },
  // Historial
  historial: {
    background: "#0e1e3a",
    borderRadius: 8,
    padding: "10px 12px",
  },
  histTitulo: {
    fontSize: 12,
    color: "#6a90c0",
    textTransform: "uppercase",
    letterSpacing: 2,
    margin: "0 0 8px",
  },
  histItem: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "5px 0",
    borderBottom: "1px solid #3a2c1a",
    fontSize: 13,
  },
  histDetalle: {
    color: "#90b8e0",
    fontSize: 12,
  },
  histPuntaje: {
    color: "#ffffff",
    fontWeight: "bold",
    fontSize: 14,
  },
  // Panel jugada
  panelJugada: {
    flex: 1,
    display: "flex",
    flexDirection: "column",
    padding: "12px 12px 0",
    gap: 8,
    overflowY: "auto",
  },
  tabs: {
    display: "flex",
    gap: 6,
  },
  tab: {
    flex: 1,
    background: "#0e1e3a",
    border: "1px solid #2a5090",
    color: "#6a90c0",
    padding: "10px",
    borderRadius: 8,
    cursor: "pointer",
    fontSize: 14,
    fontFamily: "'Inter', sans-serif",
  },
  tabActive: {
    background: "#1a3058",
    border: "1px solid #e8b84b",
    color: "#ffffff",
    fontWeight: "bold",
  },
  seccion: {
    display: "flex",
    flexDirection: "column",
    gap: 10,
    flex: 1,
  },
  cadena: {
    background: "#0e1e3a",
    borderRadius: 8,
    padding: "8px 12px",
    display: "flex",
    flexWrap: "wrap",
    gap: 4,
    alignItems: "center",
    minHeight: 36,
  },
  cadenaItem: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "bold",
  },
  cadenaFlecha: {
    color: "#2a5090",
    fontWeight: "normal",
  },
  instruccion: {
    fontSize: 12,
    color: "#6a90c0",
    textTransform: "uppercase",
    letterSpacing: 0.3,
    margin: 0,
  },
  equiposRow: {
    display: "flex",
    gap: 8,
  },
  equipoCol: {
    flex: 1,
    background: "#0e1e3a",
    borderRadius: 8,
    padding: "8px",
    display: "flex",
    flexDirection: "column",
    gap: 6,
  },
  equipoLabel: {
    fontSize: 11,
    color: "#ffffff",
    textTransform: "uppercase",
    letterSpacing: 0.3,
    margin: 0,
    textAlign: "center",
    fontWeight: "bold",
  },
  cantoGrid: {
    display: "flex",
    flexDirection: "column",
    gap: 5,
  },
  btnCanto: {
    background: "#1a3058",
    border: "1px solid #2a5090",
    color: "#ffffff",
    padding: "8px 6px",
    borderRadius: 6,
    cursor: "pointer",
    fontSize: 12,
    fontFamily: "'Inter', sans-serif",
    transition: "all 0.15s",
  },
  btnDisabled: {
    opacity: 0.3,
    cursor: "not-allowed",
  },
  respuestaRow: {
    display: "flex",
    flexDirection: "column",
    gap: 6,
  },
  botonesRespuesta: {
    display: "flex",
    gap: 6,
  },
  btnNoQuiero: {
    flex: 1,
    background: "#0a2040",
    border: "1px solid #8a2020",
    color: "#7ab8e0",
    padding: "10px 6px",
    borderRadius: 8,
    cursor: "pointer",
    fontSize: 12,
    fontFamily: "'Inter', sans-serif",
    fontWeight: "bold",
  },
  btnSonBuenas: {
    flex: 1,
    background: "#0a2040",
    border: "1px solid #206040",
    color: "#75d4a0",
    padding: "10px 6px",
    borderRadius: 8,
    cursor: "pointer",
    fontSize: 11,
    fontFamily: "'Inter', sans-serif",
    fontWeight: "bold",
  },
  ganadorSection: {
    display: "flex",
    flexDirection: "column",
    gap: 6,
    background: "#0e1e3a",
    borderRadius: 8,
    padding: "10px",
  },
  botonesGanador: {
    display: "flex",
    gap: 6,
  },
  btnGanador: {
    flex: 1,
    background: "#1a3058",
    border: "2px solid #e8b84b",
    color: "#ffffff",
    padding: "12px 6px",
    borderRadius: 8,
    cursor: "pointer",
    fontSize: 13,
    fontFamily: "'Inter', sans-serif",
    fontWeight: "bold",
  },
  cerradoBox: {
    background: "#0a2040",
    border: "1px solid #2a5020",
    borderRadius: 8,
    padding: "10px 12px",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
  },
  cerradoBadge: {
    color: "#75d4a0",
    fontSize: 13,
    fontWeight: "bold",
  },
  btnEditar: {
    background: "none",
    border: "1px solid #2a5020",
    color: "#4090b0",
    padding: "4px 8px",
    borderRadius: 4,
    cursor: "pointer",
    fontSize: 11,
  },
  turnoIndicador: {
    background: "#0a1e3a",
    border: "1px solid #2a4a6a",
    borderRadius: 8,
    padding: "8px 12px",
    textAlign: "center",
  },
  turnoTexto: {
    color: "#a8d4f0",
    fontSize: 13,
  },
  equipoColBloqueado: {
    opacity: 0.4,
  },
  btnSaltear: {
    background: "none",
    border: "1px dashed #5a3a0a",
    color: "#6a90c0",
    padding: "10px",
    borderRadius: 8,
    cursor: "pointer",
    fontSize: 13,
    fontFamily: "'Inter', sans-serif",
    textAlign: "center",
    marginTop: 4,
  },
  // Resumen
  resumen: {
    background: "#0f2040",
    border: "1px solid #5a4010",
    borderRadius: 8,
    padding: "10px 12px",
  },
  resumenTitulo: {
    fontSize: 11,
    color: "#6a90c0",
    textTransform: "uppercase",
    letterSpacing: 1,
    margin: "0 0 6px",
  },
  resumenRow: {
    display: "flex",
    gap: 8,
    flexWrap: "wrap",
  },
  resumenChip: {
    padding: "4px 10px",
    borderRadius: 20,
    fontSize: 13,
    fontWeight: "bold",
  },
  // Botones finales
  botonesFinales: {
    display: "flex",
    gap: 8,
    padding: "12px 0",
    position: "sticky",
    bottom: 0,
    background: "#0b1c38",
    borderTop: "1px solid #3a2c1a",
    marginTop: 8,
  },
  btnCancelar: {
    flex: 1,
    background: "none",
    border: "1px solid #2a5090",
    color: "#6a90c0",
    padding: "12px",
    borderRadius: 8,
    cursor: "pointer",
    fontSize: 14,
    fontFamily: "'Inter', sans-serif",
  },
  btnConfirmar: {
    flex: 2,
    background: "linear-gradient(135deg, #ffffff, #e0e0e0)",
    border: "none",
    color: "#0b1c38",
    padding: "12px",
    borderRadius: 8,
    cursor: "pointer",
    fontSize: 15,
    fontWeight: "bold",
    fontFamily: "'Inter', sans-serif",
  },
  // Ganador pantalla
  ganadorPantalla: {
    flex: 1,
    display: "flex",
    flexDirection: "column",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
    gap: 12,
  },
  ganadorEmoji: {
    fontSize: 72,
    lineHeight: 1,
  },
  ganadorNombre: {
    fontSize: 32,
    fontWeight: "bold",
    color: "#ffffff",
    letterSpacing: 2,
    textTransform: "uppercase",
    margin: 0,
  },
  ganadorSub: {
    fontSize: 16,
    color: "#90b8e0",
    margin: 0,
  },
  ganadorScore: {
    fontSize: 28,
    color: "#ffffff",
    fontWeight: "bold",
    margin: "8px 0",
  },
  adBanner: {
    borderTop: "1px solid #1a3a6a",
    background: "#070f20",
    padding: "6px 12px 10px",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: 4,
    flexShrink: 0,
  },
  adLabel: {
    fontSize: 9,
    color: "#2a4a6a",
    textTransform: "uppercase",
    letterSpacing: 1,
  },
  adContent: {
    width: "100%",
    maxWidth: 320,
    height: 50,
    background: "#0b1c38",
    border: "1px dashed #2a5090",
    borderRadius: 6,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    padding: "0 14px",
  },
  adIcon: { fontSize: 20 },
  adTitle: {
    margin: 0,
    fontSize: 13,
    fontWeight: "600",
    color: "#c8ddf5",
  },
  adSub: {
    margin: 0,
    fontSize: 10,
    color: "#4a7aaa",
  },
};
