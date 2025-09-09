import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { 
  getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, onAuthStateChanged 
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { 
  getFirestore, doc, setDoc, serverTimestamp, getDocs, collection, updateDoc, onSnapshot 
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// --- Configuración Firebase ---
const firebaseConfig = {
  apiKey: "AIzaSyChh5asfxEgYPZMtZqZfcSdJcZhoN-Fkzs",
  authDomain: "formulario-ef2ea.firebaseapp.com",
  projectId: "formulario-ef2ea",
  storageBucket: "formulario-ef2ea.appspot.com",
  messagingSenderId: "618458417613",
  appId: "1:618458417613:web:3d6b5669609d80808c9c84",
  measurementId: "G-4MXF9R3KKV"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// --- UI: Tabs ---
const tabs = document.querySelectorAll(".tab");
const regForm = document.querySelector("#formRegistro");
const logForm = document.querySelector("#formLogin");
const estado = document.querySelector("#estado");

tabs.forEach(t => t.addEventListener("click", () => {
  tabs.forEach(x => x.classList.remove("active"));
  t.classList.add("active");
  const target = document.querySelector(t.dataset.target);
  [regForm, logForm].forEach(f => f.classList.remove("active"));
  target.classList.add("active");
  estado.textContent = "";
}));

// --- Registro ---
const regNombre = document.querySelector("#regNombre");
const regEdad = document.querySelector("#regEdad");
const regEmail = document.querySelector("#regEmail");
const regPass = document.querySelector("#regPass");
const btnRegistro = document.querySelector("#btnRegistro");
const msgRegistro = document.querySelector("#msgRegistro");

regForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  msgRegistro.textContent = "";
  msgRegistro.className = "msg";

  const nombre = regNombre.value.trim();
  const edad = parseInt(regEdad.value, 10);
  const email = regEmail.value.trim().toLowerCase();
  const pass = regPass.value;

  if (!nombre || !email || !pass || !Number.isInteger(edad) || edad < 0 || edad > 120) {
    msgRegistro.textContent = "Completa todos los campos correctamente.";
    msgRegistro.classList.add("err");
    return;
  }

  btnRegistro.disabled = true;

  try {
    const cred = await createUserWithEmailAndPassword(auth, email, pass);
    const uid = cred.user.uid;

    await setDoc(doc(db, "usuarios", uid), {
      nombre,
      edad,
      email,
      creadoEn: serverTimestamp()
    });

    msgRegistro.textContent = "Registro exitoso. Ya puedes iniciar sesión.";
    msgRegistro.classList.add("ok");
    regForm.reset();
    alert("¡Registro exitoso! Ya puedes iniciar sesión.");
  } catch (err) {
    const map = {
      "auth/email-already-in-use": "Este correo ya está en uso.",
      "auth/invalid-email": "Correo inválido.",
      "auth/weak-password": "La contraseña es muy débil.",
    };
    msgRegistro.textContent = map[err.code] || `Error: ${err.message}`;
    msgRegistro.classList.add("err");
    alert(msgRegistro.textContent);
  } finally {
    btnRegistro.disabled = false;
  }
});

// --- Login ---
const logEmail = document.querySelector("#logEmail");
const logPass = document.querySelector("#logPass");
const btnLogin = document.querySelector("#btnLogin");
const msgLogin = document.querySelector("#msgLogin");

logForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  msgLogin.textContent = "";
  msgLogin.className = "msg";
  btnLogin.disabled = true;

  try {
    await signInWithEmailAndPassword(auth, logEmail.value.trim().toLowerCase(), logPass.value);
    msgLogin.textContent = "Sesión iniciada correctamente.";
    msgLogin.classList.add("ok");
    logForm.reset();
    alert("¡Sesión iniciada correctamente!");
  } catch (err) {
    const map = {
      "auth/invalid-credential": "Credenciales inválidas.",
      "auth/user-not-found": "Usuario no registrado.",
      "auth/wrong-password": "Contraseña incorrecta.",
      "auth/too-many-requests": "Demasiados intentos. Espera un momento."
    };
    msgLogin.textContent = map[err.code] || `Error: ${err.message}`;
    msgLogin.classList.add("err");
    alert(msgLogin.textContent);
  } finally {
    btnLogin.disabled = false;
  }
});

// --- Estado de autenticación ---
let usuarioActual = null;
onAuthStateChanged(auth, (user) => {
  usuarioActual = user;
  if (user) {
    estado.innerHTML = `<span class="ok">Conectado: ${user.email}</span>`;
    cargarUsuarios();
  } else {
    estado.innerHTML = `<span class="err">No autenticado</span>`;
    document.getElementById("usuarios").innerHTML = "";
    document.getElementById("tablero").style.display = "none";
    if (unsubscribePartida) unsubscribePartida();
  }
});

// --- Juego 3 en raya en tiempo real ---
let rival = null;
let partidaId = null;
let tablero = Array(9).fill("");
let turnoActual = "X";
let jugadorX = null;
let jugadorO = null;
let partidaRef = null;
let unsubscribePartida = null;

// Mostrar usuarios registrados (excepto el actual)
async function cargarUsuarios() {
  const usuariosDiv = document.getElementById("usuarios");
  usuariosDiv.innerHTML = "Cargando usuarios...";
  const snapshot = await getDocs(collection(db, "usuarios"));
  const lista = [];
  snapshot.forEach(docu => {
    const data = docu.data();
    if (usuarioActual && data.email !== usuarioActual.email) {
      lista.push(`<button class="btnRival" data-email="${data.email}" data-nombre="${data.nombre}">${data.nombre} (${data.email})</button>`);
    }
  });
  usuariosDiv.innerHTML = lista.length ? lista.join("<br>") : "No hay otros usuarios disponibles.";
  document.querySelectorAll(".btnRival").forEach(btn => {
    btn.onclick = () => iniciarPartida(btn.dataset.email, btn.dataset.nombre);
  });
}

// Iniciar partida en Firestore
async function iniciarPartida(emailRival, nombreRival) {
  rival = emailRival;
  jugadorX = usuarioActual.email;
  jugadorO = rival;
  tablero = Array(9).fill("");
  turnoActual = "X";
  partidaId = `${jugadorX}_${jugadorO}`;
  partidaRef = doc(db, "partidas", partidaId);

  await setDoc(partidaRef, {
    jugadorX,
    jugadorO,
    tablero,
    turno: turnoActual,
    estado: "jugando",
    creadoEn: new Date().toISOString()
  });

  document.getElementById("tablero").style.display = "block";
  document.getElementById("reiniciar").style.display = "none";
  escucharPartida();
  alert(`¡Partida iniciada!\nX: ${jugadorX}\nO: ${nombreRival} (${jugadorO})`);
}

// Escuchar cambios en la partida en tiempo real
function escucharPartida() {
  if (unsubscribePartida) unsubscribePartida();
  unsubscribePartida = onSnapshot(partidaRef, (snap) => {
    if (!snap.exists()) return;
    const data = snap.data();
    tablero = data.tablero;
    turnoActual = data.turno;
    mostrarTablero();
    const ganador = verificarGanador();
    if (ganador) {
      document.getElementById("turno").textContent = ganador === "Empate" ? "¡Empate!" : `¡Ganador: ${ganador} (${ganador === "X" ? jugadorX : jugadorO})!`;
      document.getElementById("reiniciar").style.display = "block";
    }
  });
}

// Mostrar tablero y lógica de juego en tiempo real
function mostrarTablero() {
  const grid = document.getElementById("grid");
  grid.innerHTML = "";
  tablero.forEach((celda, i) => {
    const btn = document.createElement("button");
    btn.textContent = celda;
    btn.style.height = "60px";
    btn.style.fontSize = "2em";
    // Solo puede jugar el usuario cuyo turno corresponde
    btn.disabled = !!celda || verificarGanador() || !puedeJugar();
    btn.onclick = () => jugar(i);
    grid.appendChild(btn);
  });
  document.getElementById("turno").textContent = `Turno: ${turnoActual} (${turnoActual === "X" ? jugadorX : jugadorO})`;
}

// Verifica si el usuario actual puede jugar
function puedeJugar() {
  if (!usuarioActual) return false;
  if (turnoActual === "X" && usuarioActual.email === jugadorX) return true;
  if (turnoActual === "O" && usuarioActual.email === jugadorO) return true;
  // Si eres moderador, puedes jugar en cualquier turno
  if (usuarioActual.email === "moderador@tusitio.com") return true;
  return false;
}

// Jugar movimiento y guardar en Firestore
async function jugar(idx) {
  if (tablero[idx] || verificarGanador() || !puedeJugar()) return;
  tablero[idx] = turnoActual;
  turnoActual = turnoActual === "X" ? "O" : "X";
  await updateDoc(partidaRef, {
    tablero,
    turno: turnoActual
  });
}

// Verificar ganador
function verificarGanador() {
  const lineas = [
    [0,1,2],[3,4,5],[6,7,8],
    [0,3,6],[1,4,7],[2,5,8],
    [0,4,8],[2,4,6]
  ];
  for (const l of lineas) {
    const [a,b,c] = l;
    if (tablero[a] && tablero[a] === tablero[b] && tablero[a] === tablero[c]) {
      return tablero[a];
    }
  }
  if (tablero.every(c => c)) return "Empate";
  return null;
}

// Reiniciar partida
document.getElementById("reiniciar").onclick = async () => {
  tablero = Array(9).fill("");
  turnoActual = "X";
  await updateDoc(partidaRef, {
    tablero,
    turno: turnoActual
  });
  document.getElementById("reiniciar").style.display = "none";
  document.getElementById("turno").textContent = `Turno: X (${jugadorX})`;
};