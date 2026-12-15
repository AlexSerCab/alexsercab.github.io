/* MISIONES — app web estática (PWA).
 * Datos en localStorage, con namespace por usuario.
 * El client ID de Google de abajo es PÚBLICO por diseño.
 * La llave de Mapbox NO va en este archivo: cada usuario pone su propia
 * llave pública (pk.) en la app y se guarda solo en su navegador. */

'use strict';

var GOOGLE_CLIENT_ID = '25886474857-fq0vdv43ubba1giigjtkfpg4rrj7qgc1.apps.googleusercontent.com';
var MAPBOX_KEY_STORAGE = 'misiones:mapboxKey';
var mapboxKey = ''; /* Llave pública (pk.) del usuario, solo en su navegador. */

/* ---------------- Categorías (0.1.0) ----------------
 * Las categorías son DATOS del usuario, no tipos fijos en el código:
 * viven en localStorage ('misiones:categories'), una por usuario y
 * dispositivo. Las 4 base siempre existen (con y sin sesión). Las
 * listas de Google Tasks y los calendarios crean su categoría al
 * leerse, sin reemplazar nunca las 4 base. Cada categoría tiene id
 * (slug del nombre), nombre, icono (de la biblioteca de 20) y color.
 * Las misiones guardan solo el id de su categoría. Las listas de
 * compras/súper NO crean categoría aparte: sus tareas van al botín
 * de "Hacer el súper", cuya categoría es la base Lista de Compras. */
var CATEGORIES_STORAGE = 'misiones:categories';
/* Categorías eliminadas (0.5.0): sus slugs, para que la importación no
   las vuelva a crear (mismo criterio que los títulos descartados de la
   0.4.0). Las misiones de una categoría eliminada pasan a Misiones
   Principales, también al importar. Recrearla a mano con CREAR
   CATEGORÍA la quita de esta lista. */
var DELETED_CATEGORIES_STORAGE = 'misiones:deletedCategories';
var deletedCategories = []; /* slugs de categorías eliminadas */
function loadDeletedCategories() {
  try {
    var raw = localStorage.getItem(DELETED_CATEGORIES_STORAGE);
    deletedCategories = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(deletedCategories)) deletedCategories = [];
  } catch (e) { deletedCategories = []; }
}
function saveDeletedCategories() {
  try { localStorage.setItem(DELETED_CATEGORIES_STORAGE, JSON.stringify(deletedCategories)); } catch (e) { /* Ignorar. */ }
}
function isCategoryDeleted(id) { return deletedCategories.indexOf(id) !== -1; }
var BASE_CATEGORIES = [
  { id: 'misiones-principales', name: 'Misiones Principales', icon: 'estrella', color: '#FF2D78' },
  { id: 'misiones-secundarias', name: 'Misiones Secundarias', icon: 'lista', color: '#2D7DFF' },
  { id: 'casa', name: 'Casa', icon: 'casa', color: '#FFD60A' },
  /* 0.1.1 (8 dic 2026, Alex): Lista de Compras en verde billete estilo
     dinero de GTA (#85BB65), no el verde brillante anterior. */
  { id: 'lista-de-compras', name: 'Lista de Compras', icon: 'carrito', color: '#85BB65' }
];
var CATEGORY_COLOR_PALETTE = ['#FF8A3D', '#19D3C5', '#4F8CFF', '#8B3DFF', '#FF5C8A', '#FFC93D', '#FF3B30', '#2ECC71'];
/* Colores fijos por icono (0.1.1, 8 dic 2026, Alex): Finanzas (billete)
   siempre morado estilo "buckme" de GTA (#8B3DFF), nunca un color de
   la paleta al azar. */
var CATEGORY_ICON_COLORS = { finanzas: '#8B3DFF' };
var LEGACY_TYPE_MAP = { tramite: 'misiones-secundarias', compras: 'lista-de-compras' };
/* trabajo y casa ya son su propio slug: solo hay que asegurar que la
   categoría "Trabajo" exista. */
var categories = [];
var iconPickerCatId = null; /* Categoría cuyo icono se está editando. */

function slugifyCategory(name) {
  var s = (name || '').toLowerCase();
  try { s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (e) { /* Sin normalize: seguir. */ }
  s = s.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return s || 'categoria';
}

/* Minúsculas sin acentos, para comparar nombres con las palabras clave. */
function normKey(s) {
  var t = (s || '').toLowerCase();
  try { t = t.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (e) { /* Seguir. */ }
  return t;
}

/* Icono automático por nombre de lista o calendario: primera palabra
   clave que aparezca, en el orden de CATEGORY_ICON_KEYWORDS. */
function iconForName(name) {
  var t = normKey(name);
  for (var i = 0; i < CATEGORY_ICON_KEYWORDS.length; i++) {
    var entry = CATEGORY_ICON_KEYWORDS[i];
    for (var j = 0; j < entry[1].length; j++) {
      if (t.indexOf(entry[1][j]) !== -1) return entry[0];
    }
  }
  return 'etiqueta';
}

function loadCategories() {
  var stored = [];
  try {
    var raw = localStorage.getItem(CATEGORIES_STORAGE);
    stored = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(stored)) stored = [];
  } catch (e) { stored = []; }
  categories = [];
  /* 0.4.0: el ORDEN GUARDADO manda (el usuario puede reordenar, bases
     incluidas). Se recorre lo guardado en su orden: las bases con sus
     valores base (icono guardado si se cambió) y las extras con sus
     valores guardados. Las bases que falten (p. ej. versión nueva con
     otra base) se añaden al final, en orden base. Antes se reconstruía
     base-primero en orden fijo y cualquier reorden se perdía al recargar. */
  stored.forEach(function (s) {
    if (!s || !s.id || !s.name) return;
    if (categoryById(s.id)) return;
    var b = null;
    BASE_CATEGORIES.forEach(function (x) { if (x.id === s.id) b = x; });
    if (b) {
      /* 0.6.0: el nombre y el color guardados mandan sobre los valores
         base (el usuario puede renombrar y cambiar de color también las
         4 base); el color elegido a mano gana sobre el base. Si nunca se
         editaron, lo guardado ya es el valor base, así que no cambia
         nada para nadie. */
      categories.push({
        id: b.id,
        name: s.name || b.name,
        icon: s.icon || b.icon,
        color: (s.colorSet && s.color) ? s.color : b.color,
        colorSet: !!s.colorSet,
        base: true,
        hidden: !!s.hidden /* 0.5.0: la oculta sigue oculta al recargar. */
      });
    } else {
      /* 0.1.1: el color fijo por icono (p. ej. Finanzas morado) gana
         sobre el guardado, para migrar las creadas en la 0.1.0. 0.6.0:
         si el usuario eligió un color a mano (colorSet), ese gana
         sobre el fijo por icono. */
      var extraIcon = s.icon || iconForName(s.name);
      categories.push({
        id: s.id,
        name: s.name,
        icon: extraIcon,
        color: (s.colorSet && s.color) ? s.color : (CATEGORY_ICON_COLORS[extraIcon] || s.color || CATEGORY_COLOR_PALETTE[0]),
        colorSet: !!s.colorSet,
        base: false,
        hidden: !!s.hidden /* 0.5.0: la oculta sigue oculta al recargar. */
      });
    }
  });
  BASE_CATEGORIES.forEach(function (b) {
    if (!categoryById(b.id)) {
      categories.push({
        id: b.id,
        name: b.name,
        icon: b.icon,
        color: b.color,
        base: true
      });
    }
  });
  saveCategories();
}

function saveCategories() {
  try {
    localStorage.setItem(CATEGORIES_STORAGE, JSON.stringify(categories));
  } catch (e) {
    noteInline('note-cat', 'NO SE PUDIERON GUARDAR LAS CATEGORÍAS EN ESTE DISPOSITIVO (ALMACENAMIENTO LLENO O BLOQUEADO).');
  }
}

function categoryById(id) {
  for (var i = 0; i < categories.length; i++) {
    if (categories[i].id === id) return categories[i];
  }
  return null;
}

/* ¿La categoría está oculta? (0.5.0) Una categoría oculta no aparece en
   la leyenda/filtros ni en el selector del formulario, y sus misiones
   no aparecen en la lista, el mapa ni los conteos — igual que ocultar
   una misión, pero a todo el grupo. */
function isCategoryHidden(id) {
  var c = categoryById(id);
  return !!c && !!c.hidden;
}

/* Crea la categoría si no existe (con icono automático y el siguiente
   color de la paleta) y la devuelve; nunca borra ni reemplaza nada. */
function ensureCategory(name, iconId) {
  var n = (name || '').trim() || 'Sin nombre';
  var id = slugifyCategory(n);
  var c = categoryById(id);
  if (c) return c;
  var extras = 0;
  categories.forEach(function (x) { if (!x.base) extras++; });
  /* 0.1.1: el color fijo por icono (p. ej. Finanzas morado) gana
     sobre la paleta. */
  var icon = iconId || iconForName(n);
  c = {
    id: id,
    name: n,
    icon: icon,
    color: CATEGORY_ICON_COLORS[icon] || CATEGORY_COLOR_PALETTE[extras % CATEGORY_COLOR_PALETTE.length],
    base: false
  };
  categories.push(c);
  saveCategories();
  return c;
}

function categoryLabel(id) {
  var c = categoryById(id);
  return c ? c.name.toUpperCase() : (id || '').toUpperCase();
}

function categoryColor(id) {
  var c = categoryById(id);
  return c ? c.color : '#ffffff';
}

function categoryIcon(id) {
  var c = categoryById(id);
  var iconId = c ? c.icon : 'etiqueta';
  return CATEGORY_ICONS[iconId] || CATEGORY_ICONS.etiqueta;
}

function setCategoryIcon(catId, iconId) {
  var cat = categoryById(catId);
  if (!cat || !CATEGORY_ICONS[iconId]) return;
  cat.icon = iconId;
  saveCategories();
  renderCategorySettings();
}

/* ---------------- Editor de categoría: nombre y color (0.6.0) ----------------
 * Un solo botón EDITAR en la sección (corrección de Alex 8 dic 2026:
 * sin lápiz por fila) pone la lista en modo edición: tocar una
 * categoría abre un panel en el cajón con el nombre, una paleta de
 * colores (los que ya usa la app) y el acceso al selector de icono que
 * ya existe. El color y el icono se aplican al tocarlos (igual que el
 * picker de icono); el nombre se guarda con GUARDAR.
 * Renombrar NO cambia el id: el import busca la categoría por el slug
 * del nombre de la lista o el calendario (ensureCategory y
 * categoryIdForImport → categoryById(slug)), y ese slug sigue siendo el
 * id de la categoría renombrada, así que el import la encuentra, no
 * crea otra ni restaura el nombre viejo. No hace falta un mapa de
 * renombres aparte: el id es la clave en todo (misiones, filtros,
 * eliminadas, orden guardado). */
var catEditorId = null; /* Categoría que se está editando. */
/* Colores del editor: los 4 de las base + la paleta de extras. */
var CATEGORY_EDITOR_COLORS = ['#FF2D78', '#2D7DFF', '#FFD60A', '#85BB65'].concat(CATEGORY_COLOR_PALETTE);

function openCategoryEditor(catId, focusField) {
  var cat = categoryById(catId);
  if (!cat) return;
  catEditorId = catId;
  var input = $('cat-edit-name');
  if (input) input.value = cat.name;
  renderCatEditColors();
  var picker = $('icon-picker');
  if (picker) picker.hidden = true; /* No dos paneles a la vez. */
  var ed = $('cat-editor');
  if (ed) {
    ed.hidden = false;
    /* 0.4.0 (bug 0.3.0): el editor vive dentro del cajón con scroll; si
       está bajo el pliegue, bajar hasta él para que quede visible. */
    if (ed.scrollIntoView) { try { ed.scrollIntoView({ block: 'nearest' }); } catch (e) { /* Seguir. */ } }
  }
  /* 0.15.3: el lápiz deja el nombre listo para escribir. */
  if (focusField === 'name' && input) {
    try { input.focus(); input.select(); } catch (e) { /* Seguir. */ }
  }
}

function renderCatEditColors() {
  var box = $('cat-edit-colors');
  if (!box) return;
  var cat = categoryById(catEditorId);
  box.innerHTML = '';
  CATEGORY_EDITOR_COLORS.forEach(function (color) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'cat-color-swatch' + (cat && cat.color === color ? ' active' : '');
    b.style.background = color;
    b.setAttribute('aria-label', color);
    b.title = color;
    b.addEventListener('click', function () { setCategoryColor(catEditorId, color); });
    box.appendChild(b);
  });
}

/* El color se aplica al tocarlo (igual que el icono en el picker); se
   marca colorSet para que loadCategories() no lo pise con el color
   fijo por icono (p. ej. Finanzas morado) al recargar. */
function setCategoryColor(catId, color) {
  var cat = categoryById(catId);
  if (!cat) return;
  cat.color = color;
  cat.colorSet = true;
  saveCategories();
  renderCatEditColors();
  renderCategorySettings();
  renderAll();
}

function saveCategoryName() {
  var cat = categoryById(catEditorId);
  if (!cat) return;
  var input = $('cat-edit-name');
  var name = input ? (input.value || '').trim() : '';
  if (!name) { noteInline('note-cat', 'EL NOMBRE NO PUEDE QUEDAR VACÍO.'); return; }
  var dup = null;
  categories.forEach(function (x) {
    if (x.id !== cat.id && normKey(x.name) === normKey(name)) dup = x;
  });
  if (dup) { noteInline('note-cat', 'YA EXISTE UNA CATEGORÍA CON ESE NOMBRE.'); return; }
  cat.name = name;
  saveCategories();
  closeCategoryEditor();
  renderCategorySettings();
  renderAll();

}

function closeCategoryEditor() {
  catEditorId = null;
  var ed = $('cat-editor');
  if (ed) ed.hidden = true;
}

/* Modo edición de categorías (0.6.0, corrección de Alex 8 dic 2026: un
   solo botón EDITAR, sin lápiz por fila; como el modo Editar de
   misiones de la 0.4.0). En modo edición, tocar una categoría abre el
   editor (nombre y color); sin él, tocarla abre el selector de icono
   como siempre. Cerrar el editor no apaga el modo (se puede editar otra
   categoría); TERMINAR sí. */
var categoryEditMode = false;
var catSelected = {}; /* id -> true: selección múltiple en modo REORGANIZAR (0.15.3). */
function toggleCategoryEditMode() {
  categoryEditMode = !categoryEditMode;
  var btn = $('btn-cat-edit-mode');
  if (btn) {
    btn.textContent = categoryEditMode ? 'TERMINAR' : 'REORGANIZAR';
    btn.classList.toggle('btn-primary', categoryEditMode);
  }
  if (!categoryEditMode) {
    closeCategoryEditor();
    catSelected = {};
  }
  renderCategorySettings();
}
function catSelectedIds() {
  return Object.keys(catSelected).filter(function (id) { return catSelected[id]; });
}
function toggleCatSelected(id) {
  if (catSelected[id]) delete catSelected[id]; else catSelected[id] = true;
  renderCategorySettings();
}
/* Barra de REORGANIZAR (0.15.3): contador "N SELECCIONADAS" y botones
   OCULTAR/ELIMINAR. OCULTAR con cualquier selección no vacía; ELIMINAR
   solo si no hay ninguna categoría base seleccionada (las 4 base solo
   se ocultan, nunca se eliminan). */
function updateCatReorgButtons() {
  var actions = $('cat-reorg-actions');
  if (actions) actions.hidden = !categoryEditMode;
  var sel = catSelectedIds();
  var countEl = $('cat-sel-count');
  if (countEl) countEl.textContent = sel.length + (sel.length === 1 ? ' SELECCIONADA' : ' SELECCIONADAS');
  /* 0.15.4: el contador va DEBAJO de los botones (no a su altura):
     se muestra solo en modo REORGANIZAR. */
  if (countEl) countEl.hidden = !categoryEditMode;
  var hideBtn = $('btn-cat-hide-sel');
  if (hideBtn) hideBtn.disabled = sel.length === 0;
  var delBtn = $('btn-cat-del-sel');
  if (delBtn) {
    var hasBase = sel.some(function (id) { var c = categoryById(id); return c && c.base; });
    delBtn.disabled = sel.length === 0 || hasBase;
  }
}
function hideSelectedCategories() {
  var sel = catSelectedIds();
  if (!sel.length) return;
  sel.forEach(function (id) {
    var c = categoryById(id);
    if (c && !c.hidden) {
      c.hidden = true;
      if (filter === id) filter = 'todas';
    }
  });
  saveCategories();
  catSelected = {};
  renderCategorySettings();
  renderAll();
}

/* Migración (0.1.0): los tipos viejos se reasignan a su categoría
   nueva y se asegura que exista la categoría de cada misión guardada,
   para que ninguna pierda su tipo. */
function migrateMissionTypes() {
  var changed = false;
  missions.forEach(function (m) {
    if (!m.type) { m.type = 'misiones-principales'; changed = true; return; }
    var mapped = LEGACY_TYPE_MAP[m.type];
    if (mapped) { m.type = mapped; changed = true; }
    /* 0.5.0: una misión cuya categoría fue eliminada no la recrea: pasa
       a Misiones Principales (igual que al eliminar la categoría). */
    if (isCategoryDeleted(m.type)) { m.type = 'misiones-principales'; changed = true; return; }
    if (!categoryById(m.type)) {
      ensureCategory(m.type === 'trabajo' ? 'Trabajo' : m.type);
    }
  });
  if (changed) saveMissions();
}
var XP_PER_MISSION = 150;
var XP_PER_ITEM = 10;
var XP_SUPER_BONUS = 100;
var MAP_CENTER = [-97.85, 22.22]; /* Tampico / Madero: centro inicial del mapa al abrir (0.0.18: ya no es el respaldo de búsqueda sin GPS). */
/* Zoom mínimo para mostrar las tarjetas de misión sobre el mapa
   (8 dic 2026, pedido de Alex): al alejar más, las tarjetas se ocultan
   porque a esa distancia ya no aportan nada. El zoom inicial es 12. */
var MIN_CARD_ZOOM = 12;
/* Niveles de tarjeta por zoom (0.15.15, reporte de Alex 14 dic: a zoom
   medio cinco tarjetas completas se encimaban y no se leía ninguna):
   zoom < 12 solo pines (como siempre); 12 a <14 etiqueta corta
   (título + distancia); >= 14 tarjeta completa. La misión
   seleccionada siempre va completa desde zoom 12. Encima de los
   niveles corre la anti-colisión de positionMapCards: lo que se
   encimaría con algo ya visible baja un nivel (tarjeta -> etiqueta
   -> solo pin); lo que cabe se queda, varias a la vez (Alex rechazó
   «una sola tarjeta a la vez» en 0.15.4). */
var FULL_CARD_ZOOM = 14;
/* Agrupamiento de misiones en el mismo lugar (0.15.16, reporte de
   Alex 14 dic: dos misiones en Altama, solo se veía una). Se agrupa
   por ESPACIO EN PANTALLA, no por dirección escrita («Altama» vs
   «Cinépolis Altama» son textos distintos) ni por coordenadas exactas
   (cada misión se resolvió por separado y difieren por metros): si
   los pines caen a menos de CLUSTER_PIN_PX entre sí forman un grupo
   con un solo pin con número y lista al tocar (Alex descartó el
   abanico). Dinámico por zoom: al acercar, los pines se separan en
   pantalla y el grupo se deshace solo. Histéresis de 10 px como la
   anti-colisión de la 0.15.15: para entrar al grupo hay que estar a
   menos de 44 px; para salir, a más de 54 px, y mover el mapa
   levemente no hace parpadear el pin de grupo. */
var CLUSTER_PIN_PX = 44;
var CLUSTER_HYSTERESIS_PX = 10;
var CLUSTER_PIN_SIZE = 48; /* Diámetro del pin con número (CSS .cluster-pin). */
/* Radio de búsqueda de lugares (8 dic 2026, pedido de Alex): los lugares
   se buscan a 30 km como máximo desde donde esté el usuario, no solo en
   Tampico / Madero / Altamira. Sin ubicación, el respaldo es Tampico/Madero. */
var SEARCH_RADIUS_KM = 30;
var SUPER_TITLE = 'Hacer el súper';

/* Estilos de mapa (8 dic 2026, pedido de Alex): el usuario elige cómo se
   ve el mapa (oscuro, calles claras o satélite). Se guarda en su navegador
   y se recuerda al reabrir. */
var MAP_STYLES = [
  { id: 'dark', label: 'OSCURO', url: 'mapbox://styles/mapbox/dark-v11' },
  { id: 'streets', label: 'CALLES', url: 'mapbox://styles/mapbox/streets-v12' },
  { id: 'satellite', label: 'SATÉLITE', url: 'mapbox://styles/mapbox/satellite-streets-v12' }
];
var MAP_STYLE_STORAGE = 'misiones:mapStyle';
var currentRouteGeometry = null; /* Geometría de la ruta dibujada: al cambiar de estilo Mapbox borra las capas propias y hay que re-dibujarla. */
var currentRouteInfo = null; /* Ruta completa trazada (0.3.0): geometría, pasos con su indicación en español, distancia y duración totales, destino. */
var navActive = false; /* Modo navegación en curso (0.3.0). */
var navWatchId = null; /* id del watchPosition de la navegación. */
var navDest = null; /* { lat, lng, title } destino de la navegación (para re-rutar). */
var navRerouting = false; /* Una re-ruta en vuelo (0.3.0): no pedir otra encima. */
var navLastRerouteAt = 0; /* ms de la última re-ruta (pausa mínima de 10 s entre re-rutas). */
var currentPopup = null; /* Ficha de misión abierta sobre el mapa (solo una a la vez). */
var geocodingNow = {}; /* id de misión -> true mientras su geocodificación está en curso (evita duplicados). */

/* ---------------- Estado ---------------- */
var userId = 'invitado';
var profile = null; /* { name, email, picture, sub } */
var missions = [];
var filter = 'todas';
var selectedId = null;
var map = null;
var markers = {};
var markersRendered = false; /* Ya se dibujaron pines y tarjetas al menos una vez (0.0.17). */
var userLocation = null; /* [lng, lat] */
var userLocationRequested = false; /* Ya se pidió la ubicación GPS (directa o por el control). */
var userLocationCentered = false; /* Ya se centró el mapa en el usuario al llegar el primer GPS. */
var poiRefetchQueued = false; /* Re-pedir POIs al terminar la carga en curso. */
var geoControl = null; /* Referencia al GeolocateControl para el arreglo del botón GPS (0.0.20). */
var gpsButtonFixed = false; /* Evita enganchar dos veces nuestro listener al botón GPS. */
var centerOnGpsArrival = false; /* El botón GPS se tocó sin ubicación: centrar cuando llegue la primera posición. */
var gpsDiagObserver = null; /* MutationObserver que engancha el botón GPS en cuanto aparece (0.0.21). */
var lastMapError = null; /* {status, message} del último error de Mapbox (0.0.21, para el diagnóstico). */
var styleLoadedFlag = false; /* El estilo actual llegó a cargar (load o style.load). */
var styleLoading = false; /* El estilo está cargando: no disparar ráfagas de API hasta que asiente (0.0.21). */
var poiFetchPending = false; /* Un fetchPois quedó en espera por styleLoading. */
var regeocodePending = false; /* Un regeocodeMissingCoords quedó en espera por styleLoading. */
var poiFlushTimer = null; /* Temporizador del vaciado diferido tras cargar el estilo. */
var lastGpsAccuracy = null; /* Precisión en metros de la última posición recibida (0.0.21, para el diagnóstico). */
var styleRetryTimer = null; /* Temporizador del reintento único del estilo tras 429 (0.0.21). */
var styleRetryDone = false; /* Ya se reintentó el estilo una vez para la selección actual. */
var mapSizeLast = null; /* {w, h} del último tamaño del mapa (0.0.21, ResizeObserver con umbral). */
var mapResizeTimer = null; /* Temporizador del resize con debounce. */
var poiByKey = {}; /* Clave de POI -> {p, cat} de los POIs dibujados ahora mismo (0.0.21, delegación). */
var poiTapDelegated = false; /* Ya se enganchó la delegación de toques en POIs al contenedor del mapa. */
var poiTouchStart = null; /* {x, y, key} del toque que empezó sobre un marcador POI. */
var lastPoiTouchTap = 0; /* ms del último toque POI resuelto por touchend (evita doble apertura por el click que sigue). */
var STYLE_RETRY_DELAY_MS = 65000; /* Espera antes de reintentar el estilo tras un 429 (0.0.21; ~60 s del contador de Mapbox, con margen). */
var POI_FLUSH_DELAY_MS = 1200; /* Espera tras cargar el estilo antes de disparar los POIs en espera (0.0.21). */
var routeCoords = null;
var placePick = null; /* { name, lat, lng } elegido en el formulario */
var googleAuthClient = null; /* Cliente de token OAuth: un solo login con todos los permisos */
var calAccessToken = null; /* Token de Google vigente en memoria (null si no hay sesión) */
var pendingGoogleAction = null; /* 'calendar' | 'tasks' | '__silent' | null: qué hacer tras autorizar */

/* ---------------- Misiones sin lugar, crear tocando el mapa y lupa (0.5.0) ---------------- */
var HOME_STORAGE_PREFIX = 'misiones:home:';
var homeLocation = null; /* [lng, lat] de la casa, por usuario: ancla de las misiones sin lugar. */
var homeMarker = null; /* Marcador del pin Casa en el mapa. */
var longPressTimer = null; /* Temporizador del mantener-presionado para crear tocando el mapa. */
var longPressStart = null; /* {x, y} del toque que puede ser long-press. */
/* Tarjeta PIN COLOCADO (0.15.0): punto + tarjeta + pin temporal del long-press. */
var pinPlacedCard = null; /* Elemento .map-card de la tarjetita, o null. */
var pinPlacedMarker = null; /* Marcador temporal de Mapbox en el punto, o null. */
var pinPlacedPoint = null; /* { name, lat, lng, anchor } del punto elegido, o null. */
var pinPlacedSub = null; /* Subtítulo de la tarjeta PIN COLOCADO (se actualiza al resolver la inversa). */
var pendingPinForm = null; /* 0.15.11: pin cuyo formulario se abrió antes de que llegara su inversa (carrera Agendar vs Mapbox). */
/* 0.15.11: la inversa llegó TARDE (el usuario tocó Agendar antes de
 * que respondiera Mapbox): aplicar el resultado al formulario abierto
 * con ese pin. Solo si el usuario no ha tecleado otra cosa (placePick
 * sigue siendo el del pin): el campo pasa de las coordenadas al nombre
 * (o queda en coordenadas con el aviso de sin-dirección), y el aviso
 * aparece aunque la inversa llegara después de abrir el formulario. */
function applyReverseToForm(placed) {
  if (!placed || pendingPinForm !== placed) return;
  var field = $('form-place');
  if (!field || !placePick) return;
  if (placePick.lat !== placed.lat || placePick.lng !== placed.lng) return; /* Ya no es este pin. */
  if (placed.reverseError) {
    noteInline('note-form', mapboxErrorText() + '. EL PIN QUEDÓ DONDE LO PUSISTE; LA DIRECCIÓN NO SE PUDO LEER.');
    return;
  }
  if (placed.farName) {
    /* El campo ya lleva las coordenadas (sin calle lejana); solo el aviso. */
    noteInline('note-form', 'NO HAY DIRECCIÓN CERCA DEL PIN (LA MÁS CERCANA ESTÁ A ~' + Math.round((placed.farKm || 0) * 1000) + ' M: ' + placed.farName + '). EL PIN QUEDÓ DONDE LO PUSISTE; ESCRIBE LA DIRECCIÓN SI LA SABES.');
    placePick.approx = true;
    return;
  }
  if (placed.name) {
    field.value = placed.name;
    placePick.name = placed.name;
    placePick.approx = !!placed.reverseApprox;
    if (placed.reverseApprox) noteInline('note-form', 'UBICACIÓN APROXIMADA (LA DIRECCIÓN MÁS CERCANA ESTÁ LEJOS DEL PIN): REVISA EL PIN EN EL MAPA ANTES DE GUARDAR.');
  }
}
var pinPlacedOutsideHandler = null; /* Listener de pointerdown que descarta tocando fuera. */
var LONG_PRESS_MS = 600; /* Mantener presionado 600 ms para crear una misión en ese punto. */
var LONG_PRESS_MOVE_PX = 12; /* Si el dedo se mueve más, fue arrastre: no crear. */
var placeSearchDebounce = null; /* Debounce de la búsqueda de lugar de la lupa. */

/* ---------------- Llave de Mapbox por usuario ---------------- */
/* Cada usuario pone su propia llave pública (pk.) en la app.
 * Vive solo en su navegador (localStorage). Nunca se sube a ningún
 * servidor y nunca va incrustada en el código. */
function loadMapboxKey() {
  try {
    mapboxKey = localStorage.getItem(MAPBOX_KEY_STORAGE) || '';
  } catch (e) { mapboxKey = ''; }
  return mapboxKey;
}

function getMapboxKey() {
  if (!mapboxKey) loadMapboxKey();
  return mapboxKey;
}

function isValidMapboxKey(k) {
  return typeof k === 'string' && k.trim().length > 10 && k.trim().indexOf('pk.') === 0;
}

function maskKey(k) {
  if (!k) return '';
  return k.slice(0, 6) + '…' + k.slice(-4);
}

/* Muestra el aviso sobre el mapa y el estado de la llave en ajustes. */
function renderKeyState() {
  var has = !!getMapboxKey();
  $('map-nokey').hidden = has;
  $('settings-current-key').textContent = has
    ? ('LLAVE GUARDADA: ' + maskKey(mapboxKey) + ' (SOLO EN ESTE NAVEGADOR)')
    : 'SIN LLAVE GUARDADA';
}

function showKeyPrompt() {
  $('key-prompt').hidden = false;
  $('key-error').hidden = true;
  /* 0.2.0: la llave es una hoja fija; no hay scroll de página. */
}

function openSettings() {
  renderKeyState();
  renderCategorySettings(); /* 0.2.1: la lista de categorías vive en la sección CREAR CATEGORÍA del cajón. */
  $('settings-key-input').value = '';
  $('settings-key-error').hidden = true;
  /* 0.2.1: la llave vive en la sección API KEY del cajón; abrirlo y
     bajar hasta esa sección. */
  setLegendOpen(true);
  /* 0.15.3: la API KEY vive dentro de CONFIGURACIÓN (acordeón): hay que
     desplegarla para que el scroll hasta el panel funcione. */
  setLegendSection('configuracion', true);
  var sp = $('settings-panel');
  if (sp) sp.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function saveKeyFrom(inputEl, errorEl) {
  var k = (inputEl.value || '').trim();
  if (!isValidMapboxKey(k)) { errorEl.hidden = false; return; }
  errorEl.hidden = true;
  mapboxKey = k;
  try {
    localStorage.setItem(MAPBOX_KEY_STORAGE, k);
  } catch (e) {
    noteInline('settings-key-error', 'NO SE PUDO GUARDAR LA LLAVE EN ESTE NAVEGADOR (ALMACENAMIENTO BLOQUEADO).');
    return;
  }
  $('key-prompt').hidden = true;
  setLegendOpen(false); /* 0.2.1: la llave vive en el cajón del menú (sección API KEY). */
  inputEl.value = '';
  renderKeyState();

  initMap();
  /* Geocodificar las misiones pendientes ahora que hay llave (el bucle
     viejo miraba needsGeocode, que nunca se marcaba: no hacía nada). */
  regeocodeMissingCoords();
  renderAll();
}

function clearMapboxKey() {
  try { localStorage.removeItem(MAPBOX_KEY_STORAGE); } catch (e) { /* Ignorar. */ }
  mapboxKey = '';
  if (map) { try { map.remove(); } catch (e) { /* Ignorar. */ } map = null; markers = {}; }
  renderKeyState();

}

/* ---------------- Utilidades ---------------- */
function $(id) { return document.getElementById(id); }

function uid() {
  return 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/* Avisos inline (0.15.1): sin pastillas flotantes sobre el mapa (ni
   el aviso de antes ni el flash con su icono GPS). noteInline(id, msg)
   escribe el mensaje en la línea inline de la vista, el panel o la
   sección indicada (o la limpia con msg vacío); noteMap es el aviso en
   flujo encima del mapa (con el botón de reintento del estilo cuando
   aplica); noteCurrentView escribe en la nota de la vista activa;
   notePopup usa la línea de error del popup abierto. */
function noteInline(id, msg) {
  var el = $(id);
  if (!el) return;
  el.textContent = msg || '';
  el.hidden = !msg;
}
function noteMap(msg, showRetry) {
  noteInline('map-error-text', msg);
  var box = $('map-error');
  if (box) box.hidden = !msg;
  var rb = $('btn-retry-style');
  if (rb) rb.hidden = !showRetry;
}
function noteCurrentView(msg) {
  if (currentView === 'mapa') { noteMap(msg, false); return; }
  noteInline('note-' + currentView, msg);
}
function notePopup(msg) {
  var line = null;
  try { line = document.querySelector('.mapboxgl-popup .mission-popup-error'); } catch (e) { line = null; }
  if (line) { line.textContent = msg; line.hidden = false; }
  /* Sin popup con línea de error, el estado visible ya es la
     confirmación: no se inventa un aviso. */
}

/* Descartar la píldora de encargos (0.14.0): mismo gesto que el flash de
   la 0.7.0 — botón ✕ y deslizar con el dedo (o con el ratón) hacia abajo
   o hacia los lados. Un arrastre corto que no llega al umbral vuelve a
   su sitio; hacia arriba también vuelve (no se descarta). */
var PILL_SWIPE_PX = 60; /* Umbral del swipe de la píldora de encargos (antes del flash, eliminado en 0.15.1). */
function attachErrandPillDismiss() {
  var p = $('errand-pill');
  if (!p || p.__dismissAttached) return;
  p.__dismissAttached = true;
  var startX = 0, startY = 0, dx = 0, dy = 0, dragging = false, mouseDown = false;
  function isCloseBtn(t) { return t && t.closest && t.closest('#btn-errand-pill-close'); }
  function onStart(x, y, t) {
    if (isCloseBtn(t)) return;
    startX = x; startY = y; dx = 0; dy = 0; dragging = true;
    p.classList.add('flash-dragging');
  }
  function onMove(x, y) {
    if (!dragging) return;
    dx = x - startX; dy = y - startY;
    p.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
  }
  function onEnd() {
    if (!dragging) return;
    dragging = false;
    p.classList.remove('flash-dragging');
    var dismiss = Math.abs(dx) > PILL_SWIPE_PX || dy > PILL_SWIPE_PX;
    if (dismiss) {
      var dirX = Math.abs(dx) > PILL_SWIPE_PX ? (dx > 0 ? 1 : -1) : 0;
      var dirY = dy > PILL_SWIPE_PX ? 1 : 0;
      p.style.transform = 'translate(' + (dirX * (p.offsetWidth + 48)) + 'px,' + (dirY * (p.offsetHeight + 48)) + 'px)';
      clearTimeout(p._dismissT);
      p._dismissT = setTimeout(function () { p.style.transform = ''; hideErrandPill(); }, 180);
    } else {
      p.style.transform = '';
    }
  }
  p.addEventListener('touchstart', function (e) {
    e.stopPropagation();
    var t = e.touches && e.touches[0];
    if (t) onStart(t.clientX, t.clientY, e.target);
  }, { passive: true });
  p.addEventListener('touchmove', function (e) {
    if (!dragging) return;
    e.preventDefault();
    e.stopPropagation();
    var t = e.touches && e.touches[0];
    if (t) onMove(t.clientX, t.clientY);
  }, { passive: false });
  p.addEventListener('touchend', function (e) { e.stopPropagation(); onEnd(); });
  p.addEventListener('touchcancel', function (e) { e.stopPropagation(); onEnd(); });
  p.addEventListener('mousedown', function (e) {
    e.stopPropagation();
    mouseDown = true;
    onStart(e.clientX, e.clientY, e.target);
  });
  p.addEventListener('mousemove', function (e) {
    if (mouseDown) onMove(e.clientX, e.clientY);
  });
  p.addEventListener('mouseup', function (e) { e.stopPropagation(); mouseDown = false; onEnd(); });
  p.addEventListener('mouseleave', function () { mouseDown = false; onEnd(); });
}

/* ---------------- Persistencia por usuario ---------------- */
function storeKey() { return 'misiones:' + userId; }

/* ---------------- Títulos descartados (0.4.0) ----------------
 * Al borrar una misión, su título queda descartado (por usuario, en
 * localStorage): la importación no lo vuelve a ofrecer —ni como
 * pendiente, ni en AGREGAR TODAS/SELECCIÓN—, hasta que el usuario lo
 * vuelva a agregar a mano desde el panel de sugerencias. */
var dismissedTitles = []; /* Títulos normalizados (minúsculas, sin espacios). */
function dismissedKey() { return 'misiones:dismissed:' + userId; }
function normTitle(t) { return (t || '').trim().toLowerCase(); }
function loadDismissedTitles() {
  try {
    var raw = localStorage.getItem(dismissedKey());
    dismissedTitles = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(dismissedTitles)) dismissedTitles = [];
  } catch (e) { dismissedTitles = []; }
}
function saveDismissedTitles() {
  try { localStorage.setItem(dismissedKey(), JSON.stringify(dismissedTitles)); } catch (e) { /* Ignorar. */ }
}
function isTitleDismissed(title) { return dismissedTitles.indexOf(normTitle(title)) !== -1; }
function dismissTitle(title) {
  var t = normTitle(title);
  if (!t || dismissedTitles.indexOf(t) !== -1) return;
  dismissedTitles.push(t);
  saveDismissedTitles();
}
function undismissTitle(title) {
  var t = normTitle(title);
  var i = dismissedTitles.indexOf(t);
  if (i === -1) return;
  dismissedTitles.splice(i, 1);
  saveDismissedTitles();
}

function loadMissions() {
  try {
    var raw = localStorage.getItem(storeKey());
    missions = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(missions)) missions = [];
    migrateMissionTypes(); /* 0.1.0: tipos viejos a su categoría nueva. */
  } catch (e) {
    missions = [];
    noteInline('note-misiones', 'NO SE PUDIERON LEER TUS MISIONES GUARDADAS. SE EMPIEZA DESDE CERO.');
  }
}

function saveMissions() {
  try {
    localStorage.setItem(storeKey(), JSON.stringify(missions));
  } catch (e) {
    noteCurrentView('NO SE PUDO GUARDAR EN ESTE DISPOSITIVO (ALMACENAMIENTO LLENO O BLOQUEADO).');
  }
}

function getMission(id) {
  for (var i = 0; i < missions.length; i++) {
    if (missions[i].id === id) return missions[i];
  }
  return null;
}

/* ---------------- XP, niveles y rangos ---------------- */
function totalXP() {
  var t = 0;
  for (var i = 0; i < missions.length; i++) {
    var m = missions[i];
    /* 0.13.0: una misión completada con el boost de XP activo cuenta
       +50% de su XP (bandera m.boosted, puesta al completarla). */
    if (m.completed) t += displayXp(m) + (m.boosted ? Math.round(displayXp(m) / 2) : 0);
    if (m.items) {
      for (var j = 0; j < m.items.length; j++) {
        if (m.items[j].done) t += XP_PER_ITEM;
      }
      if (m.completed) t += XP_SUPER_BONUS;
    }
  }
  return t;
}

function levelForLinear(xp) { return Math.floor(xp / 100) + 1; }

/* ---------------- Curva de nivel exigente (0.13.0) ----------------
 * Coste del paso de nivel N a N+1 (XP que cuesta subir): 1→2: 100,
 * 2→3: 250, 3→4: 450, 4→5: 700, 5→6: 1.000, 6→7: 1.350, 7→8: 1.750,
 * 8→9: 2.200, 9→10: 2.700, 10→11: 3.000, 11→12: 3.500, 12→13: 4.000
 * y +500 por nivel a partir de ahí. Llegar al nivel 10 exige 10.500 XP
 * acumulados: con misiones de 10–50 XP son meses, no días. La curva
 * solo aplica con el modo demo encendido y su interruptor encendido;
 * con demo apagado los niveles siguen la fórmula lineal anterior
 * (XP/100 + 1), sin cambiar nada de lo que existe hoy. Los rangos
 * (NOVATO 1, APRENDIZ 2, CALLEJERO 4, VETERANO 6, ÉLITE 8, MAESTRO 10,
 * LEYENDA 12) siguen como hitos con nombre sobre el nivel. */
var XP_LEVEL_STEPS = [100, 250, 450, 700, 1000, 1350, 1750, 2200, 2700, 3000, 3500, 4000];
function xpStepCost(level) {
  if (level < 1) level = 1;
  if (level <= XP_LEVEL_STEPS.length) return XP_LEVEL_STEPS[level - 1];
  return 4000 + 500 * (level - XP_LEVEL_STEPS.length);
}
function xpThresholdForLevel(level) {
  var t = 0;
  for (var i = 1; i < level; i++) t += xpStepCost(i);
  return t;
}
function levelForCurve(xp) {
  var lvl = 1;
  while (xp >= xpThresholdForLevel(lvl + 1)) lvl++;
  return lvl;
}
function levelFor(xp) {
  return (typeof demoModeOn !== 'undefined' && demoModeOn && typeof economyConfig !== 'undefined' && economyConfig && economyConfig.xpCurve) ? levelForCurve(xp) : levelForLinear(xp);
}
/* Progreso dentro del nivel actual, con la fórmula que esté activa
   (curva con demo, lineal sin demo): { level, into, step }. */
function levelProgress(xp) {
  var lvl = levelFor(xp);
  if (typeof demoModeOn !== 'undefined' && demoModeOn && typeof economyConfig !== 'undefined' && economyConfig && economyConfig.xpCurve) {
    return { level: lvl, into: xp - xpThresholdForLevel(lvl), step: xpStepCost(lvl) };
  }
  return { level: lvl, into: xp % 100, step: 100 };
}
/* XP que faltan para llegar a un nivel objetivo, con la fórmula activa. */
function xpToLevel(targetLevel) {
  if (typeof demoModeOn !== 'undefined' && demoModeOn && typeof economyConfig !== 'undefined' && economyConfig && economyConfig.xpCurve) return xpThresholdForLevel(targetLevel);
  return (targetLevel - 1) * 100;
}

/* Recompensas (0.2.0, vista RECOMPENSAS, antes RANGOS): nombres por nivel, con datos reales
   de la app (XP total y nivel). Sin inventar progreso: el siguiente
   rango es el de la lista cuyo nivel aún no se alcanza. */
var RANKS = [
  { level: 1, name: 'NOVATO' },
  { level: 2, name: 'APRENDIZ' },
  { level: 4, name: 'CALLEJERO' },
  { level: 6, name: 'VETERANO' },
  { level: 8, name: 'ÉLITE' },
  { level: 10, name: 'MAESTRO' },
  { level: 12, name: 'LEYENDA' }
];

function rankFor(level) {
  var r = RANKS[0];
  for (var i = 0; i < RANKS.length; i++) {
    if (level >= RANKS[i].level) r = RANKS[i];
  }
  return r;
}

function setText(id, txt) {
  var el = $(id);
  if (el) el.textContent = txt;
}

function renderRankList(level) {
  var ul = $('rank-list');
  if (!ul) return;
  ul.innerHTML = '';
  RANKS.forEach(function (r) {
    var li = document.createElement('li');
    var reached = level >= r.level;
    var current = rankFor(level).level === r.level;
    li.className = 'rank-row' + (current ? ' current' : '') + ((!reached && !current) ? ' locked' : '');
    li.innerHTML = '<span class="rank-row-name">' + esc(r.name) + '</span>' +
      '<span class="rank-row-level">NIVEL ' + r.level + '+</span>' +
      '<span class="rank-row-state">' + (current ? 'TU RANGO' : (reached ? 'ALCANZADO' : 'BLOQUEADO')) + '</span>';
    ul.appendChild(li);
  });
}

function renderPerfilStats(active, done) {
  var box = $('perfil-stats');
  if (!box) return;
  var total = missions.length;
  var xp = totalXP();
  var html =
    '<div class="perfil-stat"><div class="perfil-stat-num">' + active + '</div><div class="perfil-stat-label">ACTIVAS</div></div>' +
    '<div class="perfil-stat"><div class="perfil-stat-num">' + done + '</div><div class="perfil-stat-label">COMPLETADAS</div></div>' +
    '<div class="perfil-stat"><div class="perfil-stat-num">' + total + '</div><div class="perfil-stat-label">TOTAL</div></div>' +
    '<div class="perfil-stat"><div class="perfil-stat-num">' + xp + '</div><div class="perfil-stat-label">XP TOTAL</div></div>';
  /* 0.13.0: el saldo de dinero se ve en PERFIL, solo con demo encendido. */
  if (typeof demoModeOn !== 'undefined' && demoModeOn && typeof economyConfig !== 'undefined' && economyConfig && economyConfig.money && typeof economy !== 'undefined' && economy) {
    html += '<div class="perfil-stat"><div class="perfil-stat-num">$' + economy.money + '</div><div class="perfil-stat-label">DINERO</div></div>' +
      '<div class="perfil-stat"><div class="perfil-stat-num">' + economy.streak.count + '</div><div class="perfil-stat-label">RACHA (DÍAS)</div></div>';
  }
  box.innerHTML = html;
}

/* El HUD viejo (nivel y XP en la barra superior) ya no existe (0.2.0,
   render): el nivel y el XP viven en las vistas RECOMPENSAS y PERFIL. */
function renderHUD() {
  var xp = totalXP();
  var lvl = levelFor(xp);
  var rank = rankFor(lvl);
  var active = 0, done = 0;
  for (var i = 0; i < missions.length; i++) {
    /* 0.4.0: las ocultas no cuentan en activas/completadas. 0.5.0:
       tampoco las de una categoría oculta. (El XP ya ganado se conserva,
       igual que con las misiones ocultas de la 0.4.0.) */
    if (missions[i].hidden) continue;
    if (isCategoryHidden(missions[i].type)) continue;
    if (missions[i].completed) done++; else active++;
  }
  var pct = 0;
  var prog = levelProgress(xp);
  pct = prog.step > 0 ? Math.round(100 * prog.into / prog.step) : 0;
  setText('rangos-level', String(lvl));
  setText('rangos-rank', rank.name);
  setText('rangos-xp', String(xp));
  var rf = $('rangos-fill');
  if (rf) rf.style.width = pct + '%';
  var next = null;
  for (var i = 0; i < RANKS.length; i++) {
    if (RANKS[i].level > lvl) { next = RANKS[i]; break; }
  }
  setText('rangos-next', next ? ('TE FALTAN ' + Math.max(0, xpToLevel(next.level) - xp) + ' XP PARA ' + next.name) : 'RANGO MÁXIMO ALCANZADO');
  setText('rangos-counts', active + '/' + (active + done) + ' activas · ' + done + ' completadas');
  /* 0.13.0: dinero y racha en RECOMPENSAS (solo con demo encendido). */
  var econReady = (typeof economy !== 'undefined' && economy && typeof demoModeOn !== 'undefined' && demoModeOn && typeof economyConfig !== 'undefined' && economyConfig && economyConfig.money);
  setText('rangos-money', econReady ? ('DINERO $' + economy.money + ' · RACHA ' + economy.streak.count + ' DÍA' + (economy.streak.count === 1 ? '' : 'S') + ' · NIVEL ' + lvl + ' (' + prog.into + '/' + prog.step + ' XP)') : '');
  setText('perfil-level', String(lvl));
  setText('perfil-xp', String(xp));
  var pf = $('perfil-fill');
  if (pf) pf.style.width = pct + '%';
  setText('user-name', profile ? profile.name : 'INVITADO');
  renderRankList(lvl);
  renderPerfilStats(active, done);
  renderShop();
  renderAchievements();
  renderDemoSection();
  renderDiscoveryList();
  renderTeams();
  applyEquipped();
}

/* NEW QUEST (foto de Jess Yin que inspiró la app): misión creada hace
   menos de 24 h. Las misiones viejas sin createdAt nunca llevan la etiqueta. */
function isNewMission(m) {
  return !!m.createdAt && (Date.now() - m.createdAt < 24 * 3600 * 1000);
}

/* ---------------- Misiones programadas (0.10.0) ----------------
 * Una misión con fecha (due 'YYYY-MM-DD', que ya existía) y hora
 * opcional (dueTime 'HH:MM', '' si no hay hora) vive en tres estados
 * según la fecha/hora LOCAL del dispositivo. Los días se cuentan de
 * medianoche a medianoche, así el estado cambia al amanecer del día
 * de la misión, no a su hora exacta:
 *   'none'  — sin fecha: se comporta exactamente como hoy (siempre
 *             visible y completable).
 *   'far'   — faltan 3 días o más: vive SOLO en la lista; sin pin, sin
 *             tarjeta y sin aparecer en SIN LUGAR ni en el pin Casa.
 *   'soon'  — faltan 1 o 2 días: pin GRIS OSCURO y tarjeta gris,
 *             bloqueada por temporalidad (no se puede completar antes
 *             de su día).
 *   'today' — es el día de la misión (00:00 local) o la fecha ya pasó:
 *             una misión vencida se trata como de hoy —su día ya llegó,
 *             así que sigue visible y completable—; pin a todo color.
 * `now` es opcional y solo existe para poder probar los estados con
 * fechas simuladas; en uso normal es la hora real del dispositivo. */
function missionScheduleState(m, now) {
  if (!m.due) return 'none';
  var p = String(m.due).split('-');
  if (p.length !== 3) return 'none';
  var day = new Date(+p[0], +p[1] - 1, +p[2]);
  if (isNaN(day.getTime())) return 'none';
  var n = now || new Date();
  var today = new Date(n.getFullYear(), n.getMonth(), n.getDate());
  var diffDays = Math.round((day.getTime() - today.getTime()) / 86400000);
  if (diffDays <= 0) return 'today';
  if (diffDays <= 2) return 'soon';
  return 'far';
}

/* Fecha + hora para mostrar ('2026-12-11 15:00' o solo la fecha). */
function missionDueLabel(m) {
  if (!m.due) return '';
  return m.due + (m.dueTime ? ' ' + m.dueTime : '');
}

/* ---------------- Semillas: NO HAY ----------------
 * Decisión de privacidad (8 dic 2026): esta app es pública y su código
 * lo puede leer cualquiera, así que NO lleva misiones semilla de nadie
 * incrustadas. Antes las misiones reales de una persona estaban escritas en
 * este archivo y cualquiera podía leer sus pendientes en el código.
 * Ahora la app arranca vacía para todo el mundo (con o sin sesión).
 * Cada usuario crea sus misiones o las importa de su calendario y de
 * Google Tasks después de iniciar sesión. Los datos viven en
 * localStorage con clave por usuario ('misiones:' + sub de Google),
 * así que la sesión de otra persona nunca ve los pendientes de nadie. */

/* ---------------- Mapbox: geocodificación ----------------
 * Todo lugar se restringe a un radio de 30 km desde la ubicación GPS
 * del usuario (o el centro visible del mapa si aún no hay ubicación): antes el
 * límite era un bbox fijo de Tampico/Madero/Altamira y el geocodificador
 * sin bbox devolvía lugares de Texcoco (Edo. Méx.) para consultas de
 * papelerías de Tampico (verificado: el primer resultado era una calle
 * del Estado de México, a ~400 km). Mapbox no acepta un radio directo:
 * a la API se le pasa el bbox que encierra el círculo (proximity + bbox)
 * y el filtro exacto por distancia se hace en local con inSearchZone,
 * así ningún resultado fuera del radio llega a la app. */
/* Ubicación GPS del usuario (0.0.18): un solo punto de entrada, lo
   mismo llegue por el GeolocateControl que por la petición directa de
   init(). Guarda la posición, centra el mapa en ella la primera vez
   (solo si el usuario aún no movió el mapa) y vuelve a pedir los POIs
   alrededor de la posición real: la primera carga corre antes de que
   llegue el GPS (centrada en Tampico o en el centro visible), así que
   sin esto los POIs de la zona inicial se quedan pegados. */
function onUserLocation(lng, lat, accuracy, speedMps) {
  /* Guardar la precisión para el diagnóstico aunque sea mala (0.0.21). */
  lastGpsAccuracy = (accuracy != null ? accuracy : null);
  /* 0.12.0: velocidad GPS para no ofrecer encargos en vehículo
     (coords.speed en m/s). null = desconocida y NO bloquea: cada
     posición actualiza el valor, así una lectura sin velocidad (lo
     habitual en getCurrentPosition) limpia la anterior. */
  userSpeedKmh = (typeof speedMps === 'number' && !isNaN(speedMps)) ? speedMps * 3.6 : null;
  /* Ubicación aproximada (0.0.18): Safari en iPhone con "Ubicación
     precisa" desactivada devuelve una posición de varios kilómetros
     centrada en la ciudad cercana (Altamira): NO es la posición del
     usuario. Con precisión mayor a 1000 m se trata como si no hubiera
     GPS: no se guarda como userLocation ni se usa como centro de
     búsqueda; los POIs siguen alrededor del centro visible del mapa. */
  if (accuracy && accuracy > 1000) {
    /* 0.15.3: ubicación aproximada: no se guarda ni se usa como centro;
       los POIs siguen alrededor del centro visible del mapa. El aviso
       vivía en DIAGNÓSTICO GPS, eliminado por completo. */
    return;
  }
  var first = !userLocation;
  userLocation = [lng, lat];
  ensureHomeFromGps(); /* 0.5.0: la primera ubicación precisa fija la casa si aún no hay. */
  /* Centrar el mapa en el usuario la primera vez, solo si aún está en
     Tampico (el centro inicial): si el usuario ya movió el mapa, no
     se le arrebata. El control también centra por su cuenta cuando el
     'load' sí se disparó; esto cubre el caso en que el estilo falló
     (429) y el control nunca se activó. */
  if (first && !userLocationCentered && map) {
    try {
      var mc = map.getCenter();
      if (mc && distanceKm(mc.lng, mc.lat, MAP_CENTER[0], MAP_CENTER[1]) < 3) {
        map.jumpTo({ center: userLocation });
      }
    } catch (e) { /* Sin mapa: seguir. */ }
    userLocationCentered = true;
  }
  /* 0.0.20: el botón GPS se tocó sin ubicación guardada; centrar al llegar la primera posición. */
  if (centerOnGpsArrival) {
    centerOnGpsArrival = false;
    centerOnUser();
  }
  /* Por si el 'load' del mapa nunca se disparó (estilo fallido): los
     interruptores de POI se crean ahí; sin esto la sección LUGARES de
     la leyenda seguiría oculta aunque ya haya POIs. Solo si sigue
     oculta, para no reconstruir los botones en cada actualización
     del GPS. */
  var lug = $('legend-lugares');
  if (lug && lug.hidden) renderPoiToggles();
  fetchPois(false);
  checkNearbyErrands(); /* 0.12.0: oferta por cercanía con la posición nueva. */
}

/* Pedir la ubicación GPS sin depender de que el mapa cargue (0.0.18):
   el GeolocateControl solo se activa dentro del handler de map 'load',
   así que si la carga del estilo falla (p. ej. 429) la app se quedaba
   sin ubicación para siempre. La petición directa corre en init() y
   usa el mismo onUserLocation que el control. */
function requestUserLocation() {
  if (userLocation || userLocationRequested) return;
  if (!('geolocation' in navigator)) return;
  userLocationRequested = true;
  try {
    navigator.geolocation.getCurrentPosition(function (pos) {
      if (pos && pos.coords) onUserLocation(pos.coords.longitude, pos.coords.latitude, pos.coords.accuracy, pos.coords.speed);
    }, function () {
      /* Sin permiso o sin señal: el control lo reintentará si el mapa
         carga; mientras, los POIs usan el centro visible del mapa. */
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  } catch (e) { /* Sin geolocalización: seguir. */ }
}

/* Botón GPS muerto (0.0.20): en Mapbox GL JS v3.9.2 el GeolocateControl
   NO es un botón de "centrar en mí": es un interruptor. Con
   trackUserLocation: true, un toque cuando ya está siguiendo
   (ACTIVE_LOCK, icono azul) APAGA el seguimiento: borra el punto azul
   y NO recentra nada, así que el usuario ve que "no hace nada" (y
   además pierde el punto). Solo desde BACKGROUND un toque recentra, y
   desde OFF solo arranca la espera de una posición nueva, que en
   interiores puede tardar ("el botón no carga"). Como el usuario toca
   el botón para centrarse, el centrado se hace aquí siempre, sin
   depender del estado interno del control. */
function attachGpsButtonFix() {
  if (gpsButtonFixed || !map) return;
  var b = null;
  try { b = map.getContainer().querySelector('.mapboxgl-ctrl-geolocate'); } catch (e) { b = null; }
  if (b) {
    gpsButtonFixed = true;
    /* El listener del control se registró primero (en su _setupUI), así
       que este corre después: el control ya hizo su cambio de estado y
       aquí se corrige lo que haga falta. */
    b.addEventListener('click', onGpsButtonTap);
    if (gpsDiagObserver) {
      try { gpsDiagObserver.disconnect(); } catch (e) { /* Sin observador: seguir. */ }
      gpsDiagObserver = null;
    }
    return;
  }
  /* El botón NO existe todavía cuando corre este código (0.0.21, causa
     raíz verificada en el fuente de Mapbox GL JS v3.9.2): onAdd llama a
     _checkGeolocationSupport y _setupUI —que crea el botón— solo corre
     cuando resuelve navigator.permissions.query, de forma asíncrona.
     Los 3 intentos de la 0.0.20 (al crear el mapa, en 'load' y a los
     1000 ms) pueden fallar todos si la promesa tarda o si 'load' nunca
     se dispara (satélite con 429). Un MutationObserver sobre el
     contenedor del mapa engancha el botón en cuanto aparece, sin
     depender de tiempos. */
  if (!gpsDiagObserver && typeof MutationObserver !== 'undefined') {
    try {
      gpsDiagObserver = new MutationObserver(function () { attachGpsButtonFix(); });
      gpsDiagObserver.observe(map.getContainer(), { childList: true, subtree: true });
    } catch (e) { gpsDiagObserver = null; }
  }
}

/* Reintento del estilo tras un 429 (0.0.21): UNA sola vez por selección
   de estilo, ~60 s después (el contador de Mapbox se reinicia cada
   60 s). Sin reintentos en bucle: el flag se resetea solo al cambiar
   de estilo o al cargar uno bien. */
function scheduleStyleRetry() {
  if (styleRetryTimer || styleRetryDone || !map) return;
  styleRetryTimer = setTimeout(function () {
    styleRetryTimer = null;
    styleRetryDone = true;
    try { map.setStyle(getMapStyle().url); } catch (e) { /* Sin mapa: seguir. */ }

  }, STYLE_RETRY_DELAY_MS);
}

function cancelStyleRetry() {
  if (styleRetryTimer) { clearTimeout(styleRetryTimer); styleRetryTimer = null; }
}

/* Reintento manual del estilo (botón REINTENTAR CARGAR EL MAPA): cancela
   el automático y lo pide ahora. */
function retryStyleNow() {
  if (!map) return;
  cancelStyleRetry();
  styleRetryDone = true;
  var b = $('btn-retry-style');
  if (b) b.hidden = true;
  try { map.setStyle(getMapStyle().url); } catch (e) { /* Sin mapa: seguir. */ }

}

/* Vaciado diferido de lo que quedó en espera mientras cargaba el estilo
   (0.0.21): con debounce, para que la ráfaga de API no coincida con la
   de mosaicos del estilo. */
function schedulePoiFlush() {
  if (poiFlushTimer) clearTimeout(poiFlushTimer);
  poiFlushTimer = setTimeout(function () {
    poiFlushTimer = null;
    if (poiFetchPending) { poiFetchPending = false; fetchPois(false); }
    if (regeocodePending) { regeocodePending = false; regeocodeMissingCoords(); }
  }, POI_FLUSH_DELAY_MS);
}

function onGpsButtonTap() {

  centerOnUser();
  /* Si el toque apagó el seguimiento (estaba en ACTIVE_LOCK), volver
     a encenderlo para que el punto azul siga actualizándose. El botón
     no tiene la clase de activo ni la de espera cuando quedó apagado. */
  try {
    var b = map && map.getContainer().querySelector('.mapboxgl-ctrl-geolocate');
    if (b && !b.classList.contains('mapboxgl-ctrl-geolocate-active') &&
        !b.classList.contains('mapboxgl-ctrl-geolocate-waiting') && geoControl) {
      geoControl.trigger();
    }
  } catch (e) { /* Seguir sin seguimiento. */ }
}

function centerOnUser() {
  if (!map) return;
  if (userLocation) {
    try {
      /* El dato geolocateSource evita que el control crea que el usuario
         movió el mapa a mano y se pase a segundo plano (BACKGROUND). */
      map.easeTo({ center: userLocation, zoom: Math.max(map.getZoom(), 15), duration: 600 }, { geolocateSource: true });
    } catch (e) { /* Sin mapa: seguir. */ }
    return;
  }
  /* Sin ubicación guardada: pedir una fresca y centrar al llegar
     (onUserLocation honra centerOnGpsArrival). */
  centerOnGpsArrival = true;
  userLocationRequested = false;
  requestUserLocation();
}

function searchCenter() {
  /* Centro de búsqueda (0.0.18): la ubicación GPS del usuario si ya
     llegó; si no, el centro visible del mapa (al mover el mapa cambian
     los POIs); MAP_CENTER solo queda como último respaldo cuando aún
     no hay mapa. Antes era Tampico siempre que no hubiera GPS, así
     que un usuario de otra ciudad veía los lugares de Tampico. */
  if (userLocation) return userLocation;
  if (map) {
    try {
      var c = map.getCenter();
      if (c) return [c.lng, c.lat];
    } catch (e) { /* Sin centro: respaldo. */ }
  }
  return MAP_CENTER;
}

function searchBboxStr() {
  var c = searchCenter();
  var dLat = SEARCH_RADIUS_KM / 111.32;
  var dLng = SEARCH_RADIUS_KM / (111.32 * Math.cos(c[1] * Math.PI / 180));
  return (c[0] - dLng).toFixed(4) + ',' + (c[1] - dLat).toFixed(4) + ',' +
    (c[0] + dLng).toFixed(4) + ',' + (c[1] + dLat).toFixed(4);
}

function distanceKm(lng1, lat1, lng2, lat2) {
  var R = 6371; /* Radio de la Tierra en km (fórmula del haversine). */
  var dLat = (lat2 - lat1) * Math.PI / 180;
  var dLng = (lng2 - lng1) * Math.PI / 180;
  var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.asin(Math.sqrt(a));
}

/* ¿Está el punto dentro del radio de 30 km desde el centro de búsqueda?
   Es el filtro que descarta resultados fuera de la zona: el círculo
   sigue al usuario a donde esté. */
function inSearchZone(lng, lat) {
  var c = searchCenter();
  return distanceKm(c[0], c[1], lng, lat) <= SEARCH_RADIUS_KM;
}

/* 0.15.8: último error de Mapbox visto. La cuenta DEMO puede estar en
   límite (429) o sin acceso (403/401); sin esto la app caía en silencio
   al v5 o a "sin resultados" y la misión quedaba lejos de donde el
   usuario pidió, sin decirle nada. */
var lastMapboxError = null;
function noteMapboxError(status) {
  lastMapboxError = { status: status, at: Date.now() };
}
function clearMapboxError() { lastMapboxError = null; }
function mapboxErrorText() {
  if (!lastMapboxError) return '';
  var s = lastMapboxError.status;
  if (s === 429) return 'MAPBOX RESPONDIÓ 429 (LÍMITE DE CUENTA ALCANZADO)';
  if (s === 403 || s === 401) return 'MAPBOX RESPONDIÓ ' + s + ' (SIN ACCESO: REVISA LA LLAVE O EL PLAN)';
  return 'MAPBOX RESPONDIÓ ' + s;
}

/* 0.15.11: normaliza abreviaturas españolas de dirección antes de
   buscar ("C. 12" -> "Calle 12", como la escribe la app tras la
   inversa; Maps abrevia "C."). Sin esto, la consulta abreviada puede
   emparejar otra calle con el mismo nombre abreviado. Solo abreviaturas
   con punto al inicio de palabra; no toca nombres de negocios. */
function normalizeAddressQuery(text) {
  if (!text) return text;
  var out = String(text);
  var reps = [
    [/\bC\.\s*/gi, 'Calle '],
    [/\bAv\.\s*/gi, 'Avenida '],
    [/\bCol\.\s*/gi, 'Colonia '],
    [/\bCda\.\s*/gi, 'Cerrada '],
    [/\bPza\.\s*/gi, 'Plaza '],
    [/\bBlvd\.\s*/gi, 'Bulevar '],
    [/\bCalz\.\s*/gi, 'Calzada '],
    [/\bFracc\.\s*/gi, 'Fraccionamiento ']
  ];
  reps.forEach(function (r) { out = out.replace(r[0], r[1]); });
  return out.replace(/\s+/g, ' ').trim();
}
/* Clave de comparación de nombres (sin acentos, minúsculas, un solo
   espacio): dos "Calle 12" en colonias distintas comparten clave. */
function normalizeNameKey(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}
/* 0.15.11: discriminadores de una consulta de dirección: el número de
 * casa (último número del primer segmento, antes de la primera coma)
 * y el CP (5 dígitos). La COLONIA no se usa como discriminador: la de
 * Google (Calendar) y la de Mapbox pueden diferir para el mismo lugar
 * (caso «C. 12 126, Los Pinos, 89513 Cd Madero»: Mapbox lo llama de
 * otra colonia, pero el número y el CP sí coinciden). */
function addressDiscriminators(text) {
  var t = String(text || '');
  var cpMatch = t.match(/\b(\d{5})\b/);
  var firstSeg = t.split(',')[0];
  var nums = firstSeg.match(/\d+/g) || [];
  return { house: nums.length ? nums[nums.length - 1] : null, cp: cpMatch ? cpMatch[1] : null };
}
function tokenIn(hay, tok) {
  if (!tok) return false;
  return new RegExp('(^|[^0-9])' + tok + '([^0-9]|$)').test(String(hay || ''));
}
/* 0.15.11: puntúa una candidata contra la consulta: +2 si su dirección
 * trae el número de casa, +2 si trae el CP. */
function suggestScore(candAddress, disc) {
  var s = 0;
  if (tokenIn(candAddress, disc.house)) s += 2;
  if (tokenIn(candAddress, disc.cp)) s += 2;
  return s;
}
/* 0.15.11: elige la mejor candidata de suggest/v5 en vez de la primera
 * a ciegas. Empate en cabeza con direcciones distintas = ambigua (dos
 * «Calle 12», por ejemplo): se conserva el texto original y se marca
 * aproximado, en vez de colocar la primera como exacta. Sin número ni
 * CP en la consulta, todas puntúan 0 y el empate también es ambiguo. */
function pickSuggestResult(results, text, addressOf) {
  var disc = addressDiscriminators(text);
  var best = null, bestScore = -1, ambiguous = false;
  for (var i = 0; i < results.length; i++) {
    var r = results[i];
    var s = suggestScore(addressOf(r), disc);
    if (s > bestScore) { best = r; bestScore = s; ambiguous = false; }
    else if (s === bestScore && best && normalizeNameKey(addressOf(r)) !== normalizeNameKey(addressOf(best))) ambiguous = true;
  }
  return { result: best, ambiguous: ambiguous };
}

function geocode(query, callback) {
  var token = getMapboxKey();
  if (!token) { callback([]); return; }
  query = normalizeAddressQuery(query); /* 0.15.11: "C. 12" -> "Calle 12". */
  var c = searchCenter();
  var url = 'https://api.mapbox.com/geocoding/v5/mapbox.places/' +
    encodeURIComponent(query) + '.json?access_token=' + token +
    '&proximity=' + c[0] + ',' + c[1] +
    '&bbox=' + searchBboxStr() +
    '&limit=5&language=es';
  fetch(url).then(function (r) {
    if (!r.ok) { noteMapboxError(r.status); return null; } /* 0.15.8: no tratar un error como "sin resultados". */
    clearMapboxError();
    return r.json();
  }).then(function (data) {
    if (!data) { callback([]); return; }
    var out = [];
    (data.features || []).forEach(function (f) {
      var lng = f.center[0], lat = f.center[1];
      if (!inSearchZone(lng, lat)) return; /* Fuera del radio de 30 km: descartar. */
      /* 0.15.2: el tipo del resultado (address / poi / place / street…)
         y su precisión deciden si el pin es exacto o aproximado: el v5
         en esta zona devuelve calles y localidades cuyo `center` puede
         ser el punto medio de la calle, no el número exacto. */
      var props = f.properties || {};
      out.push({
        name: f.place_name || f.text,
        short: f.text,
        lat: lat,
        lng: lng,
        placeType: (f.place_type && f.place_type[0]) || '',
        accuracy: props.accuracy || ''
      });
    });
    callback(out);
  }).catch(function () { callback([]); });
}

/* ---------------- Mapbox Search Box: negocios reales ----------------
 * El geocodificador v5 en esta zona solo devuelve calles y localidades,
 * no negocios (verificado: "Walmart", "Soriana", "papelería" no dan
 * ningún POI). Para sugerir tiendas de verdad se usa la API Search Box:
 * suggest devuelve negocios con dirección y retrieve sus coordenadas.
 * Todo con proximity + bbox del círculo de 30 km alrededor del usuario,
 * así que las sugerencias siempre son de cerca. Sin session_token la API
 * responde 400. */
var searchSessionToken = '';
function getSearchSession() {
  if (!searchSessionToken) {
    searchSessionToken = 'sbx-' + Date.now().toString(36) +
      Math.random().toString(36).slice(2, 10);
  }
  return searchSessionToken;
}

/* Busca negocios reales (POI) por texto. Devuelve [{name, address, mapbox_id}].
 * Descarta "category" y "brand" (no tienen dirección ni coordenadas). */
function searchPlaces(query, callback, limit) {
  var token = getMapboxKey();
  if (!token) { callback([]); return; }
  query = normalizeAddressQuery(query); /* 0.15.11: "C. 12" -> "Calle 12". */
  var c = searchCenter();
  var url = 'https://api.mapbox.com/search/searchbox/v1/suggest?q=' +
    encodeURIComponent(query) +
    '&proximity=' + c[0] + ',' + c[1] +
    '&bbox=' + searchBboxStr() + '&language=es&limit=' + (limit || 5) +
    '&session_token=' + getSearchSession() +
    '&access_token=' + token;
  fetch(url).then(function (r) {
    if (!r.ok) { noteMapboxError(r.status); return null; } /* 0.15.8: no tratar un error como "sin resultados". */
    clearMapboxError();
    return r.json();
  }).then(function (data) {
    if (!data) { callback([]); return; }
    var out = [];
    (data.suggestions || []).forEach(function (s) {
      var addr = s.full_address || s.address || '';
      if (!addr || !s.mapbox_id) return; /* Categoría o marca: sin lugar concreto. */
      /* 0.15.2: la distancia que devuelve Search Box (metros desde la
         proximidad) se muestra en el resultado; si no viene, no se
         inventa. */
      out.push({ name: s.name, address: addr, mapbox_id: s.mapbox_id,
        distanceM: (typeof s.distance === 'number' ? s.distance : null) });
    });
    callback(out);
  }).catch(function () { callback([]); });
}

/* Coordenadas reales de un negocio elegido (nunca inventadas). */
function retrievePlace(mapboxId, callback) {
  var token = getMapboxKey();
  if (!token) { callback(null); return; }
  var url = 'https://api.mapbox.com/search/searchbox/v1/retrieve/' +
    encodeURIComponent(mapboxId) +
    '?session_token=' + getSearchSession() +
    '&access_token=' + token;
  fetch(url).then(function (r) {
    if (!r.ok) { noteMapboxError(r.status); return null; } /* 0.15.8: no tratar un error como "sin coordenadas". */
    clearMapboxError();
    return r.json();
  }).then(function (data) {
    if (!data) { callback(null); return; }
    var f = (data.features || [])[0];
    if (!f) { callback(null); return; }
    var pt = featurePoint(f);
    if (!pt) { callback(null); return; }
    var lng = pt.lng, lat = pt.lat;
    if (!inSearchZone(lng, lat)) { callback(null); return; }
    var props = f.properties || {};
    callback({
      name: props.name || '',
      address: props.full_address || props.address || '',
      lat: lat,
      lng: lng
    });
  }).catch(function () { callback(null); });
}

/* 0.15.8: resuelve un texto libre a coordenadas: Search Box primero
   (negocios reales, con nombre canónico y coordenadas de retrieve) y el
   v5 después (direcciones). Devuelve {lat, lng, approx, name} o null.
   0.15.10: el nombre es el CANÓNICO de la API (retrieve o place_name
   del v5), no el texto tecleado: si el guardado usara el texto crudo
   ('galerias') con las coordenadas del lugar resuelto (Altama), texto y
   coordenadas quedaban desacoplados. Nunca inventa coordenadas: si nada
   resuelve, callback(null). */
function resolvePlaceByText(text, callback) {
  searchPlaces(text, function (results) {
    if (results.length) {
      /* 0.15.11: la mejor por número de casa y CP, no la primera a
         ciegas. Si es ambigua, se resuelve con sus coordenadas pero el
         nombre devuelto es el TEXTO ORIGINAL: la importación no debe
         reemplazar "C. 12" por el nombre canónico de la calle
         equivocada. Si la dirección empieza por el nombre, no se
         duplica ("Calle 12, Calle 12 126..."). */
      var pick = pickSuggestResult(results, text, function (r) { return r.address; });
      retrievePlace(pick.result.mapbox_id, function (place) {
        if (place) {
          var nm = place.name + (place.address ? ', ' + place.address : '');
          if (place.address && place.name && place.address.indexOf(place.name) === 0) nm = place.address;
          callback({ lat: place.lat, lng: place.lng, approx: pick.ambiguous, ambiguous: pick.ambiguous, name: pick.ambiguous ? text : nm });
          return;
        }
        resolvePlaceByTextV5(text, callback);
      });
      return;
    }
    resolvePlaceByTextV5(text, callback);
  });
}
function resolvePlaceByTextV5(text, callback) {
  geocode(text, function (geoResults) {
    if (!geoResults.length) { callback(null); return; }
    /* 0.15.11: mismo criterio en el v5 (la mejor por número y CP;
       empate = adivinanza, no exacta). */
    var pick = pickSuggestResult(geoResults, text, function (r) { return r.name; });
    var r = pick.result;
    callback({ lat: r.lat, lng: r.lng, approx: isApproxGeocodeResult(r) || pick.ambiguous, ambiguous: pick.ambiguous, name: pick.ambiguous ? text : r.name });
  });
}

/* ---------------- Búsqueda: distancia y aproximación (0.15.2) ----------------
 * Un resultado de búsqueda se elige mejor con su dirección completa y su
 * distancia, y sabiendo si el pin es exacto o aproximado. La distancia
 * solo se calcula con GPS real (sin GPS no se inventa) y solo con
 * coordenadas reales (las de retrieve o el center del geocodificador). */
function searchDistanceText(lat, lng) {
  if (lat == null || lng == null || !userLocation) return '';
  var d = distanceKm(userLocation[0], userLocation[1], lng, lat);
  if (d < 1) return 'A ' + Math.round(d * 1000) + ' M';
  return 'A ' + d.toFixed(1).replace('.', ',') + ' KM';
}
/* Distancia en metros (la que devuelve Search Box) con el mismo formato. */
function searchDistanceTextM(meters) {
  if (meters == null || !isFinite(meters)) return '';
  if (meters < 1000) return 'A ' + Math.round(meters) + ' M';
  return 'A ' + (meters / 1000).toFixed(1).replace('.', ',') + ' KM';
}
/* ¿El resultado del geocodificador v5 es aproximado? Solo una dirección
 * ('address') o un POI ('poi') tienen coordenadas del punto; una calle,
 * localidad, barrio o código postal da el centro de esa zona, no el
 * número exacto. */
function isApproxGeocodeResult(r) {
  if (!r) return false;
  var t = String(r.placeType || '').toLowerCase();
  if (t === 'address' || t === 'poi') return false;
  if (r.accuracy === 'rooftop' || r.accuracy === 'point') return false;
  return true;
}

/* ---------------- Puntos de interés (POI) ----------------
 * Capa de POIs cercanos (radio de 30 km, como las sugerencias) con
 * categorías que se activan/desactivan UNA POR UNA, cada una con su
 * propio interruptor (8 dic 2026, pedido de Alex). Usa la API Search
 * Box de Mapbox con la llave del usuario; sin llave no se muestra nada
 * (la sección queda oculta y el aviso del mapa ya explica que falta
 * la llave). Al tocar un POI se muestra su nombre y categoría, con
 * opción de trazar ruta hacia él o usarlo como lugar de una misión.
 * Cada categoría se busca con el endpoint de categoría; si la API no
 * devuelve nada o el slug falla, se intenta con una búsqueda de texto
 * (suggest + retrieve) con la palabra en español de la categoría. */
/* Iconos minimalistas estilo GTA (8 dic 2026, pedido de Alex): los emojis
   (⛽☕🍽🌳🎬🏛🎡) se veían horribles; ahora son SVG de línea fina, mismo
   estilo que los botones de filtro (trazo 1.8, esquinas redondas), en
   blanco sobre el color de la categoría. Se inyectan con innerHTML. */
var ICON_OPEN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">';
var ICON_CLOSE = '</svg>';
/* Iconos de tipo de misión (8 dic 2026, pedido de Alex): los pines del
   mapa ya no son gotas; llevan el icono del tipo de misión, el mismo
   SVG de línea fina de los botones de filtro. */
/* Icono del filtro "todas": el globo. */
var ICON_ALL = ICON_OPEN + '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c2.5 2.6 3.8 5.7 3.8 9S14.5 18.4 12 21c-2.5-2.6-3.8-5.7-3.8-9S9.5 5.6 12 3z"/>' + ICON_CLOSE;

/* Biblioteca de iconos de categoría (0.1.0): 20 SVG de línea fina,
   dibujados a mano en el código, mismo estilo que los filtros
   (trazo 1.8, esquinas redondas). Sin emoji, sin color, sin descargas.
   Más el genérico de etiqueta para cuando no hay coincidencia. */
var CATEGORY_ICONS = {
  estrella: ICON_OPEN + '<path d="M12 2.5 14.9 8.6 21.5 9.5 16.7 14.1 18 20.7 12 17.4 6 20.7 7.3 14.1 2.5 9.5 9.1 8.6Z"/>' + ICON_CLOSE,
  lista: ICON_OPEN + '<path d="M9 6h12M9 12h12M9 18h12"/><circle cx="4" cy="6" r="1" fill="currentColor" stroke="none"/><circle cx="4" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="4" cy="18" r="1" fill="currentColor" stroke="none"/>' + ICON_CLOSE,
  casa: ICON_OPEN + '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9 21v-6h6v6"/>' + ICON_CLOSE,
  carrito: ICON_OPEN + '<circle cx="9" cy="20" r="1.6"/><circle cx="18" cy="20" r="1.6"/><path d="M2 3h3l2.6 12.4a1.5 1.5 0 0 0 1.5 1.1h8.6a1.5 1.5 0 0 0 1.5-1.2L21 7H6"/>' + ICON_CLOSE,
  trabajo: ICON_OPEN + '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M3 12h18"/>' + ICON_CLOSE,
  tramite: ICON_OPEN + '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M9 13h6"/><path d="M9 17h6"/>' + ICON_CLOSE,
  familia: ICON_OPEN + '<circle cx="8" cy="8" r="3.2"/><path d="M2.5 20c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><circle cx="16.5" cy="9" r="2.6"/><path d="M15.5 15.3c2.9-.4 5.2 1.3 5.8 4.7"/>' + ICON_CLOSE,
  esposa: ICON_OPEN + '<path d="M12 20.5S3.5 15.5 3.5 9.6C3.5 6.6 5.9 4.5 8.5 4.5c1.5 0 2.8.8 3.5 2 .7-1.2 2-2 3.5-2 2.6 0 5 2.1 5 5.1 0 5.9-8.5 10.9-8.5 10.9Z"/>' + ICON_CLOSE,
  amigos: ICON_OPEN + '<path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5c-1.5 0-3-.4-4.2-1.1L3 20l1.1-5.3A8.5 8.5 0 1 1 21 11.5Z"/>' + ICON_CLOSE,
  salud: ICON_OPEN + '<path d="M3 12h4l2.5-6 4 12L16 12h5"/>' + ICON_CLOSE,
  ejercicio: ICON_OPEN + '<path d="M6.5 6.5v11M3.5 9.5v5M17.5 6.5v11M20.5 9.5v5M6.5 12h11"/>' + ICON_CLOSE,
  finanzas: ICON_OPEN + '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M6 9.5h.01M18 14.5h.01"/>' + ICON_CLOSE,
  estudios: ICON_OPEN + '<path d="m12 4 10 4.5L12 13 2 8.5Z"/><path d="M6.5 10.8V16c0 1.5 2.5 3 5.5 3s5.5-1.5 5.5-3v-5.2"/><path d="M22 8.5V15"/>' + ICON_CLOSE,
  viajes: ICON_OPEN + '<path d="M17.8 19.2 16 11l3.5-3.5a2.1 2.1 0 0 0-3-3L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.2.4c-.2.5 0 1 .5 1.2L9 10l-2 3H4l-1 1 3 2 2 3-1 1 1 1 3-2 3-2 1.7 5c.2.5.7.7 1.2.5l.4-.2c.4-.2.6-.6.5-1.1Z"/>' + ICON_CLOSE,
  carro: ICON_OPEN + '<path d="M5 11 6.5 5.5A2 2 0 0 1 8.4 4h7.2a2 2 0 0 1 1.9 1.5L19 11"/><rect x="3" y="11" width="18" height="6" rx="1.5"/><circle cx="7.5" cy="17.5" r="1.8"/><circle cx="16.5" cy="17.5" r="1.8"/>' + ICON_CLOSE,
  mascotas: ICON_OPEN + '<circle cx="7" cy="9" r="1.8"/><circle cx="12" cy="7" r="1.8"/><circle cx="17" cy="9" r="1.8"/><path d="M12 12c-2.8 0-5 2.2-5 4.2 0 1.4 1.1 2.3 2.5 2.3 1 0 1.7-.5 2.5-.5s1.5.5 2.5.5c1.4 0 2.5-.9 2.5-2.3 0-2-2.2-4.2-5-4.2Z"/>' + ICON_CLOSE,
  cocina: ICON_OPEN + '<path d="M4 10h16v3a6 6 0 0 1-6 6h-4a6 6 0 0 1-6-6Z"/><path d="M2 10h20"/><path d="M9 6c0-1.2 1-1.2 1-2.5M14 6c0-1.2 1-1.2 1-2.5"/>' + ICON_CLOSE,
  regalos: ICON_OPEN + '<rect x="3" y="8" width="18" height="4"/><path d="M5 12v9h14v-9"/><path d="M12 8v13"/><path d="M12 8C12 5 10 3.5 8.5 4 7 4.5 7 8 12 8Zm0 0c0-3 2-4.5 3.5-4 1.5.5 1.5 4-3.5 4Z"/>' + ICON_CLOSE,
  lectura: ICON_OPEN + '<path d="M12 6c-1.8-1.6-4.2-2-8-2v14c3.8 0 6.2.4 8 2 1.8-1.6 4.2-2 8-2V4c-3.8 0-6.2.4-8 2Z"/><path d="M12 6v14"/>' + ICON_CLOSE,
  musica: ICON_OPEN + '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>' + ICON_CLOSE,
  etiqueta: ICON_OPEN + '<path d="M3 3h7l11 11-7 7L3 10Z"/><circle cx="7.5" cy="7.5" r="1.4"/>' + ICON_CLOSE
};
var CATEGORY_ICON_IDS = ['estrella', 'lista', 'casa', 'carrito', 'trabajo', 'tramite', 'familia', 'esposa', 'amigos', 'salud', 'ejercicio', 'finanzas', 'estudios', 'viajes', 'carro', 'mascotas', 'cocina', 'regalos', 'lectura', 'musica'];
/* Palabras clave (sin acentos) para el icono automático, en orden de
   prioridad: la primera que aparezca en el nombre gana. */
var CATEGORY_ICON_KEYWORDS = [
  ['carrito', ['compr', 'super', 'mercado', 'despensa', 'tienda']],
  ['trabajo', ['trabajo', 'oficina', 'laboral', 'empleo']],
  ['tramite', ['tramit', 'gestion', 'documento']],
  ['familia', ['familia', 'familiar']],
  ['esposa', ['esposa', 'esposo', 'novia', 'novio', 'pareja']],
  ['amigos', ['amigo']],
  ['salud', ['salud', 'medico', 'doctor', 'clinica', 'hospital']],
  ['ejercicio', ['ejercicio', 'gym', 'gimnasio', 'deporte', 'correr', 'futbol', 'padel']],
  /* 0.1.1 (8 dic 2026, Alex): listas de banco/dinero (banco, finanzas,
     dinero, pagos, cuentas, tarjeta, etc.) caen en Finanzas. */
  ['finanzas', ['finanza', 'dinero', 'banco', 'pago', 'factura', 'impuesto', 'cuenta', 'tarjeta', 'credito', 'debito', 'ahorro', 'presupuesto', 'deuda', 'nomina', 'salario']],
  ['estudios', ['estudio', 'escuela', 'clase', 'curso', 'universidad', 'tarea']],
  ['viajes', ['viaje', 'vacacion', 'vuelo', 'hotel']],
  ['carro', ['carro', 'auto', 'coche', 'mecanica']],
  ['mascotas', ['mascota', 'perro', 'gato', 'veterinaria']],
  ['cocina', ['cocina', 'receta', 'comida']],
  ['regalos', ['regalo', 'cumple', 'navidad']],
  ['lectura', ['lectura', 'libro', 'leer']],
  ['musica', ['musica', 'cancion', 'guitarra', 'piano']],
  ['casa', ['casa', 'hogar']],
  ['estrella', ['principal', 'estrella', 'favorit']],
  ['lista', ['secundari', 'lista']]
];
var POI_CATEGORIES = [
  { id: 'gasolinera', label: 'GASOLINERAS', slug: 'gas_station', query: 'gasolinera', icon: ICON_OPEN + '<path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16"/><path d="M2 21h14"/><path d="M14 10h2a2 2 0 0 1 2 2v3a1.5 1.5 0 0 0 3 0V7l-2-2"/><path d="M7 7h4"/>' + ICON_CLOSE, color: '#FF9F1C' },
  { id: 'cafe', label: 'CAFÉS', slug: 'coffee', query: 'café', icon: ICON_OPEN + '<path d="M17 8h1a4 4 0 1 1 0 8h-1"/><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z"/><path d="M6 2v2"/><path d="M10 2v2"/><path d="M14 2v2"/>' + ICON_CLOSE, color: '#C68A4B' },
  { id: 'restaurante', label: 'RESTAURANTES', slug: 'restaurant', query: 'restaurante', icon: ICON_OPEN + '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>' + ICON_CLOSE, color: '#FF5C8A' },
  { id: 'parque', label: 'PARQUES', slug: 'park', query: 'parque', icon: ICON_OPEN + '<circle cx="12" cy="8" r="5"/><path d="M12 13v6"/><path d="M8 21h8"/>' + ICON_CLOSE, color: '#2ECC71' },
  { id: 'cine', label: 'CINES', slug: 'movie_theater', query: 'cine', icon: ICON_OPEN + '<path d="M20.2 6 3 11l-.9-2.4c-.3-1.1.3-2.2 1.3-2.5l13.5-4c1.1-.3 2.2.3 2.5 1.3Z"/><path d="m6.2 5.3 3.1 3.9"/><path d="m12.4 3.4 3.1 3.9"/><path d="M3 11h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>' + ICON_CLOSE, color: '#4F8CFF' },
  { id: 'monumento', label: 'MONUMENTOS', slug: 'monument', query: 'monumento', icon: ICON_OPEN + '<path d="m12 2 8 5H4z"/><path d="M6 18v-9"/><path d="M10 18v-9"/><path d="M14 18v-9"/><path d="M18 18v-9"/><path d="M3 22h18"/>' + ICON_CLOSE, color: '#FFD60A' },
  { id: 'recreativo', label: 'RECREATIVO', slug: 'amusement_park', query: 'parque de diversiones', icon: ICON_OPEN + '<circle cx="12" cy="9" r="7"/><circle cx="12" cy="9" r="1.2"/><path d="M12 2v14"/><path d="M5 9h14"/><path d="M7 4l10 10"/><path d="M17 4 7 14"/><path d="M9 21l3-6 3 6"/><path d="M6 21h12"/>' + ICON_CLOSE, color: '#8B3DFF' }
];
var POI_STORAGE = 'misiones:poiOff'; /* ids de categorías apagadas */
var poiEnabled = {}; /* id de categoría -> bool */
var poiMarkers = {}; /* categoría -> [mapboxgl.Marker] */
var poiCache = {}; /* categoría -> [poi], para no volver a pedir al reactivar */
var poiLoading = {};
var poiExpanded = {}; /* categoría -> true si ya se pidieron sus mosaicos */
var poiExpanding = {}; /* categoría -> true mientras cargan los mosaicos */
var poiMoreFound = {}; /* categoría -> true si el mosaico añadió lugares */
var poiLastCenter = null;
/* 0.15.13 (gasto de sesiones): el respaldo de texto de POI quemaba
   ~70 sesiones Search Box por carga completa (7 categorías x hasta 10
   retrieve) sin que el usuario buscara nada; factura $3.48 con 972
   sesiones y solo 500 gratis/mes (preview). Ahora el respaldo SOLO
   corre si la llamada de categoría (medidor Requests, barato) trae
   menos de POI_FALLBACK_MIN resultados, deduplica por id/nombre
   ANTES de recuperar y recupera como máximo POI_FALLBACK_MAX_RETRIEVE
   lugares nuevos. Caso normal (categoría con resultados): 0 sesiones. */
var POI_FALLBACK_MIN = 3;
var POI_FALLBACK_MAX_RETRIEVE = 3;
/* 0.15.14 (catálogo local OSM): guardar POI de Mapbox en base propia
   viola sus términos; OpenStreetMap (ODbL) sí se puede guardar. En la
   zona sembrada (bbox del extracto Geofabrik con el que se sembró
   places.json) las categorías POI se sirven del catálogo local con
   CERO llamadas a Mapbox. Fuera de la zona, o con la categoría local
   vacía en 30 km, se consulta OpenStreetMap vía Overpass; Mapbox en
   vivo solo si Overpass falla (protecciones 0.15.13 intactas). Café
   no se sembró: OSM solo trae 7 cafés con nombre en 30 km del centro
   (cobertura muy pobre), así que café va por Overpass en vivo y se
   verá más pobre que con Mapbox; es el costo de no depender de él. */
var POI_SEED_BBOX = { minLng: -98.15, minLat: 21.95, maxLng: -97.55, maxLat: 22.50 };
var POI_LOCAL_EXCLUDE = { cafe: true };
var poiCatalog = []; /* entradas de places.json de tipos POI (0.15.14) */
var poiLocalAll = {}; /* categoría -> lista local completa en 30 km (para CARGAR MÁS) */
var poiAwaitCatalog = false; /* POI pedidos antes de que cargue places.json */
var placesLoadFailed = false;

function inSeededZone(c) {
  return c[0] >= POI_SEED_BBOX.minLng && c[0] <= POI_SEED_BBOX.maxLng &&
    c[1] >= POI_SEED_BBOX.minLat && c[1] <= POI_SEED_BBOX.maxLat;
}

/* Lista local de una categoría (ordenada por distancia, 30 km), o
   null si toca en vivo, o 'pending' si el catálogo aún no carga. */
function poiLocalList(cat) {
  if (POI_LOCAL_EXCLUDE[cat.id]) return null;
  var c = searchCenter();
  if (!inSeededZone(c)) return null;
  if (!placesLoaded) return placesLoadFailed ? null : 'pending';
  var list = poiCatalog.filter(function (p) {
    return p.type === cat.id && inSearchZone(p.lng, p.lat);
  }).sort(function (a, b) {
    return distanceKm(c[0], c[1], a.lng, a.lat) -
      distanceKm(c[0], c[1], b.lng, b.lat);
  });
  return list.length ? list : null;
}

function poiFromCatalog(p) {
  return { id: p.id, name: p.name, address: p.address || '', lat: p.lat, lng: p.lng };
}

function findPoiCategory(id) {
  for (var i = 0; i < POI_CATEGORIES.length; i++) {
    if (POI_CATEGORIES[i].id === id) return POI_CATEGORIES[i];
  }
  return null;
}

function loadPoiEnabled() {
  POI_CATEGORIES.forEach(function (c) { poiEnabled[c.id] = true; });
  try {
    var off = JSON.parse(localStorage.getItem(POI_STORAGE) || '[]');
    off.forEach(function (id) { poiEnabled[id] = false; });
  } catch (e) { /* Ignorar. */ }
  /* 0.15.5 (bug del pin que pedía 3 toques, reproducido en probe C):
     el chip unificado es UNA sola fuente de verdad, pero el filtro del
     catálogo (placeFilters) se reiniciaba a todo-encendido en cada
     carga mientras el interruptor en vivo (poiEnabled) persistía
     apagado. Resultado: tras recargar, un tipo apagado mostraba su
     chip OFF pero sus círculos seguían en el mapa, y hacían falta
     toques extra para quitarlos. El filtro sigue al interruptor
     persistido para los tipos compartidos (en vivo + catálogo). */
  PLACE_TYPES.forEach(function (t) {
    if (findPoiCategory(t.id)) placeFilters[t.id] = !!poiEnabled[t.id];
  });
}

function savePoiEnabled() {
  var off = POI_CATEGORIES.filter(function (c) { return !poiEnabled[c.id]; })
    .map(function (c) { return c.id; });
  try { localStorage.setItem(POI_STORAGE, JSON.stringify(off)); } catch (e) { /* Ignorar. */ }
}

/* Interruptores por categoría: cada uno muestra u oculta solo su categoría.
   Viven en la sección LUGARES de la leyenda (Forma 2, 0.1.0). */
function renderPoiToggles() {
  renderPoiUnified();
  renderPoiHint();
}

/* Chips unificados de POI (0.15.3): UN solo control por tipo (decisión A
   de Alex): la unión de las categorías en vivo y los tipos del catálogo,
   por id. Los compartidos (parque, monumento) aparecen una sola vez y
   mueven ambos lados. Orden: las categorías en vivo y después los tipos
   solo de catálogo. */
function poiUnifiedItems() {
  var items = [];
  var seen = {};
  POI_CATEGORIES.forEach(function (c) {
    items.push({ id: c.id, label: c.label, icon: c.icon, live: true, cat: !!findPlaceType(c.id) });
    seen[c.id] = true;
  });
  PLACE_TYPES.forEach(function (t) {
    if (seen[t.id]) return;
    items.push({ id: t.id, label: t.plural, icon: t.icon, live: false, cat: true });
  });
  return items;
}
/* ¿El tipo tiene side quest/encargo? Los 7 tipos del catálogo tienen
   plantillas de encargo; las categorías solo en vivo, no. Decide el
   visual del chip seleccionado (rosa completo vs solo margen rosa). */
function typeHasOffer(id) {
  return !!(ERRAND_TEMPLATES[id] || BONUS_CHALLENGES[id]);
}
/* Encendido = todos sus lados aplicables están encendidos (AND). */
function poiUnifiedOn(id) {
  var item = null;
  poiUnifiedItems().forEach(function (x) { if (x.id === id) item = x; });
  if (!item) return false;
  if (item.live && !poiEnabled[id]) return false;
  if (item.cat && !placeFilters[id]) return false;
  return true;
}
function renderPoiUnified() {
  var sec = $('legend-lugares');
  if (!sec) return;
  var hasKey = !!getMapboxKey();
  sec.hidden = !hasKey;
  if (!hasKey) return;
  var box = $('poi-unified');
  if (!box) return;
  box.innerHTML = '';
  var items = poiUnifiedItems();
  var allOn = items.every(function (x) { return poiUnifiedOn(x.id); });
  var chips = [{ id: 'todas', label: 'TODOS', icon: null, n: places.length, on: allOn, offer: false }];
  items.forEach(function (x) {
    var n = null;
    if (x.cat) n = places.filter(function (p) { return p.type === x.id; }).length;
    chips.push({ id: x.id, label: x.label, icon: x.icon, n: n, on: poiUnifiedOn(x.id), offer: typeHasOffer(x.id) });
  });
  chips.forEach(function (c) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'poi-unified-chip' + (c.on ? (c.offer ? ' active active-full' : ' active') : ''); /* 'active' en ambas: seleccionado; 'active-full' añade el rosa completo. */
    b.setAttribute('data-poi-unified', c.id);
    b.setAttribute('aria-pressed', c.on ? 'true' : 'false');
    if (c.icon) {
      var ic = document.createElement('span');
      ic.className = 'poi-unified-chip-icon';
      ic.innerHTML = c.icon;
      b.appendChild(ic);
    }
    var lb = document.createElement('span');
    lb.textContent = c.label;
    b.appendChild(lb);
    if (c.n != null) {
      var n = document.createElement('span');
      n.className = 'place-count';
      n.textContent = String(c.n);
      b.appendChild(n);
    }
    b.addEventListener('click', function () {
      if (c.id === 'todas') togglePoiUnifiedAll(); else togglePoiUnified(c.id);
    });
    box.appendChild(b);
  });
}
function togglePoiUnified(id) {
  var item = null;
  poiUnifiedItems().forEach(function (x) { if (x.id === id) item = x; });
  if (!item) return;
  var next = !poiUnifiedOn(id);
  if (item.live) setPoiCategoryEnabled(id, next);
  if (item.cat) {
    placeFilters[id] = next;
    renderPlaceLayer();
  }
  renderPoiUnified();
  renderPoiHint();
  /* 0.15.4: al cambiar el filtro, las ofertas del tipo apagado salen
     de la píldora SIN contar como ofrecidas (sin la bandera, el
     anti-spam de 24 h las bloquearía al volver a encender el tipo). */
  skipErrandOfferLog = true;
  checkNearbyErrands();
}
function togglePoiUnifiedAll() {
  var items = poiUnifiedItems();
  var allOn = items.every(function (x) { return poiUnifiedOn(x.id); });
  var next = !allOn;
  items.forEach(function (x) {
    if (x.live) setPoiCategoryEnabled(x.id, next);
    if (x.cat) placeFilters[x.id] = next;
  });
  renderPlaceLayer();
  renderPoiUnified();
  renderPoiHint();
  skipErrandOfferLog = true; /* 0.15.4: ver togglePoiUnified. */
  checkNearbyErrands();
}
/* Prende/apaga una categoría en vivo (con su caché/fetch), como hacía
   togglePoiCategory antes de la unificación. */
function setPoiCategoryEnabled(id, on) {
  poiEnabled[id] = on;
  savePoiEnabled();
  /* 0.15.5: el chip unificado mueve ambos lados en el mismo toque: si
     el tipo también vive en el catálogo, su filtro sigue al
     interruptor (sin esto, un lado podía quedarse encendido mientras
     el otro se apagaba y el pin no se quitaba al primer toque). */
  if (findPlaceType(id)) placeFilters[id] = on;
  if (!on) { clearPoiCategory(id); return; }
  if (poiCache[id]) { renderPoiCategory(findPoiCategory(id), poiCache[id]); return; }
  fetchPoiCategory(findPoiCategory(id));
}

/* Contador visible por categoría (8 dic 2026): para ver de un vistazo
   cuántos POIs devolvió la API por categoría, sin abrir la consola.
   Con el botón CARGAR MÁS (0.0.15) junto a cada conteo: solo para las
   categorías activadas con resultados. */
function renderPoiHint() {
  var el = $('poi-hint');
  if (!el) return;
  el.innerHTML = '';
  var parts = [];
  POI_CATEGORIES.forEach(function (cat) {
    if (!poiEnabled[cat.id]) return;
    var n = (poiCache[cat.id] || []).length;
    if (n) parts.push(n + ' ' + cat.label);
  });
  var txt = document.createElement('div');
  txt.className = 'poi-hint-text';
  /* Sin GPS, los lugares son los del área visible del mapa (0.0.18),
     no "cerca de ti": decirlo tal cual. */
  var zone = userLocation ? 'CERCA DE TI (30 KM)' : 'EN ESTA ZONA (30 KM)';
  txt.textContent = parts.length
    ? zone + ': ' + parts.join(' · ') + '. TOCA UN PUNTO PARA VERLO.'
    : zone + '. TOCA UN PUNTO PARA VERLO.';
  el.appendChild(txt);
  var row = document.createElement('div');
  row.className = 'poi-more-row';
  POI_CATEGORIES.forEach(function (cat) {
    if (!poiEnabled[cat.id]) return;
    var n = (poiCache[cat.id] || []).length;
    if (!n) return;
    if (poiExpanded[cat.id] && poiMoreFound[cat.id]) return; /* Ya amplió y sumó: no hay más que pedir. */
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'poi-more-btn';
    b.setAttribute('data-poi-more', cat.id);
    if (poiExpanding[cat.id]) {
      b.disabled = true;
      b.textContent = 'CARGANDO…';
    } else if (poiExpanded[cat.id]) {
      b.disabled = true;
      b.textContent = 'SIN MÁS LUGARES';
    } else {
      b.textContent = 'CARGAR MÁS ' + cat.label;
      b.addEventListener('click', function () { loadMorePois(cat); });
    }
    row.appendChild(b);
  });
  el.appendChild(row);
}

function togglePoiCategory(id) {
  /* 0.15.3: el chip unificado mueve ambos lados; se conserva el nombre
     por compatibilidad. */
  togglePoiUnified(id);
}

function clearPoiCategory(id) {
  (poiMarkers[id] || []).forEach(function (mk) { mk.remove(); });
  poiMarkers[id] = [];
  /* 0.0.21: limpiar también el registro de la delegación. */
  Object.keys(poiByKey).forEach(function (k) {
    if (k.indexOf(id + '|') === 0) delete poiByKey[k];
  });
}

/* ---------------- Catálogo de lugares (0.11.0) ----------------
 * Segunda versión de la serie demo autorizada por Alex (9 dic 2026):
 * lugares reales de Tampico/Madero/Altamira sembrados desde
 * OpenStreetMap y embebidos en places.json. REGLA DE ORO: la app nunca
 * consulta servicios de mapas ni web por usuario para el catálogo; el
 * teléfono solo lee el JSON local (un fetch relativo, sin llave).
 * Cada lugar lleva id estable + referencia a su origen OSM (y QID de
 * Wikidata si existe) para que la 0.12.0 (encargos) y la 0.14.0 (retos)
 * puedan referenciarlo: aceptar copia la misión con referencia al
 * original; rechazar registra el rechazo.
 * Mapa: fuente GeoJSON con clustering propio de Mapbox GL JS, solo los
 * lugares dentro de los límites visibles (como las tarjetas de
 * misiones). La capa de POIs en vivo (Search Box) no se toca: convive.
 * Lista: dentro del drawer, sección LUGARES (corrección de Alex: sin
 * botón "Lugares" en la vista del mapa ni panel aparte), con buscador,
 * filtros por tipo CON CONTADOR y orden por distancia (GPS del usuario;
 * sin GPS, el centro visible del mapa). */
var PLACE_TYPES = [
  { id: 'monumento', label: 'MONUMENTO', plural: 'MONUMENTOS', color: '#FFD60A', encargo: 'FOTO', icon: ICON_OPEN + '<path d="m12 2 8 5H4z"/><path d="M6 18v-9"/><path d="M10 18v-9"/><path d="M14 18v-9"/><path d="M18 18v-9"/><path d="M3 22h18"/>' + ICON_CLOSE },
  { id: 'estatua', label: 'ESTATUA', plural: 'ESTATUAS', color: '#FF9F1C', encargo: 'FOTO', icon: ICON_OPEN + '<circle cx="12" cy="5" r="2.5"/><path d="M9 21v-2h6v2"/><path d="M10 19V9.5h4V19"/><path d="M7 21h10"/>' + ICON_CLOSE },
  { id: 'parque', label: 'PARQUE', plural: 'PARQUES', color: '#2ECC71', encargo: 'ACTIVIDAD', icon: ICON_OPEN + '<circle cx="12" cy="8" r="5"/><path d="M12 13v6"/><path d="M8 21h8"/>' + ICON_CLOSE },
  { id: 'gimnasio', label: 'GIMNASIO', plural: 'GIMNASIOS', color: '#4F8CFF', encargo: 'RETO DEPORTIVO', icon: ICON_OPEN + '<path d="M7 7v10M17 7v10M7 12h10M4 9v6M20 9v6"/>' + ICON_CLOSE },
  { id: 'cancha', label: 'CANCHA', plural: 'CANCHAS', color: '#8B3DFF', encargo: 'RETO DEPORTIVO', icon: ICON_OPEN + '<circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18"/>' + ICON_CLOSE },
  /* 0.15.0 (bug reportado por Alex 9 dic 2026 ~16:16, mismo tipo de error
     que alberca/cancha en la 0.14.0): los estadios eran tipo 'cancha' y
     recibían retos de basquetbol. Tipo propio con plantillas de FÚTBOL;
     la re-siembra mapea leisure=stadium a 'estadio'. Las 7 'cancha' que
     quedan (fútbol, béisbol, basquetbol, skate) usan plantillas NEUTRAS
     sin deporte específico, para que ningún lugar reciba el deporte de
     otro tipo. */
  { id: 'estadio', label: 'ESTADIO', plural: 'ESTADIOS', color: '#E63946', encargo: 'FÚTBOL', icon: ICON_OPEN + '<path d="M3 21h18"/><path d="M5 21V9h14v12"/><path d="M5 13h14"/><path d="M9 21v-5h6v5"/>' + ICON_CLOSE },
  /* 0.14.0 (Bug extra A): las albercas eran tipo 'cancha' en la siembra
     de la 0.11.0 y recibían encargos y retos de fútbol. Tipo propio con
     plantillas de natación; la re-siembra mapea leisure=swimming_pool
     a 'alberca'. */
  { id: 'alberca', label: 'ALBERCA', plural: 'ALBERCAS', color: '#19D3C5', encargo: 'NATACIÓN', icon: ICON_OPEN + '<circle cx="12" cy="5" r="2"/><path d="M3 13c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/><path d="M3 18c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/>' + ICON_CLOSE }
];
var places = []; /* Catálogo cargado de places.json (local). */
var placeById = {}; /* id estable -> lugar, para referenciarlo en la 0.12.0/0.14.0. */
var placesLoaded = false;
var placesLoading = false;
/* 0.14.0: filtros MULTI-SELECCIÓN (antes un solo placeFilter): conjunto
   de tipos seleccionados; por defecto todos. Cero seleccionados = ningún
   lugar visible (ni en la lista ni en el mapa). */
var placeFilters = {};
PLACE_TYPES.forEach(function (t) { placeFilters[t.id] = true; });
/* Proximidad de la oferta (0.14.0, corrección de Alex: el encargo a 15 km
   NO es bug — se decide con pruebas; los rangos cortos ahorran
   consultas al mapa y los largos sirven para planificar). Con GPS,
   devuelve true si el lugar está dentro de su radio (1 km; monumentos
   y estatuas 500 m) — ACCIONABLE, para hacer ahora —, false si está
   lejos — PLANIFICABLE, para guardarlo y hacerlo cuando se esté cerca
   —; sin GPS devuelve null (no se puede confirmar la cercanía). */
function placeOfferRadiusKm(p) {
  return (p.type === 'monumento' || p.type === 'estatua') ? MONUMENT_RADIUS_KM : ERRAND_RADIUS_KM;
}
function placeOfferNear(p) {
  if (!userLocation) return null;
  return placeDistanceKm(p) <= placeOfferRadiusKm(p);
}
function placeOfferProximityText(p) {
  var near = placeOfferNear(p);
  if (near === null) return 'SIN GPS: ACTIVA LA UBICACIÓN PARA SABER SI ESTÁS CERCA.';
  if (near) return 'CERCA · PARA HACER AHORA';
  return placeDistanceText(p) + ' · PARA PLANIFICAR: GUÁRDALO Y HAZLO CUANDO ESTÉS CERCA.';
}

function findPlaceType(id) {
  for (var i = 0; i < PLACE_TYPES.length; i++) {
    if (PLACE_TYPES[i].id === id) return PLACE_TYPES[i];
  }
  return null;
}

/* Centro para ordenar por distancia: el GPS del usuario; sin GPS, el
   centro visible del mapa (igual que los POIs sin GPS, 0.0.18); sin
   mapa, Tampico/Madero. */
function placeSortCenter() {
  if (userLocation) return [userLocation[0], userLocation[1]];
  if (map) {
    try { var c = map.getCenter(); return [c.lng, c.lat]; } catch (e) { /* Sin centro: respaldo. */ }
  }
  return [MAP_CENTER[0], MAP_CENTER[1]];
}

function placeDistanceKm(p) {
  var c = placeSortCenter();
  return distanceKm(c[0], c[1], p.lng, p.lat);
}

function placeDistanceText(p) {
  var d = placeDistanceKm(p);
  if (d < 1) return 'A ' + Math.round(d * 1000) + ' M';
  return 'A ' + d.toFixed(1).replace('.', ',') + ' KM';
}

/* Carga el catálogo local una sola vez. Sin llave de Mapbox no hace
   falta nada: el JSON vive en el propio sitio. Si falla, el mapa sigue
   funcionando (sin catálogo). */
function loadPlaces() {
  if (placesLoaded || placesLoading) return;
  placesLoading = true;
  fetch('places.json').then(function (r) {
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }).then(function (data) {
    var arr = (data && data.places) || data || [];
    places = [];
    placeById = {};
    poiCatalog = [];
    var poiCatalogIds = {};
    arr.forEach(function (p) {
      if (!p || !p.id || !p.name || p.lat == null || p.lng == null) return;
      /* 0.15.14: el catálogo de encargos (PLACE_TYPES) y el catálogo
         POI local comparten places.json; parque/monumento viven en
         ambos. Tipos desconocidos en los dos lados: fuera. */
      if (findPlaceType(p.type) && !placeById[p.id]) {
        places.push(p);
        placeById[p.id] = p;
      }
      if (findPoiCategory(p.type) && !poiCatalogIds[p.id]) {
        poiCatalogIds[p.id] = true;
        poiCatalog.push(p);
      }
    });
    placesLoaded = true;
    placesLoading = false;
    renderPlaceLayer();
    renderPoiUnified(); /* 0.15.3: con el catálogo ya se saben los conteos por tipo de los chips unificados. */
    renderDiscoveryList(); /* 0.15.3: con el catálogo ya se pueden emparejar las fotos de los eventos. */
    checkNearbyErrands(); /* 0.12.0: con el catálogo cargado ya se puede ofrecer. */
    /* 0.15.14: POI pedidos antes de que cargara el catálogo. */
    if (poiAwaitCatalog) { poiAwaitCatalog = false; fetchPois(true); }
  }).catch(function () {
    placesLoading = false;
    placesLoadFailed = true;
    /* Sin catálogo, los POI en espera caen a Overpass/Mapbox. */
    if (poiAwaitCatalog) { poiAwaitCatalog = false; fetchPois(true); }
  });
}

/* GeoJSON del catálogo, solo con los lugares dentro de los límites
   visibles del mapa (como las tarjetas de misiones, 0.0.17). */
function placesGeoJson() {
  var bounds = null;
  try { bounds = map.getBounds(); } catch (e) { bounds = null; }
  var feats = places.filter(function (p) {
    if (isPlaceReported(p.id)) return false; /* 0.14.0: reportado, fuera. */
    if (!placeFilters[p.type]) return false; /* 0.14.0: tipo des-seleccionado, fuera. */
    if (!bounds) return true;
    try { return bounds.contains([p.lng, p.lat]); } catch (e) { return true; }
  }).map(function (p) {
    return {
      type: 'Feature',
      properties: { id: p.id, name: p.name, type: p.type },
      geometry: { type: 'Point', coordinates: [p.lng, p.lat] }
    };
  });
  return { type: 'FeatureCollection', features: feats };
}

/* Capa del catálogo en el mapa: fuente GeoJSON con clustering propio de
   Mapbox GL JS (sin librerías externas nuevas), clústeres con contador
   y puntos con el color de su tipo. Se repone al cambiar de estilo
   (como la ruta) y se re-filtra al mover el mapa o cambiar el zoom. */
function renderPlaceLayer() {
  if (!map || !placesLoaded) return;
  try {
    var src = map.getSource('places-catalog');
    if (!src) {
      map.addSource('places-catalog', {
        type: 'geojson',
        data: placesGeoJson(),
        cluster: true,
        clusterMaxZoom: 14,
        clusterRadius: 50
      });
      map.addLayer({
        id: 'places-clusters',
        type: 'circle',
        source: 'places-catalog',
        filter: ['has', 'point_count'],
        paint: {
          'circle-color': '#FF2D78',
          'circle-radius': ['step', ['get', 'point_count'], 18, 10, 24, 30, 32],
          'circle-stroke-width': 2,
          'circle-stroke-color': '#FFFFFF'
        }
      });
      map.addLayer({
        id: 'places-cluster-count',
        type: 'symbol',
        source: 'places-catalog',
        filter: ['has', 'point_count'],
        layout: {
          'text-field': ['get', 'point_count_abbreviated'],
          'text-size': 12
        },
        paint: { 'text-color': '#FFFFFF' }
      });
      var colorByType = ['match', ['get', 'type']];
      PLACE_TYPES.forEach(function (t) { colorByType.push(t.id, t.color); });
      colorByType.push('#FF2D78');
      map.addLayer({
        id: 'places-points',
        type: 'circle',
        source: 'places-catalog',
        filter: ['!', ['has', 'point_count']],
        paint: {
          'circle-color': colorByType,
          'circle-radius': 8,
          'circle-stroke-width': 2,
          'circle-stroke-color': '#FFFFFF'
        }
      });
      map.on('click', 'places-clusters', function (e) {
        var f = (e.features || [])[0];
        if (!f || !map.getSource('places-catalog')) return;
        map.getSource('places-catalog').getClusterExpansionZoom(
          f.properties.cluster_id,
          function (err, zoom) {
            if (err) return;
            map.easeTo({ center: f.geometry.coordinates, zoom: zoom });
          });
      });
      map.on('click', 'places-points', function (e) {
        var f = (e.features || [])[0];
        if (!f || !f.properties) return;
        openPlacePopup(placeById[f.properties.id]);
      });
    } else {
      src.setData(placesGeoJson());
    }
  } catch (e) { /* Sin mapa o estilo sin cargar: el próximo render lo repone. */ }
}

/* Ficha de un lugar del catálogo (0.15.2: MISMA tarjeta .map-card que
   las de misión, Casa y PIN COLOCADO — ya no es un Popup de Mapbox).
   Misma estructura (icono de color + cuerpo), mismo clampMapCard
   (arriba/abajo, píldora, FAB, columna de controles), misma altura
   máxima con scroll y mismo cierre (✕ propia + tocar fuera). El
   contenido de encargo (ENCARGO: plantilla, ACEPTAR/RECHAZAR, misión
   bonus, élite, CÓMO LLEGAR, ABRIR EN MAPS, REPORTAR) se mantiene
   intacto; solo cambia el contenedor. El disparador sigue siendo solo
   al tocar el pin del lugar: los encargos no aparecen solos. */
var placeCard = null; /* Tarjeta de lugar/encargo abierta (0.15.2). */
var placeCardPlace = null; /* Lugar cuya tarjeta está abierta. */
var placeCardOutsideHandler = null;

/* Cierra la tarjeta de lugar/encargo (0.15.2). */
function closePlaceCard() {
  if (placeCard && placeCard.parentNode) placeCard.parentNode.removeChild(placeCard);
  placeCard = null;
  placeCardPlace = null;
  if (placeCardOutsideHandler) {
    try { document.removeEventListener('pointerdown', placeCardOutsideHandler, true); } catch (e) { /* Seguir. */ }
    placeCardOutsideHandler = null;
  }
  refreshOverlayState();
}

/* Reposiciona la tarjeta de lugar junto a su pin (0.15.2): la llama
   positionMapCards en cada movimiento del mapa (con pitch y sin él),
   igual que la tarjeta de Casa. */
function positionPlaceCard() {
  if (!placeCard || !map || !placeCardPlace) return;
  /* 0.15.4: si el pin sale de la pantalla, la ficha se cierra (no se
     queda flotando); salvo durante un vuelo de la app. */
  if (!pinOnScreen(placeCardPlace.lng, placeCardPlace.lat)) {
    if (!cameraFlying) closePlaceCard();
    return;
  }
  var p = null;
  try { p = map.project([placeCardPlace.lng, placeCardPlace.lat]); } catch (e) { p = null; }
  if (!p) return;
  clampMapCard(placeCard, p.x, p.y - 14);
}

function openPlacePopup(p) {
  if (!map || !p || p.lat == null || p.lng == null) return;
  closeMissionPopup();
  var layer = $('map-cards');
  if (!layer) return;
  var t = findPlaceType(p.type);
  var color = t ? t.color : '#FF2D78';
  var card = document.createElement('div');
  card.className = 'map-card place-card';
  card.id = 'place-card';
  card.style.borderLeftColor = color;
  var icon = document.createElement('span');
  icon.className = 'map-card-icon';
  icon.style.background = color;
  icon.innerHTML = t ? t.icon : '';
  var body = document.createElement('div');
  body.className = 'map-card-body';
  var headRow = document.createElement('div');
  headRow.className = 'place-card-head';
  var title = document.createElement('span');
  title.className = 'map-card-title';
  title.textContent = p.name;
  var closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'place-card-close';
  closeBtn.textContent = '✕';
  closeBtn.setAttribute('aria-label', 'Cerrar ficha del lugar');
  closeBtn.addEventListener('click', function (e) { e.stopPropagation(); closePlaceCard(); });
  headRow.appendChild(title);
  headRow.appendChild(closeBtn);
  body.appendChild(headRow);
  var meta = document.createElement('div');
  meta.className = 'map-card-meta';
  var typeEl = document.createElement('span');
  typeEl.className = 'mission-popup-type';
  typeEl.textContent = t ? t.label : (p.type || '').toUpperCase();
  typeEl.style.background = color;
  meta.appendChild(typeEl);
  var dist = placeDistanceText(p);
  if (dist) {
    var distEl = document.createElement('span');
    distEl.className = 'map-card-dist';
    distEl.textContent = dist;
    meta.appendChild(distEl);
  }
  body.appendChild(meta);
  if (p.photo) {
    var img = document.createElement('img');
    img.className = 'place-popup-photo';
    img.src = p.photo;
    img.alt = p.name;
    img.loading = 'lazy';
    body.appendChild(img);
  }
  var desc = document.createElement('p');
  desc.className = 'mission-popup-desc';
  desc.textContent = p.description || 'SIN DESCRIPCIÓN REGISTRADA.';
  body.appendChild(desc);
  /* 0.12.0: el aviso "LOS ENCARGOS LLEGAN EN LA 0.12.0." se sustituye
     por el flujo real: encargo con ACEPTAR / RECHAZAR y misión bonus. */
  body.appendChild(placeErrandBlock(p));
  body.appendChild(placeChallengeBlock(p));
  body.appendChild(placeEliteBlock(p)); /* 0.13.0: encargo de élite (nivel 8+). */
  var actions = document.createElement('div');
  actions.className = 'mission-popup-actions';
  var errLine = document.createElement('p');
  errLine.className = 'mission-popup-error';
  errLine.hidden = true;
  var btnRoute = document.createElement('button');
  btnRoute.type = 'button';
  btnRoute.className = 'btn btn-primary';
  btnRoute.textContent = 'CÓMO LLEGAR';
  btnRoute.addEventListener('click', function () {
    /* Como la ficha del POI (0.0.10): solo se cierra si la ruta ya se
       dibujó; si falla, el motivo queda visible aquí mismo. */
    errLine.hidden = true;
    requestRoute({ title: p.name, lat: p.lat, lng: p.lng }, function () {
      closeMissionPopup();
    }, function (msg) {
      errLine.textContent = msg + ' PRUEBA CON ABRIR EN MAPS.';
      errLine.hidden = false;
    });
  });
  var btnMaps = document.createElement('button');
  btnMaps.type = 'button';
  btnMaps.className = 'btn';
  btnMaps.textContent = 'ABRIR EN MAPS';
  btnMaps.addEventListener('click', function () {
    window.open('https://www.google.com/maps/dir/?api=1&destination=' + p.lat + ',' + p.lng, '_blank');
  });
  actions.appendChild(btnRoute);
  actions.appendChild(btnMaps);
  body.appendChild(actions);
  body.appendChild(errLine);
  /* 0.14.0: REPORTAR un lugar que ya no existe o está cerrado: se oculta
     para este usuario y el reporte queda guardado para el backend. */
  var btnReport = document.createElement('button');
  btnReport.type = 'button';
  btnReport.className = 'btn place-report-btn';
  btnReport.textContent = 'REPORTAR: YA NO EXISTE / CERRADO';
  btnReport.addEventListener('click', function () {
    if (window.confirm('¿REPORTAR "' + p.name.toUpperCase() + '" COMO CERRADO O INEXISTENTE? SE OCULTARÁ PARA TI.')) {
      reportPlace(p);
    }
  });
  body.appendChild(btnReport);
  card.appendChild(icon);
  card.appendChild(body);
  layer.appendChild(card);
  placeCard = card;
  placeCardPlace = p;
  positionPlaceCard();
  /* Tocar fuera cierra la tarjeta (como la de Casa; la ✕ también la
     cierra). Los pines de lugar son capas del mapa: el pointerdown que
     abre otro lugar cierra primero esta y el click abre la nueva. */
  placeCardOutsideHandler = function (e) {
    if (placeCard && placeCard.contains(e.target)) return;
    closePlaceCard();
  };
  document.addEventListener('pointerdown', placeCardOutsideHandler, true);
  refreshOverlayState();
}

/* ---------------- Encargos por cercanía + misiones bonus (0.12.0) ----------------
 * Primer paquete por afinidad de la serie demo (decisión de Alex 9 dic
 * 2026, 13:07). Función GRATUITA (encargos) con implementación real,
 * sin backend; misiones bonus como prototipo premium con XP extra.
 * La ficha del lugar sustituye el aviso "LOS ENCARGOS LLEGAN EN LA
 * 0.12.0." por el flujo real: encargo con ACEPTAR / RECHAZAR y reto
 * bonus con ACEPTAR MISIÓN BONUS / RECHAZAR.
 * Modelo de datos (decidido en la 0.11.0): aceptar COPIA la misión a
 * la cuenta del usuario (localStorage) CON REFERENCIA AL ORIGINAL
 * (catalogRef: { placeId, templateId, kind }), para que las
 * correcciones del catálogo lleguen sin borrar avance/foto/XP;
 * rechazar REGISTRA el rechazo (mismo patrón que los títulos
 * descartados de la 0.4.0) y no se vuelve a ofrecer ese encargo.
 * Anti-spam (regla decidida): un mismo lugar no se vuelve a ofrecer
 * hasta pasadas 24 h desde su última oferta; un encargo aceptado o
 * rechazado no se vuelve a ofrecer nunca (la ficha permite VOLVER A
 * OFRECER para deshacer el rechazo). Solo una oferta a la vez (la más
 * cercana). Sin notificar en vehículo: velocidad GPS > 25 km/h
 * suprime las ofertas. Todo dentro de la app con la app abierta: el
 * push con la app cerrada necesita app nativa/Capacitor y es decisión
 * de backend; NO se finge (pendiente documentado en la spec, ítem 71).
 * El dinero de los encargos llega con la economía en la 0.13.0: el
 * gancho es onErrandComplete(m), llamado desde completeMission(). */
var ERRAND_RADIUS_KM = 1; /* Encargos de actividad: a 1 km o menos. */
var MONUMENT_RADIUS_KM = 0.5; /* Monumentos y estatuas: a 500 m o menos. */
var ERRAND_VEHICLE_KMH = 25; /* Por encima, en vehículo: no se ofrece nada. */
var ERRAND_OFFER_COOLDOWN_MS = 24 * 3600 * 1000; /* Anti-spam: 1 oferta por lugar y día. */
var BONUS_XP_MIN = 100; /* Misiones bonus: XP extra dentro del rango aprobado (100–300). */
var BONUS_XP_MAX = 300;
var userSpeedKmh = null; /* Última velocidad GPS conocida (km/h); null = desconocida. */
var pillOffers = []; /* Ofertas cercanas mostradas ahora mismo en la píldora (0.14.0). */
var errandListOpen = false; /* La lista de encargos cercanos está abierta (0.14.0). */
var errandOfferLog = {}; /* placeId -> ms de la última oferta (anti-spam 24 h). */
var rejectedErrands = []; /* Claves 'placeId:templateId' rechazadas, por usuario. */
var bonusChallengesOn = true; /* Interruptor propio de las misiones bonus (demo: encendido). */

/* Líneas de ANONIMO para monumentos y estatuas (rotación por lugar). */
var ANONIMO_LINES = [
  'ANONIMO: Nuevo encargo cerca de ti',
  'ANONIMO: Indaga en el punto de interés cercano',
  'ANONIMO: Sondeo de zona disponible',
  'ANONIMO: Escaneo de estatuilla disponible'
];
/* Descripciones estilo encargo (rotación por lugar). La de la campana
   de la catedral solo se usa si el lugar es una catedral. */
var ANONIMO_DESCS = [
  'Saca una foto de esa estatua y envíasela al contacto',
  'Fotografía el monumento sin llamar la atención',
  'El cliente quiere una foto de la campana de la catedral. Mándala en cuanto la tengas',
  'El cliente necesita una foto de esa estatua ya. No hagas ruido',
  'El contacto paga bien por una foto de esa estatuilla. Encárgate',
  'Hay alguien pagando por una foto de esa estatua. Es trabajo fácil'
];

/* Plantillas de encargo por tipo de lugar. `{name}` se sustituye por
   el nombre del lugar. `match` (opcional) es una plantilla especial
   por nombre: si coincide, se usa esa antes que la rotación (p. ej.
   el paseo en kayak solo en el Parque Fray Andres). La rotación es
   determinista por id del lugar: cada lugar siempre ofrece el mismo
   encargo hasta que el catálogo cambie. */
var ERRAND_TEMPLATES = {
  monumento: [
    { id: 'foto', title: 'Foto de {name}', desc: 'Saca una foto de esa estatua y envíasela al contacto' },
    { id: 'foto-discreta', title: 'Foto discreta de {name}', desc: 'Fotografía el monumento sin llamar la atención' },
    { id: 'foto-urgente', title: 'Foto urgente de {name}', desc: 'El cliente necesita una foto de esa estatua ya. No hagas ruido' }
  ],
  estatua: [
    { id: 'foto', title: 'Foto de {name}', desc: 'Saca una foto de esa estatua y envíasela al contacto' },
    { id: 'foto-discreta', title: 'Foto discreta de {name}', desc: 'Fotografía el monumento sin llamar la atención' },
    { id: 'foto-urgente', title: 'Foto urgente de {name}', desc: 'El contacto paga bien por una foto de esa estatuilla. Encárgate' }
  ],
  parque: [
    { id: 'kayak', title: 'Paseo en Kayak en {name}', desc: 'Da un paseo en kayak y manda una foto del recorrido.', match: /fray andr/i },
    { id: 'recorrido', title: 'Recorrido por {name}', desc: 'Recorre el parque y reporta qué hay: juegos, bancas, sombra.' },
    { id: 'tarde', title: 'Tarde en {name}', desc: 'Pasa la tarde en el parque y manda una foto del lugar.' },
    { id: 'caminata', title: 'Caminata en {name}', desc: 'Camina el parque de punta a punta y anota lo que veas.' }
  ],
  cancha: [
    { id: 'partido', title: 'Partido en {name}', desc: 'Juega un partido en la cancha y manda el marcador.' },
    { id: 'entreno', title: 'Entrenamiento en {name}', desc: 'Entrena una hora en la cancha y reporta cómo está.' }
  ],
  /* 0.15.0: encargos de fútbol, solo para estadios. */
  estadio: [
    { id: 'partido-estadio', title: 'Partido en {name}', desc: 'Juega un partido en el estadio y manda el marcador.' },
    { id: 'entreno-estadio', title: 'Entrenamiento en {name}', desc: 'Entrena una hora en el estadio y reporta cómo está el campo.' }
  ],
  gimnasio: [
    { id: 'sesion', title: 'Sesión en {name}', desc: 'Completa una sesión de entrenamiento en el gimnasio.' },
    { id: 'rutina', title: 'Rutina en {name}', desc: 'Haz tu rutina completa en el gimnasio y anota el equipo que usaste.' }
  ],
  /* 0.14.0 (Bug extra A): plantillas de natación, nunca de cancha/fútbol. */
  alberca: [
    { id: 'nada-largos', title: 'Nada 20 largos en {name}', desc: 'Nada 20 largos en la alberca y reporta tu tiempo.' },
    { id: 'sesion-natacion', title: 'Sesión de natación en {name}', desc: 'Completa una sesión de natación en la alberca.' }
  ]
};

/* Misiones bonus por tipo de lugar (prototipo premium, XP extra 100–300;
   el reparto exacto XP/dinero se afina en la 0.13.0 con la economía).
   `bolos` y `billar` existen pero no se activan: el catálogo actual
   no tiene ningún lugar de esos tipos; se activan solos cuando el
   catálogo los gane. */
var BONUS_CHALLENGES = {
  /* 0.15.0 (auditoría, spec ítem 94): las 7 'cancha' que quedan mezclan
     fútbol, béisbol, basquetbol y skate, así que sus misiones bonus son
     NEUTRAS, sin deporte específico: ninguna nombra basquetbol, gol,
     béisbol ni skate. El fútbol vive en 'estadio'. */
  cancha: [
    { id: 'gana-partido', title: 'Gana un partido en la cancha', desc: 'Gana el partido en la cancha.', xp: 200 },
    { id: 'partido-extrano', title: 'Juega un partido con un extraño', desc: 'Reta a alguien que no conozcas a un partido en la cancha.', xp: 200 },
    { id: 'tres-seguidos', title: 'Gana 3 partidos seguidos', desc: 'Gana 3 partidos seguidos en la cancha.', xp: 300 }
  ],
  /* 0.15.0: misiones bonus de FÚTBOL, solo para estadios. 'gana-sin-gol'
     se muda aquí desde 'cancha' (era la misión bonus que le tocó por hash al
     Estadio Tamaulipas y el que reportó Alex). */
  estadio: [
    { id: 'gana-sin-gol', title: 'Gana un partido sin que te metan gol', desc: 'Gana el partido y que no te metan ni un gol.', xp: 300 },
    { id: 'hat-trick', title: 'Marca 3 goles en un partido', desc: 'Marca 3 goles en el mismo partido en el estadio.', xp: 200 },
    { id: 'tanda-penales', title: 'Gana una tanda de penales', desc: 'Gana la tanda de penales en el estadio.', xp: 100 }
  ],
  gimnasio: [
    { id: 'cincuenta-sentadillas', title: 'Haz 50 sentadillas seguidas', desc: '50 sentadillas seguidas, sin parar, en el gimnasio.', xp: 200 },
    { id: 'peso-corporal', title: 'Levanta tu peso corporal', desc: 'Levanta tu peso corporal en peso muerto.', xp: 300 }
  ],
  parque: [
    { id: 'corre-5k', title: 'Corre 5 km en el parque', desc: 'Corre 5 km dentro del parque.', xp: 200 },
    { id: 'veinte-flexiones', title: 'Haz 20 flexiones en el parque', desc: '20 flexiones seguidas en el parque.', xp: 100 }
  ],
  monumento: [
    { id: 'foto-amanecer', title: 'Fotografía el monumento al amanecer', desc: 'Saca la foto del monumento al amanecer.', xp: 200 },
    { id: 'foto-angulo', title: 'Fotografía el monumento desde un ángulo que nadie haya visto', desc: 'Busca un ángulo nuevo del monumento y fotografíalo.', xp: 100 }
  ],
  estatua: [
    { id: 'imita-pose', title: 'Saca una foto de la estatua imitando su pose', desc: 'Imita la pose de la estatua y que alguien te fotografíe.', xp: 200 },
    { id: 'foto-sin-que-te-vean', title: 'Fotografía la estatua sin que nadie te vea hacerlo', desc: 'Fotografía la estatua sin llamar la atención.', xp: 100 }
  ],
  /* 0.14.0 (Bug extra A): retos de natación, nunca de fútbol. */
  alberca: [
    { id: 'nada-1km', title: 'Nada 1 km sin parar', desc: 'Nada 1 km sin parar en la alberca.', xp: 200 },
    { id: 'cincuenta-largos', title: 'Nada 50 largos seguidos', desc: '50 largos seguidos sin parar.', xp: 300 }
  ],
  bolos: [
    { id: 'tres-chuzas', title: 'Haz al menos 3 chuzas en bolos', desc: 'Haz al menos 3 chuzas en una partida de bolos.', xp: 200 }
  ],
  billar: [
    { id: 'gana-sin-meter', title: 'Gana en el billar sin meter ni una bola de tu rival', desc: 'Gana la partida sin meter ni una bola de tu rival.', xp: 300 }
  ]
};

function hashStr(s) {
  var h = 0;
  s = String(s || '');
  for (var i = 0; i < s.length; i++) { h = ((h << 5) - h + s.charCodeAt(i)) | 0; }
  return Math.abs(h);
}

function errandTemplateFor(place) {
  var list = ERRAND_TEMPLATES[place.type] || [];
  if (!list.length) return null;
  for (var i = 0; i < list.length; i++) {
    if (list[i].match && list[i].match.test(place.name || '')) return list[i];
  }
  var pool = list.filter(function (t) { return !t.match; });
  if (!pool.length) pool = list;
  return pool[hashStr(place.id) % pool.length];
}

function challengeFor(place) {
  var list = BONUS_CHALLENGES[place.type] || [];
  if (!list.length) return null;
  return list[hashStr(place.id) % list.length];
}

/* ---------------- Estado de encargos (por usuario) ---------------- */
function errandOfferedKey() { return 'misiones:errand-offered:' + userId; }
function rejectedErrandsKey() { return 'misiones:rejected-errands:' + userId; }
function loadErrandState() {
  try {
    var raw = localStorage.getItem(errandOfferedKey());
    errandOfferLog = raw ? JSON.parse(raw) : {};
    if (!errandOfferLog || typeof errandOfferLog !== 'object') errandOfferLog = {};
  } catch (e) { errandOfferLog = {}; }
  try {
    var raw2 = localStorage.getItem(rejectedErrandsKey());
    rejectedErrands = raw2 ? JSON.parse(raw2) : [];
    if (!Array.isArray(rejectedErrands)) rejectedErrands = [];
  } catch (e) { rejectedErrands = []; }
  loadBonusChallenges();
}
function saveErrandState() {
  try { localStorage.setItem(errandOfferedKey(), JSON.stringify(errandOfferLog)); } catch (e) { /* Ignorar. */ }
  try { localStorage.setItem(rejectedErrandsKey(), JSON.stringify(rejectedErrands)); } catch (e) { /* Ignorar. */ }
}
function errandKey(placeId, templateId) { return placeId + ':' + templateId; }
function isErrandRejected(placeId, templateId) { return rejectedErrands.indexOf(errandKey(placeId, templateId)) !== -1; }
function rejectErrandKey(placeId, templateId) {
  var k = errandKey(placeId, templateId);
  if (rejectedErrands.indexOf(k) === -1) { rejectedErrands.push(k); saveErrandState(); }
}
function unrejectErrandKey(placeId, templateId) {
  var k = errandKey(placeId, templateId);
  var i = rejectedErrands.indexOf(k);
  if (i !== -1) { rejectedErrands.splice(i, 1); saveErrandState(); }
}

/* ---------------- Lugares reportados (0.14.0) ----------------
 * Un lugar que ya no existe o está cerrado se REPORTA desde su ficha:
 * se oculta para ese usuario (lista, mapa y ofertas) y el reporte queda
 * guardado en localStorage (id, nombre, motivo y fecha) para recogerlo
 * cuando haya backend. Las misiones ya aceptadas de ese lugar no se
 * tocan. */
function reportedPlacesKey() { return 'misiones:reported-places:' + userId; }
var reportedPlaces = []; /* [{id, name, reason, at}] */
function loadReportedPlaces() {
  try {
    var raw = localStorage.getItem(reportedPlacesKey());
    reportedPlaces = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(reportedPlaces)) reportedPlaces = [];
  } catch (e) { reportedPlaces = []; }
}
function saveReportedPlaces() {
  try { localStorage.setItem(reportedPlacesKey(), JSON.stringify(reportedPlaces)); } catch (e) { /* Ignorar. */ }
}
function isPlaceReported(placeId) {
  for (var i = 0; i < reportedPlaces.length; i++) {
    if (reportedPlaces[i].id === placeId) return true;
  }
  return false;
}
function reportPlace(p) {
  if (!p || isPlaceReported(p.id)) return;
  reportedPlaces.push({ id: p.id, name: p.name, reason: 'ya no existe / cerrado', at: Date.now() });
  saveReportedPlaces();
  closeMissionPopup();
  renderPlaceLayer();
  checkNearbyErrands();

}

/* Interruptor propio de las misiones bonus (0.12.0, por pieza; la 0.13.0
   lo conectará al modo demo con candado "Premium" cuando esté
   apagado). Por defecto ENCENDIDO en el demo, así los retos se ven.
   NO es el interruptor de Ajustes del modo demo: eso es 0.13.0. */
function loadBonusChallenges() {
  try { bonusChallengesOn = localStorage.getItem('misiones:bonus-challenges') !== '0'; } catch (e) { bonusChallengesOn = true; }
}
function setBonusChallenges(on) {
  bonusChallengesOn = !!on;
  try { localStorage.setItem('misiones:bonus-challenges', bonusChallengesOn ? '1' : '0'); } catch (e) { /* Ignorar. */ }
}

function hasErrandMission(placeId, templateId) {
  for (var i = 0; i < missions.length; i++) {
    var c = missions[i].catalogRef;
    if (c && c.placeId === placeId && c.templateId === templateId) return true;
  }
  return false;
}

function anonimoLineFor(place) {
  return ANONIMO_LINES[hashStr(place.id + ':line') % ANONIMO_LINES.length];
}
function anonimoDescFor(place) {
  var isCathedral = /catedral/i.test(place.name || '');
  var d = ANONIMO_DESCS[hashStr(place.id + ':desc') % ANONIMO_DESCS.length];
  if (!isCathedral && /campana de la catedral/i.test(d)) d = ANONIMO_DESCS[0];
  return d;
}

/* Píldora única de encargos cercanos (0.14.0; sustituye al banner de
   la 0.12.0: al abrir la app ya no hay lluvia de mensajes, uno por
   encargo). La píldora cuenta SOLO los cercanos: sin GPS no hay
   oferta; en vehículo (> 25 km/h) tampoco; monumento/estatua a 500 m
   o menos (ANONIMO) y el resto a 1 km o menos; sin re-ofrecer lo ya
   aceptado, lo rechazado ni un lugar ofrecido hace menos de 24 h. Los
   lugares lejanos NO entran en la píldora: viven en la lista y en el
   mapa para planificar (su ficha los marca como planificables, ítem
   83) y aceptar uno lejano es guardarlo para después. */
function offerForPlace(p) {
  var tpl = errandTemplateFor(p);
  if (!tpl) return null;
  if (isErrandRejected(p.id, tpl.id)) return null;
  if (hasErrandMission(p.id, tpl.id)) return null;
  var now = Date.now();
  var last = errandOfferLog[p.id] || 0;
  if (now - last < ERRAND_OFFER_COOLDOWN_MS) return null;
  var d = distanceKm(userLocation[0], userLocation[1], p.lng, p.lat);
  if (d > placeOfferRadiusKm(p)) return null;
  var o = { place: p, template: tpl, kind: 'errand', distKm: d };
  if (p.type === 'monumento' || p.type === 'estatua') {
    o.anonimo = true;
    o.line = anonimoLineFor(p);
    o.text = anonimoDescFor(p);
  } else {
    o.anonimo = false;
    o.line = tpl.title.replace('{name}', p.name);
    o.text = tpl.desc;
  }
  return o;
}

/* Todas las ofertas cercanas ahora mismo, ordenadas por distancia. */
function findNearbyOffers() {
  if (!userLocation || !placesLoaded || !places.length) return [];
  if (userSpeedKmh != null && userSpeedKmh > ERRAND_VEHICLE_KMH) return [];
  var out = [];
  for (var i = 0; i < places.length; i++) {
    var p = places[i];
    if (isPlaceReported(p.id)) continue; /* 0.14.0: reportado, fuera. */
    /* 0.15.4: un tipo apagado en el filtro no ofrece sus encargos (ni
       en la píldora ni en la lista); el encargo ya aceptado es misión
       y no le afecta. */
    if (!poiUnifiedOn(p.type)) continue;
    var o = offerForPlace(p);
    if (o) out.push(o);
  }
  out.sort(function (a, b) { return a.distKm - b.distKm; });
  return out;
}

/* La mejor oferta por cercanía (compatibilidad: la más cercana de la lista). */
function findNearbyOffer() {
  var list = findNearbyOffers();
  return list.length ? list[0] : null;
}

/* Re-evalúa las ofertas con la posición actual y actualiza la píldora.
   Las ofertas que SALEN de la píldora (el usuario se aleja, la acepta
   o la rechaza) cuentan como ofrecidas para el anti-spam de 24 h; la
   oferta que sigue en la píldora no la suprime su propio registro.
   Se llama al llegar el GPS, al cargar el catálogo y al aceptar o
   rechazar. */
/* 0.15.4: el próximo renderErrandPill NO registra como ofrecidas las
   ofertas que salen de la píldora (lo pone el cambio de filtro de
   POIs, no el usuario alejándose ni aceptando/rechazando). */
var skipErrandOfferLog = false;
function checkNearbyErrands() { renderErrandPill(); }
function renderErrandPill() {
  var offers = findNearbyOffers();
  var old = pillOffers;
  pillOffers = offers;
  var logged = false;
  if (!skipErrandOfferLog) {
    old.forEach(function (o) {
      var still = false;
      offers.forEach(function (n) { if (n.place.id === o.place.id) still = true; });
      if (!still) { errandOfferLog[o.place.id] = Date.now(); logged = true; }
    });
  }
  skipErrandOfferLog = false;
  if (logged) saveErrandState();
  var pill = $('errand-pill');
  if (!pill) return;
  if (!offers.length) {
    pill.hidden = true;
    closeErrandList();
    return;
  }
  /* La píldora ES la notificación: ya no hay ningún aviso flotante
     que tape su texto. */
  var countEl = $('errand-pill-count');
  if (countEl) countEl.textContent = offers.length === 1
    ? '1 ENCARGO CERCA DE TI'
    : offers.length + ' ENCARGOS CERCA DE TI';
  pill.hidden = false;
  positionMapCards(); /* Las tarjetas se apartan de la píldora. */
  if (errandListOpen) renderErrandList();
}

/* Descartar la píldora con ✕ o arrastre: las ofertas que llevaba
   cuentan como ofrecidas (24 h) y la píldora no vuelve hasta que
   aparezca una oferta nueva (un lugar nuevo dentro del radio, o
   pasadas 24 h). No hace falta firma del conjunto descartado: el
   propio log anti-spam suprime las ofertas ya ofrecidas. */
function hideErrandPill() {
  pillOffers.forEach(function (o) { errandOfferLog[o.place.id] = Date.now(); });
  saveErrandState();
  pillOffers = [];
  var pill = $('errand-pill');
  if (pill) pill.hidden = true;
  positionMapCards(); /* Las tarjetas recuperan el hueco. */
  closeErrandList();
}

/* Lista de encargos cercanos (hoja; solo se abre al tocar la píldora,
   nunca un modal por encargo al iniciar): una fila por oferta con
   lugar, título, distancia, línea ANONIMO si toca, y ACEPTAR /
   RECHAZAR por fila. */
function renderErrandList() {
  var box = $('errand-list-items');
  if (!box) return;
  box.innerHTML = '';
  if (!pillOffers.length) {
    var empty = document.createElement('p');
    empty.className = 'hint';
    empty.textContent = 'SIN ENCARGOS CERCA AHORA MISMO.';
    box.appendChild(empty);
    return;
  }
  pillOffers.forEach(function (o) {
    var row = document.createElement('div');
    row.className = 'errand-list-row';
    row.setAttribute('data-place-id', o.place.id);
    var head = document.createElement('p');
    head.className = 'errand-list-title';
    head.textContent = (o.anonimo ? 'ANONIMO · ' : '') + o.line + ' · ' + placeDistanceText(o.place);
    var txt = document.createElement('p');
    txt.className = 'mission-popup-desc';
    txt.textContent = o.text;
    var actions = document.createElement('div');
    actions.className = 'mission-popup-actions';
    var ok = document.createElement('button');
    ok.type = 'button';
    ok.className = 'btn btn-primary';
    ok.textContent = 'ACEPTAR';
    ok.addEventListener('click', function () {
      acceptErrand(o);
      closeErrandList();
    });
    var no = document.createElement('button');
    no.type = 'button';
    no.className = 'btn';
    no.textContent = 'RECHAZAR';
    no.addEventListener('click', function () { rejectOffer(o); });
    actions.appendChild(ok);
    actions.appendChild(no);
    row.appendChild(head);
    row.appendChild(txt);
    row.appendChild(actions);
    box.appendChild(row);
  });
}
function openErrandList() {
  errandListOpen = true;
  renderErrandList();
  var sheet = $('errand-list');
  if (sheet) sheet.hidden = false;
}
function closeErrandList() {
  errandListOpen = false;
  var sheet = $('errand-list');
  if (sheet) sheet.hidden = true;
}


/* Aceptar copia la misión a la cuenta del usuario CON REFERENCIA AL
   ORIGINAL (catalogRef): las correcciones del catálogo llegan sin
   borrar avance/foto/XP. La misión de encargo cae en Misiones
   Secundarias con el XP normal de misión (150); el reto lleva su XP
   de 100–300. */
function createCatalogMission(place, template, kind, text) {
  if (!place || !template) return null;
  if (hasErrandMission(place.id, template.id)) {
    notePopup('ESTE ENCARGO YA ESTÁ EN TUS MISIONES');
    return null;
  }
  var m = {
    id: 'e' + Date.now().toString(36) + Math.floor(Math.random() * 100000).toString(36),
    title: template.title.replace('{name}', place.name),
    type: 'misiones-secundarias',
    /* 0.15.1: el XP lo decide el sistema. Encargo 50–150 determinista
       por lugar + plantilla; reto/élite llevan su XP de plantilla
       (100–300). */
    xp: kind === 'errand' ? errandXpFor(place, template) : (template.xp || XP_PER_MISSION),
    place: place.name,
    lat: place.lat, lng: place.lng,
    due: '', dueTime: '', desc: text || template.desc || '',
    completed: false, createdAt: Date.now(), items: null,
    catalogRef: { placeId: place.id, templateId: template.id, kind: kind }
  };
  missions.push(m);
  saveMissions();
  checkNearbyErrands(); /* 0.14.0: la píldora se actualiza (el encargo aceptado ya no se ofrece). */
  renderAll();
  selectMission(m.id, false);

  return m;
}
function acceptErrand(offer) {
  if (!offer || !offer.place || !offer.template) return null;
  return createCatalogMission(offer.place, offer.template, 'errand', offer.text);
}
function acceptChallenge(place) {
  if (!place) return null;
  var ch = challengeFor(place);
  if (!ch) return null;
  return createCatalogMission(place, ch, 'challenge');
}
function rejectOffer(offer) {
  if (!offer || !offer.place || !offer.template) return;
  rejectErrandKey(offer.place.id, offer.template.id);

  checkNearbyErrands(); /* 0.14.0: la píldora y la lista se actualizan sin el rechazado. */
}
function rejectCatalogItem(place, template) {
  if (!place || !template) return;
  rejectErrandKey(place.id, template.id);

}

/* Bloque del encargo en la ficha del lugar: sustituye el aviso de la
   0.11.0 ("LOS ENCARGOS LLEGAN EN LA 0.12.0.") por el flujo real. */
function placeErrandBlock(p) {
  var tpl = errandTemplateFor(p);
  var wrap = document.createElement('div');
  wrap.className = 'place-popup-errand';
  if (!tpl) {
    var none = document.createElement('p');
    none.className = 'mission-popup-meta';
    none.textContent = 'SIN ENCARGO PARA ESTE LUGAR.';
    wrap.appendChild(none);
    return wrap;
  }
  var title = document.createElement('p');
  title.className = 'place-popup-offer-title';
  title.textContent = 'ENCARGO: ' + tpl.title.replace('{name}', p.name);
  var desc = document.createElement('p');
  desc.className = 'mission-popup-desc';
  desc.textContent = tpl.desc;
  wrap.appendChild(title);
  wrap.appendChild(desc);
  /* 0.14.0: la distancia ya se ve en el encabezado de la ficha; aquí se
     marca si es para hacer ahora o para planificar (corrección de Alex:
     el encargo a 15 km NO es bug). */
  var prox = document.createElement('p');
  prox.className = 'mission-popup-meta';
  prox.textContent = placeOfferProximityText(p);
  wrap.appendChild(prox);
  if (hasErrandMission(p.id, tpl.id)) {
    var done = document.createElement('p');
    done.className = 'mission-popup-meta';
    done.textContent = 'ENCARGO ACEPTADO: YA ESTÁ EN TUS MISIONES.';
    wrap.appendChild(done);
  } else if (isErrandRejected(p.id, tpl.id)) {
    var rej = document.createElement('p');
    rej.className = 'mission-popup-meta';
    rej.textContent = 'ENCARGO RECHAZADO.';
    wrap.appendChild(rej);
    var again = document.createElement('button');
    again.type = 'button';
    again.className = 'btn';
    again.textContent = 'VOLVER A OFRECER';
    again.addEventListener('click', function () {
      unrejectErrandKey(p.id, tpl.id);
      closeMissionPopup();

    });
    wrap.appendChild(again);
  } else {
    var row = document.createElement('div');
    row.className = 'mission-popup-actions';
    var ok = document.createElement('button');
    ok.type = 'button';
    ok.className = 'btn btn-primary';
    ok.textContent = 'ACEPTAR ENCARGO';
    ok.addEventListener('click', function () {
      acceptErrand({ place: p, template: tpl, kind: 'errand' });
      closeMissionPopup();
    });
    var no = document.createElement('button');
    no.type = 'button';
    no.className = 'btn';
    no.textContent = 'RECHAZAR';
    no.addEventListener('click', function () {
      rejectCatalogItem(p, tpl);
      closeMissionPopup();
    });
    row.appendChild(ok);
    row.appendChild(no);
    wrap.appendChild(row);
  }
  return wrap;
}

/* Bloque de la misión bonus en la ficha del lugar (prototipo premium).
   Con el modo demo APAGADO la misión bonus aparece con candado "Premium" (sin
   botones): nada de lo que existe se bloquea, pero la misión bonus es premium
   y solo se prueba con el demo encendido. Con demo encendido y su
   interruptor propio apagado no se muestra, como en la 0.12.0. */
function placeChallengeBlock(p) {
  var wrap = document.createElement('div');
  wrap.className = 'place-popup-challenge';
  if (typeof demoModeOn === 'undefined' || !demoModeOn) {
    var lockTitle = document.createElement('p');
    lockTitle.className = 'place-popup-offer-title';
    lockTitle.textContent = 'MISIÓN BONUS · PREMIUM';
    var lockDesc = document.createElement('p');
    lockDesc.className = 'mission-popup-desc';
    lockDesc.textContent = 'LAS MISIONES BONUS SON PREMIUM. ACTIVA EL MODO DEMO EN EL MENÚ PARA PROBARLOS.';
    wrap.appendChild(lockTitle);
    wrap.appendChild(lockDesc);
    return wrap;
  }
  if (!bonusChallengesOn) return wrap;
  var ch = challengeFor(p);
  if (!ch) return wrap;
  var title = document.createElement('p');
  title.className = 'place-popup-offer-title';
  title.textContent = 'MISIÓN BONUS · +' + ch.xp + ' XP: ' + ch.title;
  var desc = document.createElement('p');
  desc.className = 'mission-popup-desc';
  desc.textContent = ch.desc;
  wrap.appendChild(title);
  wrap.appendChild(desc);
  var proxCh = document.createElement('p');
  proxCh.className = 'mission-popup-meta';
  proxCh.textContent = placeOfferProximityText(p);
  wrap.appendChild(proxCh);
  if (hasErrandMission(p.id, ch.id)) {
    var done = document.createElement('p');
    done.className = 'mission-popup-meta';
    done.textContent = 'MISIÓN BONUS ACEPTADA: YA ESTÁ EN TUS MISIONES.';
    wrap.appendChild(done);
  } else if (isErrandRejected(p.id, ch.id)) {
    var rej = document.createElement('p');
    rej.className = 'mission-popup-meta';
    rej.textContent = 'MISIÓN BONUS RECHAZADA.';
    wrap.appendChild(rej);
    var again = document.createElement('button');
    again.type = 'button';
    again.className = 'btn';
    again.textContent = 'VOLVER A OFRECER';
    again.addEventListener('click', function () {
      unrejectErrandKey(p.id, ch.id);
      closeMissionPopup();

    });
    wrap.appendChild(again);
  } else {
    var row = document.createElement('div');
    row.className = 'mission-popup-actions';
    var ok = document.createElement('button');
    ok.type = 'button';
    ok.className = 'btn btn-primary';
    ok.textContent = 'ACEPTAR MISIÓN BONUS';
    ok.addEventListener('click', function () {
      acceptChallenge(p);
      closeMissionPopup();
    });
    var no = document.createElement('button');
    no.type = 'button';
    no.className = 'btn';
    no.textContent = 'RECHAZAR';
    no.addEventListener('click', function () {
      rejectCatalogItem(p, ch);
      closeMissionPopup();
    });
    row.appendChild(ok);
    row.appendChild(no);
    wrap.appendChild(row);
  }
  return wrap;
}

/* ---------------- Foto de la actividad (0.12.0) ----------------
 * Al completar una misión de encargo o reto, su detalle deja añadir
 * una foto. La foto se comprime en el navegador (canvas, lado mayor
 * 800 px, JPEG 0.7) y se guarda en una clave localStorage APARTE
 * (misiones:photo:<usuario>:<idMision>), NO dentro del objeto de la
 * misión: así una foto grande nunca rompe el guardado de las
 * misiones. La misión solo lleva la bandera photoRef. Si la cuota no
 * alcanza, solo se pierde la foto, con aviso. */
function missionPhotoKey(id) { return 'misiones:photo:' + userId + ':' + id; }
function getMissionPhoto(m) {
  if (!m || !m.photoRef) return null;
  try { return localStorage.getItem(missionPhotoKey(m.id)); } catch (e) { return null; }
}
function attachMissionPhoto(m, dataUrl) {
  if (!m || typeof dataUrl !== 'string' || dataUrl.indexOf('data:image/') !== 0) return false;
  try {
    localStorage.setItem(missionPhotoKey(m.id), dataUrl);
  } catch (e) {
    noteInline('note-panel', 'LA FOTO NO CUPO EN ESTE DISPOSITIVO (ALMACENAMIENTO LLENO). TUS MISIONES ESTÁN A SALVO.');
    return false;
  }
  m.photoRef = true;
  saveMissions();
  /* 0.13.0: la foto es la verificación del encargo: adjuntarla a un
     encargo o reto ya completado paga +$25 de bonus, una sola vez. */
  if (m.catalogRef && m.completed && typeof economyPieceOn === 'function' &&
      economyPieceOn('money') && typeof economy !== 'undefined' && economy &&
      !economy.photoBonus[m.id]) {
    economy.photoBonus[m.id] = true;
    economy.money += 25;
    saveEconomy();

  }
  return true;
}
function removeMissionPhoto(m) {
  if (!m) return;
  try { localStorage.removeItem(missionPhotoKey(m.id)); } catch (e) { /* Ignorar. */ }
  m.photoRef = false;
  saveMissions();
}
function downscalePhotoFile(file, cb) {
  if (!file || typeof FileReader === 'undefined') { cb(null); return; }
  var reader = new FileReader();
  reader.onload = function () {
    var dataUrl = reader.result;
    if (typeof Image === 'undefined' || typeof document === 'undefined') { cb(dataUrl); return; }
    try {
      var img = new Image();
      img.onload = function () {
        try {
          var max = 800;
          var w = img.width || 0, h = img.height || 0;
          if (!w || !h) { cb(dataUrl); return; }
          var scale = Math.min(1, max / Math.max(w, h));
          var canvas = document.createElement('canvas');
          canvas.width = Math.round(w * scale);
          canvas.height = Math.round(h * scale);
          var ctx = canvas.getContext('2d');
          if (!ctx) { cb(dataUrl); return; }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          cb(canvas.toDataURL('image/jpeg', 0.7));
        } catch (e) { cb(dataUrl); }
      };
      img.onerror = function () { cb(dataUrl); };
      img.src = dataUrl;
    } catch (e) { cb(dataUrl); }
  };
  reader.onerror = function () { cb(null); };
  try { reader.readAsDataURL(file); } catch (e) { cb(null); }
}
function renderPhotoSection(m) {
  var box = $('panel-photo');
  if (!box) return;
  if (!m || !m.catalogRef || !m.completed) { box.hidden = true; return; }
  box.hidden = false;
  var img = $('panel-photo-img');
  var data = getMissionPhoto(m);
  if (img) {
    if (data) { img.src = data; img.hidden = false; }
    else { img.removeAttribute('src'); img.hidden = true; }
  }
  var rm = $('btn-photo-remove');
  if (rm) rm.hidden = !data;
  var input = $('panel-photo-input');
  if (input) input.value = '';
}

/* ================ 0.13.0: MODO DEMO + DESCUBRIMIENTO + GRUPOS + ECONOMÍA ================
 * Segundo paquete por afinidad de la serie demo (decisión de Alex 9 dic
 * 2026, 13:07). Todo es prototipo LOCAL con datos de prueba: el gating
 * real será en servidor más adelante. Con el modo demo APAGADO la app es
 * la versión gratuita (todo lo de hoy sigue gratis y sin cambios, y nada
 * de lo que existe se bloquea jamás); con él ENCENDIDO se desbloquean
 * los prototipos premium. Cada pieza de economía tiene además su propio
 * interruptor (misiones:economy-config), para que Alex decida después
 * qué va encendido en gratuita, premium o demo. Sin niebla, pagos
 * reales, sincronización entre dispositivos, push real ni búsqueda de
 * eventos con IA. */
var demoModeOn = false; /* Interruptor local en el menú; APAGADO por defecto. */
var economyConfig = { xpCurve: true, money: true, shop: true, eliteErrands: true };
var economy = null; /* Se carga en loadEconomy(); null hasta entonces. */
var teams = [];
var events = [];
var eventsLoaded = false;
var eventsLoading = false;
var eventById = {};
var rejectedEvents = [];
var eventMarkers = {};
function economyKey() { return 'misiones:economy:' + userId; }
function defaultEconomy() {
  return { money: 0, owned: {}, equipped: { avatar: null, title: null, pinSkin: null, frame: null },
    consumables: { streakShield: 0 }, streak: { lastDay: '', count: 0 },
    paid: {}, photoBonus: {}, achievements: [], xpBoostUntil: 0 };
}
function loadEconomy() {
  economy = defaultEconomy();
  try {
    var raw = localStorage.getItem(economyKey());
    if (raw) {
      var s = JSON.parse(raw);
      if (s && typeof s === 'object') {
        if (typeof s.money === 'number') economy.money = s.money;
        if (s.owned && typeof s.owned === 'object') economy.owned = s.owned;
        if (s.equipped && typeof s.equipped === 'object') economy.equipped = s.equipped;
        if (s.consumables && typeof s.consumables === 'object') economy.consumables = s.consumables;
        if (s.streak && typeof s.streak === 'object') economy.streak = s.streak;
        if (s.paid && typeof s.paid === 'object') economy.paid = s.paid;
        if (s.photoBonus && typeof s.photoBonus === 'object') economy.photoBonus = s.photoBonus;
        if (Array.isArray(s.achievements)) economy.achievements = s.achievements;
        if (typeof s.xpBoostUntil === 'number') economy.xpBoostUntil = s.xpBoostUntil;
      }
    }
  } catch (e) { /* Empezar desde cero. */ }
}
function saveEconomy() {
  if (!economy) return;
  try { localStorage.setItem(economyKey(), JSON.stringify(economy)); } catch (e) { /* Ignorar. */ }
}
function loadDemoMode() {
  try { demoModeOn = localStorage.getItem('misiones:demo-mode') === '1'; } catch (e) { demoModeOn = false; }
  try {
    var raw = localStorage.getItem('misiones:economy-config');
    if (raw) {
      var c = JSON.parse(raw);
      if (c && typeof c === 'object') {
        for (var k in economyConfig) { if (typeof c[k] === 'boolean') economyConfig[k] = c[k]; }
      }
    }
  } catch (e) { /* Config por defecto. */ }
  loadBonusChallenges();
}
function setDemoMode(on) {
  demoModeOn = !!on;
  try { localStorage.setItem('misiones:demo-mode', demoModeOn ? '1' : '0'); } catch (e) { /* Ignorar. */ }
  if (demoModeOn) {
    setBonusChallenges(true); /* Al encender el demo, los retos se desbloquean. */
    loadTeams();
    seedDemoTeams();
  }
  renderAll();
}
/* Una pieza de economía solo está activa con el modo demo encendido Y
   su interruptor encendido: así Alex decide después qué va en gratuita,
   premium o demo, pieza por pieza. */
function economyPieceOn(key) {
  return demoModeOn && economyConfig[key] === true;
}
function setEconomyPiece(key, on) {
  if (!(key in economyConfig)) return false;
  economyConfig[key] = !!on;
  try { localStorage.setItem('misiones:economy-config', JSON.stringify(economyConfig)); } catch (e) { /* Ignorar. */ }
  renderAll();
  return true;
}
function renderDemoSection() {
  var t = $('demo-toggle');
  if (t) t.checked = demoModeOn;
  var keys = ['xpCurve', 'money', 'shop', 'eliteErrands'];
  for (var i = 0; i < keys.length; i++) {
    var el = $('cfg-' + keys[i]);
    if (el) { el.checked = economyConfig[keys[i]]; el.disabled = !demoModeOn; }
  }
}

/* ---------------- Dinero (0.13.0) ----------------
 * Reparto decidido en esta versión (ver spec, ítem 78): el encargo da
 * su XP de misión (150) más 50–150 de dinero (determinista por lugar y
 * plantilla); la misión bonus de X XP (100–300) da X XP y la mitad de X
 * en dinero (50–150); el encargo de élite da 300 XP y 150–300 de
 * dinero; el evento descubierto da solo su XP (150), sin dinero.
 * Anti-farmer: cada misión paga UNA sola vez (economy.paid): reabrir y
 * volver a completar un encargo no vuelve a pagar. */
function errandTemplateById(id) {
  for (var t in ERRAND_TEMPLATES) {
    var list = ERRAND_TEMPLATES[t];
    for (var i = 0; i < list.length; i++) { if (list[i].id === id) return list[i]; }
  }
  return null;
}
function challengeById(id) {
  for (var t in BONUS_CHALLENGES) {
    var list = BONUS_CHALLENGES[t];
    for (var i = 0; i < list.length; i++) { if (list[i].id === id) return list[i]; }
  }
  return null;
}
function errandMoneyFor(place, template) { return 50 + (hashStr(place.id + ':' + template.id) % 101); }
function challengeMoneyFor(ch) { return Math.round((ch.xp || 100) / 2); }
function eliteMoneyFor(place) { return 150 + (hashStr((place.id || 'x') + ':elite') % 151); }

/* Gancho de dinero (0.12.0 → 0.13.0): los encargos dan dinero según la
   economía aprobada, conectado aquí sin rehacer los encargos. Se llama
   desde completeMission() cuando la misión tiene catalogRef. */
function onErrandComplete(m) {
  if (!economyPieceOn('money') || !economy) return;
  var c = m.catalogRef;
  if (!c) return;
  if (economy.paid[m.id]) return; /* Anti-farmer: cada misión paga una sola vez. */
  var amount = 0;
  if (c.kind === 'errand') {
    var p = placeById[c.placeId];
    var tpl = p ? errandTemplateFor(p) : errandTemplateById(c.templateId);
    amount = (p && tpl) ? errandMoneyFor(p, tpl) : 100;
  } else if (c.kind === 'challenge') {
    var ch = challengeById(c.templateId);
    amount = ch ? challengeMoneyFor(ch) : 50;
  } else if (c.kind === 'elite') {
    amount = eliteMoneyFor(placeById[c.placeId] || { id: c.placeId });
  } else {
    return; /* Evento descubierto: solo XP, sin dinero. */
  }
  if (amount > 0) {
    economy.paid[m.id] = true;
    economy.money += amount;
    saveEconomy();

  }
}

/* ---------------- Racha y boost (0.13.0) ---------------- */
function dayStr(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function dayDiffDays(fromStr, toStr) {
  var a = fromStr.split('-'), b = toStr.split('-');
  var da = new Date(+a[0], +a[1] - 1, +a[2]).getTime();
  var db = new Date(+b[0], +b[1] - 1, +b[2]).getTime();
  return Math.round((db - da) / 86400000);
}
function economyOnMissionComplete(m) {
  if (!demoModeOn || !economy) return;
  /* Boost de XP 24 h: la misión completada con boost activo marca
     m.boosted y totalXP() le suma +50% de su XP. */
  if (economyConfig.money && economy.xpBoostUntil && Date.now() < economy.xpBoostUntil) {
    m.boosted = true;
    saveMissions();
  }
  var today = dayStr(new Date());
  if (economy.streak.lastDay !== today) {
    if (!economy.streak.lastDay) {
      economy.streak.count = 1;
    } else {
      var diff = dayDiffDays(economy.streak.lastDay, today);
      if (diff === 1) {
        economy.streak.count++;
      } else if (diff === 2 && economy.consumables.streakShield > 0) {
        /* Hueco de un día exacto con escudo: se consume un escudo y la
           racha sigue. Sin escudo, la racha se reinicia. */
        economy.consumables.streakShield--;
        economy.streak.count++;

      } else {
        economy.streak.count = 1;
      }
    }
    economy.streak.lastDay = today;
  }
  saveEconomy();
  checkAchievements();
}

/* ---------------- Logros / insignias (0.13.0) ---------------- */
var ACHIEVEMENTS = [
  { id: 'primera', name: 'Primera misión', test: function () { return missions.some(function (m) { return m.completed; }); } },
  { id: 'diez', name: '10 misiones completadas', test: function () { var n = 0; missions.forEach(function (m) { if (m.completed) n++; }); return n >= 10; } },
  { id: 'nivel5', name: 'Nivel 5', test: function () { return levelFor(totalXP()) >= 5; } },
  { id: 'primer-encargo', name: 'Primer encargo', test: function () { return missions.some(function (m) { return m.completed && m.catalogRef && m.catalogRef.kind === 'errand'; }); } },
  { id: 'primer-reto', name: 'Primera misión bonus', test: function () { return missions.some(function (m) { return m.completed && m.catalogRef && m.catalogRef.kind === 'challenge'; }); } },
  { id: 'racha7', name: 'Racha de 7 días', test: function () { return economy && economy.streak.count >= 7; } },
  { id: 'rico', name: '$1.000 de dinero', test: function () { return economy && economy.money >= 1000; } }
];
function checkAchievements() {
  if (!economy) return;
  ACHIEVEMENTS.forEach(function (a) {
    if (economy.achievements.indexOf(a.id) === -1) {
      var ok = false;
      try { ok = !!a.test(); } catch (e) { ok = false; }
      if (ok) {
        economy.achievements.push(a.id);

      }
    }
  });
  saveEconomy();
}
function renderAchievements() {
  var ul = $('achievements-list');
  if (!ul) return;
  ul.innerHTML = '';
  ACHIEVEMENTS.forEach(function (a) {
    var got = economy && economy.achievements.indexOf(a.id) !== -1;
    var li = document.createElement('li');
    li.className = 'rank-row' + (got ? ' current' : ' locked');
    li.innerHTML = '<span class="rank-row-name">' + esc(a.name) + '</span>' +
      '<span class="rank-row-state">' + (got ? 'ALCANZADO' : 'BLOQUEADO') + '</span>';
    ul.appendChild(li);
  });
}

/* ---------------- Tienda (0.13.0) ----------------
 * Los avatares se DESBLOQUEAN por nivel pero se COMPRAN con dinero;
 * los cosméticos (skins de pin, marcos, títulos) igual. Los
 * consumibles se acumulan y se compran con dinero del juego, NUNCA con
 * dinero real. Comprar equipa el objeto (salvo los consumibles). */
var SHOP_ITEMS = [
  { id: 'avatar-novato', kind: 'avatar', name: 'Avatar Novato', level: 1, price: 0, icon: 'N' },
  { id: 'avatar-callejero', kind: 'avatar', name: 'Avatar Callejero', level: 4, price: 200, icon: 'C' },
  { id: 'avatar-veterano', kind: 'avatar', name: 'Avatar Veterano', level: 6, price: 500, icon: 'V' },
  { id: 'avatar-elite', kind: 'avatar', name: 'Avatar Élite', level: 8, price: 1000, icon: 'É' },
  { id: 'avatar-maestro', kind: 'avatar', name: 'Avatar Maestro', level: 10, price: 2000, icon: 'M' },
  { id: 'avatar-leyenda', kind: 'avatar', name: 'Avatar Leyenda', level: 12, price: 4000, icon: 'L' },
  { id: 'pin-dorado', kind: 'pin', name: 'Pin dorado', level: 6, price: 300 },
  { id: 'pin-neon', kind: 'pin', name: 'Pin rosa neón', level: 8, price: 600 },
  { id: 'marco-rosa', kind: 'frame', name: 'Marco rosa', level: 2, price: 150 },
  { id: 'marco-dorado', kind: 'frame', name: 'Marco dorado', level: 8, price: 800 },
  { id: 'titulo-aprendiz', kind: 'title', name: 'Título: Aprendiz', level: 2, price: 100 },
  { id: 'titulo-explorador', kind: 'title', name: 'Título: Explorador', level: 4, price: 250 },
  { id: 'titulo-leyenda', kind: 'title', name: 'Título: Leyenda de la ciudad', level: 10, price: 1500 },
  { id: 'consumible-escudo', kind: 'consumable', name: 'Protección de racha', level: 1, price: 150, repeatable: true },
  { id: 'consumible-boost', kind: 'consumable', name: 'Boost de XP 24 h', level: 1, price: 200, repeatable: true }
];
var SHOP_KIND_LABELS = { avatar: 'AVATAR', pin: 'SKIN DE PIN', frame: 'MARCO', title: 'TÍTULO', consumable: 'CONSUMIBLE' };
function shopItemById(id) {
  for (var i = 0; i < SHOP_ITEMS.length; i++) { if (SHOP_ITEMS[i].id === id) return SHOP_ITEMS[i]; }
  return null;
}
function buyShopItem(id) {
  var item = shopItemById(id);
  if (!item || !economy) return false;
  if (!economyPieceOn('shop')) { noteInline('note-shop', 'LA TIENDA ES PREMIUM: ACTIVA EL MODO DEMO.'); return false; }
  var lvl = levelFor(totalXP());
  if (lvl < item.level) { noteInline('note-shop', 'NECESITAS NIVEL ' + item.level + ' PARA ESTO. VAS EN NIVEL ' + lvl + '.'); return false; }
  if (item.kind === 'consumable') {
    if (economy.money < item.price) { noteInline('note-shop', 'NO TIENES SUFICIENTE DINERO PARA ESTO.'); return false; }
    economy.money -= item.price;
    if (item.id === 'consumible-escudo') economy.consumables.streakShield++;
    if (item.id === 'consumible-boost') economy.xpBoostUntil = Date.now() + 24 * 3600 * 1000;
    saveEconomy();
    renderAll();

    return true;
  }
  if (economy.owned[id]) { equipShopItem(id); return true; }
  if (economy.money < item.price) { noteInline('note-shop', 'NO TIENES SUFICIENTE DINERO PARA ESTO.'); return false; }
  economy.money -= item.price;
  economy.owned[id] = true;
  saveEconomy();
  equipShopItem(id);
  renderAll();

  return true;
}
function equipShopItem(id) {
  var item = shopItemById(id);
  if (!item || !economy || !economy.owned[id]) return false;
  if (item.kind === 'consumable') return false;
  economy.equipped[item.kind] = id;
  saveEconomy();
  applyEquipped();
  renderAll();
  return true;
}
function applyEquipped() {
  var app = document.getElementById('app');
  if (app && economy) {
    app.setAttribute('data-pin-skin', economy.equipped.pinSkin || '');
    app.setAttribute('data-frame', economy.equipped.frame || '');
  }
  var badge = $('perfil-avatar-badge');
  if (badge && economy) {
    var av = economy.equipped.avatar ? shopItemById(economy.equipped.avatar) : null;
    badge.textContent = av ? (av.icon || 'N') : 'N';
  }
  var titleEl = $('perfil-title');
  if (titleEl && economy) {
    var t = economy.equipped.title ? shopItemById(economy.equipped.title) : null;
    titleEl.textContent = t ? t.name.replace('Título: ', '').toUpperCase() : '';
    titleEl.hidden = !t;
  }
}
function renderShop() {
  var box = $('shop-list');
  if (!box || !economy) return;
  box.innerHTML = '';
  if (!economyPieceOn('shop')) {
    var lock = document.createElement('p');
    lock.className = 'hint';
    lock.textContent = 'TIENDA PREMIUM · ACTIVA EL MODO DEMO EN EL MENÚ PARA PROBARLA.';
    box.appendChild(lock);
    return;
  }
  var lvl = levelFor(totalXP());
  SHOP_ITEMS.forEach(function (item) {
    var row = document.createElement('div');
    row.className = 'shop-row';
    var owned = !!economy.owned[item.id];
    var equipped = economy.equipped[item.kind] === item.id;
    var count = '';
    if (item.kind === 'consumable') {
      count = item.id === 'consumible-escudo' ? (' · TIENES ' + economy.consumables.streakShield) :
        (economy.xpBoostUntil && Date.now() < economy.xpBoostUntil ? ' · ACTIVO' : '');
    }
    var info = document.createElement('div');
    info.className = 'shop-info';
    info.innerHTML = '<span class="shop-name">' + esc(item.name) + '</span>' +
      '<span class="shop-meta">' + SHOP_KIND_LABELS[item.kind] + ' · NIVEL ' + item.level + ' · $' + item.price + count + '</span>';
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn' + (equipped ? ' btn-primary' : '');
    btn.setAttribute('data-shop-item', item.id);
    btn.setAttribute('data-shop-act', equipped ? 'equipped' : (owned ? 'equip' : 'buy'));
    btn.textContent = equipped ? 'EQUIPADO' : (owned ? 'EQUIPAR' : (item.kind === 'consumable' ? 'COMPRAR' : 'COMPRAR $' + item.price));
    btn.disabled = (lvl < item.level) || equipped;
    row.appendChild(info);
    row.appendChild(btn);
    box.appendChild(row);
  });
}

/* ---------------- Encargos de élite (0.13.0) ----------------
 * Solo desde nivel 8 y solo con demo + interruptor de élite. Una
 * plantilla por tipo de lugar, 300 XP y 150–300 de dinero. Se aceptan
 * con el mismo flujo (catalogRef.kind: 'elite') y se pagan por el
 * gancho onErrandComplete. */
var ELITE_MIN_LEVEL = 8;
var ELITE_ERRANDS = {
  monumento: [{ id: 'elite-portada', title: 'Foto al amanecer para portada', desc: 'Saca la foto del monumento al amanecer para la portada del cliente.', xp: 300 }],
  estatua: [{ id: 'elite-pose', title: 'Serie de fotos de la estatua', desc: 'Una serie de fotos de la estatua desde todos los ángulos.', xp: 300 }],
  parque: [{ id: 'elite-amanecer', title: 'Amanecer en el parque', desc: 'Fotografía el amanecer en el parque y manda la mejor toma.', xp: 300 }],
  cancha: [{ id: 'elite-torneo', title: 'Torneo en la cancha', desc: 'Organiza un torneo relámpago en la cancha y reporta el resultado.', xp: 300 }],
  /* 0.15.0: élite de fútbol, solo para estadios. */
  estadio: [{ id: 'elite-final', title: 'Final en el estadio', desc: 'Organiza la final del torneo en el estadio y reporta el resultado.', xp: 300 }],
  gimnasio: [{ id: 'elite-rutina', title: 'Rutina de élite', desc: 'Completa la rutina de élite del gimnasio y anota tus marcas.', xp: 300 }],
  /* 0.14.0 (Bug extra A): élite de natación, nunca de cancha/fútbol. */
  alberca: [{ id: 'elite-natacion', title: 'Reto de natación de élite', desc: 'Nada 2 km en la alberca y reporta tu tiempo y tus parciales.', xp: 300 }]
};
function eliteTemplateFor(place) {
  var list = ELITE_ERRANDS[place.type] || [];
  if (!list.length) return null;
  return list[hashStr(place.id + ':elite') % list.length];
}
function placeEliteBlock(p) {
  var wrap = document.createElement('div');
  wrap.className = 'place-popup-elite';
  if (!economyPieceOn('eliteErrands')) return wrap;
  var tpl = eliteTemplateFor(p);
  if (!tpl) return wrap;
  var lvl = levelFor(totalXP());
  var title = document.createElement('p');
  title.className = 'place-popup-offer-title';
  title.textContent = 'ENCARGO DE ÉLITE · +' + tpl.xp + ' XP';
  wrap.appendChild(title);
  if (lvl < ELITE_MIN_LEVEL) {
    var lock = document.createElement('p');
    lock.className = 'mission-popup-desc';
    lock.textContent = 'BLOQUEADO: NECESITAS NIVEL ' + ELITE_MIN_LEVEL + ' (VAS EN NIVEL ' + lvl + ').';
    wrap.appendChild(lock);
    return wrap;
  }
  var desc = document.createElement('p');
  desc.className = 'mission-popup-desc';
  desc.textContent = tpl.title.replace('{name}', p.name) + ' · ' + tpl.desc;
  wrap.appendChild(desc);
  var proxEl = document.createElement('p');
  proxEl.className = 'mission-popup-meta';
  proxEl.textContent = placeOfferProximityText(p);
  wrap.appendChild(proxEl);
  if (hasErrandMission(p.id, tpl.id)) {
    var done = document.createElement('p');
    done.className = 'mission-popup-meta';
    done.textContent = 'ENCARGO DE ÉLITE ACEPTADO: YA ESTÁ EN TUS MISIONES.';
    wrap.appendChild(done);
  } else if (isErrandRejected(p.id, tpl.id)) {
    var rej = document.createElement('p');
    rej.className = 'mission-popup-meta';
    rej.textContent = 'ENCARGO DE ÉLITE RECHAZADO.';
    wrap.appendChild(rej);
    var again = document.createElement('button');
    again.type = 'button';
    again.className = 'btn';
    again.textContent = 'VOLVER A OFRECER';
    again.addEventListener('click', function () {
      unrejectErrandKey(p.id, tpl.id);
      closeMissionPopup();

    });
    wrap.appendChild(again);
  } else {
    var row = document.createElement('div');
    row.className = 'mission-popup-actions';
    var ok = document.createElement('button');
    ok.type = 'button';
    ok.className = 'btn btn-primary';
    ok.textContent = 'ACEPTAR ÉLITE';
    ok.addEventListener('click', function () {
      createCatalogMission(p, tpl, 'elite');
      closeMissionPopup();
    });
    var no = document.createElement('button');
    no.type = 'button';
    no.className = 'btn';
    no.textContent = 'RECHAZAR';
    no.addEventListener('click', function () {
      rejectCatalogItem(p, tpl);
      closeMissionPopup();
    });
    row.appendChild(ok);
    row.appendChild(no);
    wrap.appendChild(row);
  }
  return wrap;
}

/* ---------------- Descubrimiento de eventos (0.13.0) ----------------
 * JSON de ejemplo (events.json, local, sin llamadas por usuario): la
 * búsqueda real con IA es backend y no se finge. Cada evento lleva id,
 * título, lugar, coordenadas, inicio y fin COMO CAMPOS REALES, costo
 * (GRATIS/$/$$/$$$) y descripción. Aceptar COPIA la misión con
 * referencia al original (catalogRef.kind: 'event'); rechazar registra
 * el rechazo y no se vuelve a ofrecer. Limpieza diaria: al cargar, los
 * eventos cuya fecha de fin ya pasó se eliminan de la lista (a la
 * mañana siguiente, no en el instante exacto). El refresco por ciudad
 * con tiempo de vida (24–72 h) es backend: pendiente documentado. */
function rejectedEventsKey() { return 'misiones:rejected-events:' + userId; }
function loadRejectedEvents() {
  try {
    var raw = localStorage.getItem(rejectedEventsKey());
    rejectedEvents = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(rejectedEvents)) rejectedEvents = [];
  } catch (e) { rejectedEvents = []; }
}
function saveRejectedEvents() {
  try { localStorage.setItem(rejectedEventsKey(), JSON.stringify(rejectedEvents)); } catch (e) { /* Ignorar. */ }
}
function isEventRejected(id) { return rejectedEvents.indexOf(id) !== -1; }
function rejectEventId(id) {
  if (rejectedEvents.indexOf(id) === -1) { rejectedEvents.push(id); saveRejectedEvents(); }
}
function loadEvents() {
  if (eventsLoaded || eventsLoading) return;
  eventsLoading = true;
  fetch('events.json').then(function (r) {
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }).then(function (data) {
    var arr = (data && data.events) || data || [];
    events = [];
    eventById = {};
    arr.forEach(function (ev) {
      if (!ev || !ev.id || !ev.title || ev.lat == null || ev.lng == null || !ev.start || !ev.end) return;
      if (eventById[ev.id]) return;
      events.push(ev);
      eventById[ev.id] = ev;
    });
    pruneExpiredEvents();
    eventsLoaded = true;
    eventsLoading = false;
    renderDiscoveryList();
    renderEventMarkers();
  }).catch(function () {
    eventsLoading = false;
    renderDiscoveryList();
  });
}
function eventEndMs(ev) {
  var t = Date.parse(ev.end);
  return isNaN(t) ? 0 : t;
}
function pruneExpiredEvents(now) {
  var today = new Date(now || Date.now());
  today.setHours(0, 0, 0, 0);
  var before = events.length;
  events = events.filter(function (ev) { return eventEndMs(ev) >= today.getTime(); });
  eventById = {};
  events.forEach(function (ev) { eventById[ev.id] = ev; });
  try { localStorage.setItem('misiones:events-cleaned:' + userId, dayStr(new Date(now || Date.now()))); } catch (e) { /* Ignorar. */ }
  return before - events.length;
}
function hasEventMission(id) {
  for (var i = 0; i < missions.length; i++) {
    var c = missions[i].catalogRef;
    if (c && c.kind === 'event' && c.placeId === id) return true;
  }
  return false;
}
function visibleEvents() {
  return events.filter(function (ev) { return !isEventRejected(ev.id) && !hasEventMission(ev.id); });
}
function eventDateLabel(ev) {
  var s = String(ev.start || '').slice(0, 10);
  var e = String(ev.end || '').slice(0, 10);
  return s === e ? s : (s + ' – ' + e);
}
function acceptEvent(ev) {
  if (!ev || hasEventMission(ev.id)) return null;
  var m = {
    id: 'v' + Date.now().toString(36) + Math.floor(Math.random() * 100000).toString(36),
    title: ev.title,
    type: 'misiones-secundarias',
    /* 0.15.1: evento del sistema, 50–100 XP determinista por evento. */
    xp: 50 + (hashStr(ev.id) % 51),
    place: ev.place,
    lat: ev.lat, lng: ev.lng,
    due: String(ev.start || '').slice(0, 10), dueTime: String(ev.start || '').slice(11, 16) || '',
    desc: ev.desc || '',
    completed: false, createdAt: Date.now(), items: null,
    catalogRef: { placeId: ev.id, templateId: 'event', kind: 'event' }
  };
  missions.push(m);
  saveMissions();
  renderAll();
  selectMission(m.id, false);

  return m;
}
function rejectEvent(ev) {
  if (!ev) return;
  rejectEventId(ev.id);
  renderDiscoveryList();
  renderEventMarkers();

}
/* Foto de fondo de la tarjeta de descubrimiento (0.15.3, estilo B: muy
   tenue, sin oscurecido): events.json no trae foto; la foto sale del
   lugar del catálogo emparejado POR NOMBRE (el nombre normalizado del
   lugar aparece en el campo `place` del evento). NO por proximidad: el
   evento de la Jaiba Brava está a ~5 km del Estadio en coordenadas y el
   lugar más cercano por distancia es otro sin foto. */
function normPlaceName(s) {
  return String(s || '').toLowerCase()
    .replace(/[áàä]/g, 'a').replace(/[éèë]/g, 'e').replace(/[íìï]/g, 'i')
    .replace(/[óòö]/g, 'o').replace(/[úùü]/g, 'u').replace(/ñ/g, 'n')
    .replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
}
function findEventPhoto(ev) {
  if (!ev || !placesLoaded) return null;
  var ep = normPlaceName(ev.place);
  if (!ep) return null;
  for (var i = 0; i < places.length; i++) {
    var p = places[i];
    if (!p.photo) continue;
    var pn = normPlaceName(p.name);
    if (pn && ep.indexOf(pn) !== -1) return p.photo;
  }
  return null;
}
function renderDiscoveryList() {
  var box = $('discovery-list');
  if (!box) return;
  box.innerHTML = '';
  var hint = $('discovery-hint');
  if (!demoModeOn) {
    if (hint) hint.textContent = 'DESCUBRIMIENTO PREMIUM · ACTIVA EL MODO DEMO EN EL MENÚ PARA PROBARLO.';
    var lock = document.createElement('p');
    lock.className = 'hint';
    lock.textContent = 'LOS EVENTOS CERCA DE TI SON PREMIUM (PROTOTIPO).';
    box.appendChild(lock);
    return;
  }
  if (hint) hint.textContent = eventsLoaded ? (visibleEvents().length + ' EVENTOS CERCA DE TI (50 KM).') : 'CARGANDO EVENTOS…';
  visibleEvents().forEach(function (ev) {
    var row = document.createElement('div');
    row.className = 'discovery-row';
    /* 0.15.4: picar la fila (no los botones) cierra el menú, vuela al
       evento y abre su tarjeta. */
    row.style.cursor = 'pointer';
    row.addEventListener('click', function () { focusEvent(ev); });
    /* 0.15.3: foto de fondo muy tenue (estilo B) con desvanecido
       izquierda→derecha; solo si el lugar del evento tiene foto. */
    var photo = findEventPhoto(ev);
    if (photo) {
      var ph = document.createElement('div');
      ph.className = 'discovery-photo';
      ph.style.backgroundImage = 'url("' + String(photo).replace(/"/g, '%22') + '")';
      row.appendChild(ph);
    }
    var content = document.createElement('div');
    content.className = 'discovery-content';
    content.innerHTML = '<span class="discovery-cost">' + esc(ev.cost || 'GRATIS') + '</span>' +
      '<span class="discovery-name">' + esc(ev.title) + '</span>' +
      '<span class="discovery-meta">' + esc(ev.place) + ' · ' + esc(eventDateLabel(ev)) + '</span>' +
      '<span class="discovery-desc">' + esc(ev.desc || '') + '</span>';
    var actions = document.createElement('div');
    actions.className = 'mission-popup-actions';
    var ok = document.createElement('button');
    ok.type = 'button';
    ok.className = 'btn btn-primary';
    ok.textContent = 'ACEPTAR';
    ok.addEventListener('click', function (e) { e.stopPropagation(); acceptEvent(ev); });
    var no = document.createElement('button');
    no.type = 'button';
    no.className = 'btn';
    no.textContent = 'RECHAZAR';
    no.addEventListener('click', function (e) { e.stopPropagation(); rejectEvent(ev); });
    actions.appendChild(ok);
    actions.appendChild(no);
    content.appendChild(actions);
    row.appendChild(content);
    box.appendChild(row);
  });
  if (eventsLoaded && !visibleEvents().length) {
    var empty = document.createElement('p');
    empty.className = 'hint';
    empty.textContent = 'NO HAY EVENTOS PENDIENTES CERCA DE TI.';
    box.appendChild(empty);
  }
}
function renderEventMarkers() {
  if (!map || !eventsLoaded) return;
  Object.keys(eventMarkers).forEach(function (id) {
    if (eventMarkers[id]) eventMarkers[id].remove();
  });
  eventMarkers = {};
  if (!demoModeOn) return;
  visibleEvents().forEach(function (ev) {
    var el = document.createElement('div');
    el.className = 'event-pin';
    el.textContent = ev.cost || 'GRATIS';
    el.title = ev.title;
    el.addEventListener('click', function () { openEventCard(ev); });
    var marker = new mapboxgl.Marker({ element: el })
      .setLngLat([ev.lng, ev.lat])
      .addTo(map);
    eventMarkers[ev.id] = marker;
  });
}
/* Tarjeta de evento (0.15.4): misma ficha .map-card que las de lugar
   y encargo, anclada al pin del evento. Sin costos (el rango va con
   símbolos solo en la fila del menú). Se abre desde la fila de
   Descubrimientos (focusEvent) o desde el pin del mapa. */
var eventCard = null;
var eventCardEvent = null;
var eventCardOutsideHandler = null;
function closeEventCard() {
  if (eventCard && eventCard.parentNode) eventCard.parentNode.removeChild(eventCard);
  eventCard = null;
  eventCardEvent = null;
  if (eventCardOutsideHandler) {
    try { document.removeEventListener('pointerdown', eventCardOutsideHandler, true); } catch (e) { /* Seguir. */ }
    eventCardOutsideHandler = null;
  }
  refreshOverlayState();
}
function positionEventCard() {
  if (!eventCard || !map || !eventCardEvent) return;
  /* 0.15.4: si el pin sale de la pantalla, la ficha se cierra (no se
     queda flotando); salvo durante un vuelo de la app. */
  if (!pinOnScreen(eventCardEvent.lng, eventCardEvent.lat)) {
    if (!cameraFlying) closeEventCard();
    return;
  }
  var p = null;
  try { p = map.project([eventCardEvent.lng, eventCardEvent.lat]); } catch (e) { p = null; }
  if (!p) return;
  clampMapCard(eventCard, p.x, p.y - 14);
}
function openEventCard(ev) {
  if (!map || !ev || ev.lat == null || ev.lng == null) return;
  closeMissionPopup();
  var layer = $('map-cards');
  if (!layer) return;
  var card = document.createElement('div');
  card.className = 'map-card event-card';
  card.id = 'event-card';
  card.style.borderLeftColor = '#FF2D78';
  var photo = findEventPhoto(ev);
  if (photo) {
    var ph = document.createElement('div');
    ph.className = 'event-photo';
    ph.style.backgroundImage = 'url("' + String(photo).replace(/"/g, '%22') + '")';
    card.appendChild(ph);
  }
  var icon = document.createElement('span');
  icon.className = 'map-card-icon';
  icon.style.background = '#FF2D78';
  icon.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/></svg>';
  var body = document.createElement('div');
  body.className = 'map-card-body';
  var headRow = document.createElement('div');
  headRow.className = 'place-card-head';
  var title = document.createElement('span');
  title.className = 'map-card-title';
  title.textContent = ev.title;
  var closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'place-card-close';
  closeBtn.textContent = '✕';
  closeBtn.setAttribute('aria-label', 'Cerrar ficha del evento');
  closeBtn.addEventListener('click', function (e) { e.stopPropagation(); closeEventCard(); });
  headRow.appendChild(title);
  headRow.appendChild(closeBtn);
  body.appendChild(headRow);
  var meta = document.createElement('div');
  meta.className = 'map-card-meta';
  var typeEl = document.createElement('span');
  typeEl.className = 'mission-popup-type';
  typeEl.textContent = 'EVENTO';
  typeEl.style.background = '#FF2D78';
  meta.appendChild(typeEl);
  body.appendChild(meta);
  var desc = document.createElement('p');
  desc.className = 'mission-popup-desc';
  desc.textContent = ev.desc || 'SIN DESCRIPCIÓN REGISTRADA.';
  body.appendChild(desc);
  var place = document.createElement('p');
  place.className = 'mission-popup-meta';
  place.textContent = ev.place + ' · ' + eventDateLabel(ev);
  body.appendChild(place);
  var q = document.createElement('p');
  q.className = 'place-popup-offer-title';
  q.textContent = '¿VAS A ASISTIR?';
  body.appendChild(q);
  var actions = document.createElement('div');
  actions.className = 'mission-popup-actions';
  var ok = document.createElement('button');
  ok.type = 'button';
  ok.className = 'btn btn-primary';
  ok.textContent = 'ACEPTAR';
  ok.addEventListener('click', function () {
    acceptEvent(ev);
    closeEventCard();
  });
  var no = document.createElement('button');
  no.type = 'button';
  no.className = 'btn';
  no.textContent = 'RECHAZAR';
  no.addEventListener('click', function () {
    rejectEvent(ev);
    closeEventCard();
  });
  actions.appendChild(ok);
  actions.appendChild(no);
  body.appendChild(actions);
  card.appendChild(icon);
  card.appendChild(body);
  layer.appendChild(card);
  eventCard = card;
  eventCardEvent = ev;
  positionEventCard();
  /* Tocar fuera cierra la tarjeta (como la de lugar y la de Casa). */
  eventCardOutsideHandler = function (e) {
    if (eventCard && eventCard.contains(e.target)) return;
    closeEventCard();
  };
  document.addEventListener('pointerdown', eventCardOutsideHandler, true);
  refreshOverlayState();
}
/* 0.15.4: picar un descubrimiento en el menú cierra el menú, vuela
   el mapa al evento y abre su tarjeta (la misma que abre el pin). */
function focusEvent(ev) {
  if (!ev || !map) return;
  setLegendOpen(false);
  cameraFlying = true; /* El vuelo es de la app: la tarjeta no se cierra a mitad de camino. */
  try {
    var z = 15;
    try { z = Math.max(15, map.getZoom() || 15); } catch (e) { z = 15; }
    map.flyTo({ center: [ev.lng, ev.lat], zoom: z });
  } catch (e) { /* Seguir sin vuelo. */ }
  openEventCard(ev);
}

/* ---------------- Grupos / equipos (0.13.0) ----------------
 * Solo interfaz con datos de prueba (lo real es backend). Un Equipo
 * principal (el del Plan Familiar, uno por usuario, marcado
 * "PRINCIPAL") y el resto solo equipos. Nombre libre con sugerencias.
 * Miembros de prueba ficticios con XP de prueba; asignación de
 * misiones activas a un equipo y tabla de posiciones por XP del
 * equipo. Las misiones compartidas reales entre dos personas quedan
 * FUERA (backend). */
var TEAM_NAME_SUGGESTIONS = ['Herencia en Disputa', 'Operación: Carne Asada', 'Equipo de casa', 'Equipo de calle', 'Los Madrugadores', 'Escuadrón Rosa'];
function teamsKey() { return 'misiones:teams:' + userId; }
function loadTeams() {
  try {
    var raw = localStorage.getItem(teamsKey());
    teams = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(teams)) teams = [];
  } catch (e) { teams = []; }
}
function saveTeams() {
  try { localStorage.setItem(teamsKey(), JSON.stringify(teams)); } catch (e) { /* Ignorar. */ }
}
function seedDemoTeams() {
  if (teams.length) return;
  teams = [
    { id: 'team-casa', name: 'Equipo de casa', principal: true,
      members: [{ name: 'Ana', xp: 420 }, { name: 'Luis', xp: 310 }, { name: 'Sofía', xp: 180 }], missions: [] },
    { id: 'team-asada', name: 'Operación: Carne Asada', principal: false,
      members: [{ name: 'Diego', xp: 260 }, { name: 'Marta', xp: 150 }], missions: [] }
  ];
  saveTeams();
}
function createTeam(name) {
  var n = String(name || '').trim();
  if (!n) return null;
  var t = { id: 't' + Date.now().toString(36) + Math.floor(Math.random() * 100000).toString(36),
    name: n, principal: teams.length === 0, members: [], missions: [] };
  teams.push(t);
  saveTeams();
  renderTeams();
  return t;
}
function teamById(id) {
  for (var i = 0; i < teams.length; i++) { if (teams[i].id === id) return teams[i]; }
  return null;
}
function teamXP(t) {
  var x = 0;
  (t.members || []).forEach(function (mb) { x += mb.xp || 0; });
  (t.missions || []).forEach(function (mid) {
    var m = getMission(mid);
    if (m && m.completed) x += displayXp(m);
  });
  return x;
}
function assignMissionToTeam(missionId, teamId) {
  var t = teamById(teamId);
  var m = getMission(missionId);
  if (!t || !m) return false;
  teams.forEach(function (ot) {
    var i = (ot.missions || []).indexOf(missionId);
    if (i !== -1) ot.missions.splice(i, 1);
  });
  if (t.missions.indexOf(missionId) === -1) t.missions.push(missionId);
  saveTeams();
  renderTeams();

  return true;
}
function renderTeams() {
  var box = $('teams-list');
  if (!box) return;
  box.innerHTML = '';
  if (!demoModeOn) {
    var lock = document.createElement('p');
    lock.className = 'hint';
    lock.textContent = 'EQUIPOS PREMIUM · ACTIVA EL MODO DEMO EN EL MENÚ PARA PROBARLOS.';
    box.appendChild(lock);
    return;
  }
  var sorted = teams.slice().sort(function (a, b) {
    if (a.principal && !b.principal) return -1;
    if (b.principal && !a.principal) return 1;
    return teamXP(b) - teamXP(a);
  });
  var table = document.createElement('div');
  table.className = 'teams-table';
  var head = document.createElement('div');
  head.className = 'teams-table-head';
  head.textContent = 'TABLA DE POSICIONES';
  table.appendChild(head);
  sorted.forEach(function (t, idx) {
    var row = document.createElement('div');
    row.className = 'teams-table-row';
    row.innerHTML = '<span class="teams-pos">' + (idx + 1) + 'º</span>' +
      '<span class="teams-name">' + esc(t.name) + (t.principal ? ' · PRINCIPAL' : '') + '</span>' +
      '<span class="teams-xp">' + teamXP(t) + ' XP</span>';
    table.appendChild(row);
  });
  box.appendChild(table);
  sorted.forEach(function (t) {
    var card = document.createElement('div');
    card.className = 'team-card';
    var members = (t.members || []).map(function (mb) { return esc(mb.name) + ' (' + (mb.xp || 0) + ' XP)'; }).join(' · ') || 'SIN MIEMBROS (PRUEBA)';
    var assigned = (t.missions || []).map(function (mid) {
      var m = getMission(mid);
      return m ? esc(m.title) : null;
    }).filter(Boolean).join(' · ') || 'SIN MISIONES ASIGNADAS';
    card.innerHTML = '<div class="team-card-head"><span class="team-card-name">' + esc(t.name) + '</span>' +
      (t.principal ? '<span class="team-principal">PRINCIPAL</span>' : '') + '</div>' +
      '<p class="team-card-meta">MIEMBROS DE PRUEBA: ' + members + '</p>' +
      '<p class="team-card-meta">MISIONES: ' + assigned + '</p>';
    var actives = missions.filter(function (m) { return !m.completed && !m.hidden; });
    if (actives.length) {
      var sel = document.createElement('select');
      sel.className = 'team-assign-select';
      sel.setAttribute('data-team', t.id);
      actives.forEach(function (m) {
        var opt = document.createElement('option');
        opt.value = m.id;
        opt.textContent = m.title;
        sel.appendChild(opt);
      });
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn';
      btn.setAttribute('data-assign-team', t.id);
      btn.textContent = 'ASIGNAR MISIÓN';
      card.appendChild(sel);
      card.appendChild(btn);
    }
    box.appendChild(card);
  });
  var sugg = $('team-suggestions');
  if (sugg && !sugg.children.length) {
    TEAM_NAME_SUGGESTIONS.forEach(function (name) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn team-suggest';
      b.setAttribute('data-suggest', name);
      b.textContent = name;
      sugg.appendChild(b);
    });
  }
}

/* Carga los POIs de las categorías activas. Se vuelve a cargar solo si
   el usuario se movió más de 3 km (o si se fuerza), para no gastar
   llamadas a la API en cada movimiento del mapa. */
function fetchPois(force) {
  var token = getMapboxKey();
  if (!token || !map) return;
  /* 0.0.21: mientras el estilo está cargando, no sumar llamadas de API
     a la ráfaga de mosaicos (el satélite pide foto + calles a la vez y
     es lo que dispara el 429). Queda en espera y se vacía al cargar el
     estilo (schedulePoiFlush). */
  if (styleLoading) { poiFetchPending = true; return; }
  var c = searchCenter();
  if (!force && poiLastCenter &&
      distanceKm(poiLastCenter[0], poiLastCenter[1], c[0], c[1]) < 3) return;
  poiLastCenter = c;
  /* Nueva zona (o carga forzada): los POIs cacheados son de otra zona;
     borrarlos para que no se queden pegados si la zona nueva devuelve
     poco o nada en alguna categoría. */
  POI_CATEGORIES.forEach(function (cat) {
    if (poiEnabled[cat.id]) { delete poiCache[cat.id]; delete poiLocalAll[cat.id]; clearPoiCategory(cat.id); }
  });
  POI_CATEGORIES.forEach(function (cat) {
    if (poiEnabled[cat.id]) fetchPoiCategory(cat);
  });
}

/* Mosaico de búsqueda (8 dic 2026, 0.0.15): el endpoint de categoría
   tiene un máximo documentado de limit=25 por petición, así que cada
   categoría se quedaba en 25 aunque hubiera más lugares en los 30 km.
   El bbox se divide en 4 cuadrantes (2x2) y cada uno trae hasta 25.
   SOLO se piden al tocar CARGAR MÁS de esa categoría: la carga inicial
   sigue siendo una sola llamada por categoría (lo barato en llamadas
   de categoría; el respaldo de texto por sesión no se toca aquí). */
function searchBboxTiles() {
  var c = searchCenter();
  var dLat = SEARCH_RADIUS_KM / 111.32;
  var dLng = SEARCH_RADIUS_KM / (111.32 * Math.cos(c[1] * Math.PI / 180));
  var minLng = c[0] - dLng, maxLng = c[0] + dLng;
  var minLat = c[1] - dLat, maxLat = c[1] + dLat;
  function tile(w, s, e, n) {
    return {
      bbox: w.toFixed(4) + ',' + s.toFixed(4) + ',' + e.toFixed(4) + ',' + n.toFixed(4),
      proximity: [((w + e) / 2).toFixed(4), ((s + n) / 2).toFixed(4)]
    };
  }
  return [
    tile(minLng, minLat, c[0], c[1]),
    tile(c[0], minLat, maxLng, c[1]),
    tile(minLng, c[1], c[0], maxLat),
    tile(c[0], c[1], maxLng, maxLat)
  ];
}

/* Mapea la respuesta del endpoint de categoría a POIs de la app,
   filtrados a los 30 km. */
function mapCategoryFeatures(data) {
  return (data.features || []).filter(function (f) {
    return f.geometry && f.geometry.coordinates &&
      inSearchZone(f.geometry.coordinates[0], f.geometry.coordinates[1]);
  }).map(function (f) {
    var p = f.properties || {};
    return {
      id: f.id || p.mapbox_id || '',
      name: p.name || '',
      address: p.full_address || p.address || '',
      lat: f.geometry.coordinates[1],
      lng: f.geometry.coordinates[0]
    };
  }).filter(function (p) { return p.name; });
}

/* Carga inicial de una categoría (0.0.15): UNA sola llamada de
   categoría (limit=25) + el respaldo de texto fusionado, como en la
   0.0.12. Los mosaicos ya no se piden aquí: solo al tocar CARGAR MÁS. */
function fetchPoiCategory(cat) {
  if (!cat) return;
  if (poiLoading[cat.id]) {
    /* Carga en curso (0.0.18): no se pierde el reintento, se encola y
       se corre en cuanto termine la última categoría en curso. */
    poiRefetchQueued = true;
    return;
  }
  /* 0.15.14: en la zona sembrada se sirve del catálogo local OSM con
     cero llamadas a Mapbox (25 más cercanos, como el limit en vivo;
     CARGAR MÁS revela el resto local). Si el catálogo aún no carga,
     se espera a loadPlaces en vez de quemar la llamada en vivo. */
  var local = poiLocalList(cat);
  if (local === 'pending') { poiAwaitCatalog = true; return; }
  if (local) {
    poiExpanded[cat.id] = false;
    poiMoreFound[cat.id] = false;
    poiExpanding[cat.id] = false;
    poiLocalAll[cat.id] = local;
    poiCache[cat.id] = local.slice(0, 25).map(poiFromCatalog);
    renderPoiCategory(cat, poiCache[cat.id]);
    return;
  }
  delete poiLocalAll[cat.id];
  poiLoading[cat.id] = true;
  /* Nueva carga (o nueva zona): el botón CARGAR MÁS vuelve a estar
     disponible; los mosaicos anteriores eran de otra zona. */
  poiExpanded[cat.id] = false;
  poiMoreFound[cat.id] = false;
  poiExpanding[cat.id] = false;
  /* 0.15.14 (cambio de alcance, Alex 12 dic ~01:36): fuera de la zona
     sembrada los POI también vienen de OpenStreetMap, vía Overpass
     (una consulta por carga de categoría; el caché de sesión es
     poiCache). Mapbox en vivo queda SOLO como último recurso si
     Overpass falla, con las protecciones de la 0.15.13. */
  fetchOverpassCategory(cat, function (list) {
    if (list) {
      poiLocalAll[cat.id] = list;
      finishPoiMerge(cat, list.slice(0, 25), []);
      return;
    }
    fetchPoiCategoryMapbox(cat);
  });
}

/* Etiquetas OSM por categoría POI (0.15.14): las mismas con las que
   se sembró el catálogo local (seed-places-0.15.14.py). */
var POI_OSM_TAGS = {
  gasolinera: [['amenity', 'fuel']],
  cafe: [['amenity', 'cafe']],
  restaurante: [['amenity', 'restaurant'], ['amenity', 'fast_food']],
  parque: [['leisure', 'park']],
  cine: [['amenity', 'cinema']],
  monumento: [['historic', 'monument'], ['historic', 'memorial'], ['tourism', 'attraction']],
  recreativo: [['tourism', 'theme_park'], ['tourism', 'zoo'], ['tourism', 'aquarium'],
    ['leisure', 'amusement_arcade'], ['leisure', 'water_park']]
};
var OVERPASS_URL = 'https://overpass-api.de/api/interpreter';

/* Una consulta Overpass por carga de categoría, radio 30 km como hoy,
   timeout 20 s. cb(lista ordenada por distancia) o cb(null) si falla
   (red, error HTTP, timeout): el llamador cae a Mapbox. Endpoint
   principal de Overpass: es el público de referencia y la app corre
   en los teléfonos de los usuarios (uso justo: 1 consulta/categoría/
   carga, caché en memoria de la sesión vía poiCache). */
function fetchOverpassCategory(cat, cb) {
  var tags = POI_OSM_TAGS[cat.id];
  if (!tags) { cb(null); return; }
  var c = searchCenter();
  var around = '(around:' + (SEARCH_RADIUS_KM * 1000) + ',' + c[1] + ',' + c[0] + ')';
  var query = '[out:json][timeout:25];(' + tags.map(function (t) {
    return 'nwr["' + t[0] + '"="' + t[1] + '"]' + around + ';';
  }).join('') + ');out center tags;';
  var opts = {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'data=' + encodeURIComponent(query)
  };
  var timer = null;
  if (typeof AbortController !== 'undefined') {
    var ctrl = new AbortController();
    opts.signal = ctrl.signal;
    timer = setTimeout(function () { ctrl.abort(); }, 20000);
  }
  fetch(OVERPASS_URL, opts).then(function (r) {
    if (timer) clearTimeout(timer);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }).then(function (data) {
    cb(mapOverpassElements(data, c));
  }).catch(function () {
    if (timer) clearTimeout(timer);
    cb(null);
  });
}

/* Mapea elementos Overpass a POIs de la app: nombre obligatorio,
   centro para vías/relaciones, dedupe nodo+área por nombre+coords,
   ordenados por distancia y filtrados a 30 km. */
function mapOverpassElements(data, c) {
  var seen = {};
  var list = [];
  (data && data.elements || []).forEach(function (el) {
    var t = el.tags || {};
    var name = (t.name || '').trim();
    var lat = el.lat != null ? el.lat : (el.center && el.center.lat);
    var lng = el.lon != null ? el.lon : (el.center && el.center.lon);
    if (!name || lat == null || lng == null) return;
    if (!inSearchZone(lng, lat)) return;
    var key = name.toLowerCase() + '@' + Math.round(lat * 1000) + ',' + Math.round(lng * 1000);
    if (seen[key]) return;
    seen[key] = true;
    var addr = '';
    if (t['addr:street']) {
      addr = t['addr:street'] + (t['addr:housenumber'] ? ' ' + t['addr:housenumber'] : '');
      if (t['addr:city']) addr += ', ' + t['addr:city'];
    }
    list.push({
      id: 'osm-' + el.type + '-' + el.id,
      name: name,
      address: addr,
      lat: lat,
      lng: lng
    });
  });
  list.sort(function (a, b) {
    return distanceKm(c[0], c[1], a.lng, a.lat) -
      distanceKm(c[0], c[1], b.lng, b.lat);
  });
  return list;
}

/* Último recurso (0.15.14): la llamada de categoría de Mapbox de
   siempre, solo si Overpass falló. Protecciones 0.15.13 intactas. */
function fetchPoiCategoryMapbox(cat) {
  var token = getMapboxKey();
  if (!token) { finishPoiMerge(cat, [], []); return; }
  var c = searchCenter();
  var url = 'https://api.mapbox.com/search/searchbox/v1/category/' + cat.slug +
    '?proximity=' + c[0] + ',' + c[1] +
    '&bbox=' + searchBboxStr() + '&language=es&limit=25' +
    '&access_token=' + token;
  fetch(url).then(function (r) {
    if (!r.ok) {
      noteMapboxError(r.status);
      /* 0.15.13: un error de cuenta/cuota (401/403/429) NO dispara el
         respaldo de texto: quemaría sesiones justo cuando la cuenta
         ya está en límite. Otro error (p. ej. slug inválido) sí cae
         al respaldo acotado, que es para lo que existía. */
      if (r.status === 401 || r.status === 403 || r.status === 429) {
        finishPoiMerge(cat, [], []);
        return null;
      }
      fetchPoiCategoryFallback(cat, []);
      return null;
    }
    clearMapboxError();
    return r.json();
  }).then(function (data) {
    if (!data) return;
    fetchPoiCategoryFallback(cat, mergePoiResults(mapCategoryFeatures(data), []));
  }).catch(function () {
    /* Sin red el suggest también fallaría: no quemar sesiones. */
    finishPoiMerge(cat, [], []);
  });
}

/* Un cuadrante del mosaico, con el endpoint de categoría: solo gasta
   llamadas de categoría (25,000 gratis al mes), nunca sesiones de
   búsqueda. Si falla, aporta [] sin tumbar los demás. */
function fetchCategoryTile(cat, t, cb) {
  var token = getMapboxKey();
  if (!token) { cb([]); return; }
  var url = 'https://api.mapbox.com/search/searchbox/v1/category/' + cat.slug +
    '?proximity=' + t.proximity[0] + ',' + t.proximity[1] +
    '&bbox=' + t.bbox + '&language=es&limit=25' +
    '&access_token=' + token;
  fetch(url).then(function (r) { return r.json(); }).then(function (data) {
    cb(mapCategoryFeatures(data));
  }).catch(function () { cb([]); });
}

/* CARGAR MÁS por categoría (8 dic 2026, 0.0.15, aprobado por Alex):
   pide los 4 cuadrantes del mosaico SOLO cuando el usuario lo toca,
   y los fusiona con el caché actual de esa categoría (sin duplicados
   y sin correr el respaldo de texto, que es el que gasta sesiones).
   Un segundo toque no vuelve a pedir: el botón queda deshabilitado
   (SIN MÁS LUGARES) o desaparece si sí sumó lugares. */
function loadMorePois(cat) {
  if (!cat || poiExpanding[cat.id] || poiExpanded[cat.id]) return;
  /* 0.15.14: si la categoría se sirvió del catálogo local, CARGAR MÁS
     revela el resto local (sin mosaicos ni llamadas a Mapbox). */
  if (poiLocalAll[cat.id]) {
    var beforeLocal = (poiCache[cat.id] || []).length;
    poiCache[cat.id] = poiLocalAll[cat.id].map(poiFromCatalog);
    poiExpanded[cat.id] = true;
    poiMoreFound[cat.id] = poiCache[cat.id].length > beforeLocal;
    if (poiMoreFound[cat.id]) renderPoiCategory(cat, poiCache[cat.id]);
    else renderPoiHint();
    return;
  }
  var token = getMapboxKey();
  if (!token) return;
  poiExpanding[cat.id] = true;
  renderPoiHint();
  var tiles = searchBboxTiles();
  var pending = tiles.length, collected = [];
  function tileDone(feats) {
    if (!poiExpanding[cat.id]) return; /* Una carga nueva canceló la ampliación. */
    collected = collected.concat(feats || []);
    pending--;
    if (pending === 0) {
      poiExpanding[cat.id] = false;
      poiExpanded[cat.id] = true;
      var before = (poiCache[cat.id] || []).length;
      var merged = mergePoiResults(poiCache[cat.id] || [], collected);
      poiMoreFound[cat.id] = merged.length > before;
      if (poiMoreFound[cat.id]) {
        poiCache[cat.id] = merged;
        renderPoiCategory(cat, merged);
      } else {
        renderPoiHint();
      }
    }
  }
  tiles.forEach(function (t) { fetchCategoryTile(cat, t, tileDone); });
}

/* Respaldo de texto con la palabra en español (0.15.13, gasto de
   sesiones): antes corría en CADA carga y recuperaba hasta 10 lugares
   por categoría (cada retrieve cierra una sesión Search Box; ~70 por
   carga completa sin que el usuario buscara nada). Ahora solo corre
   si la categoría trajo menos de POI_FALLBACK_MIN lugares, descarta
   ANTES de recuperar los que la categoría ya trajo (id o nombre) y
   recupera como máximo POI_FALLBACK_MAX_RETRIEVE lugares nuevos. */
function fetchPoiCategoryFallback(cat, base) {
  base = base || [];
  if (base.length >= POI_FALLBACK_MIN) { finishPoiMerge(cat, base, []); return; }
  searchPlaces(cat.query, function (places) {
    var seenId = {}, seenName = {};
    base.forEach(function (p) {
      if (p.id) seenId[String(p.id)] = true;
      if (p.name) seenName[p.name.trim().toLowerCase()] = true;
    });
    var fresh = (places || []).filter(function (pl) {
      if (pl.mapbox_id && seenId[String(pl.mapbox_id)]) return false;
      if (pl.name && seenName[pl.name.trim().toLowerCase()]) return false;
      return true;
    }).slice(0, POI_FALLBACK_MAX_RETRIEVE);
    if (!fresh.length) { finishPoiMerge(cat, base, []); return; }
    var pending = 0, out = [];
    fresh.forEach(function (pl) {
      pending++;
      retrievePlace(pl.mapbox_id, function (r) {
        pending--;
        if (r) out.push({ id: pl.mapbox_id, name: r.name || pl.name, address: r.address || pl.address, lat: r.lat, lng: r.lng });
        if (pending === 0) finishPoiMerge(cat, base, out);
      });
    });
  }, 10);
}

/* Fusiona los POIs de categoría con los del respaldo, sin duplicados:
   misma id/mapbox_id, o mismo nombre con coordenadas redondeadas
   (4 decimales, ~11 m). Todo filtrado a los 30 km. */
function mergePoiResults(base, extra) {
  var byId = {}, byNameCoord = {}, merged = [];
  function add(p) {
    if (!p || !p.name || p.lat == null || p.lng == null) return;
    if (!inSearchZone(p.lng, p.lat)) return;
    var idKey = p.id ? 'id:' + p.id : null;
    var ncKey = 'nc:' + p.name.trim().toLowerCase() + '@' +
      Math.round(p.lat * 10000) + ',' + Math.round(p.lng * 10000);
    if (idKey && byId[idKey]) return;
    if (byNameCoord[ncKey]) return;
    if (idKey) byId[idKey] = true;
    byNameCoord[ncKey] = true;
    merged.push(p);
  }
  (base || []).forEach(add);
  (extra || []).forEach(add);
  return merged;
}

function finishPoiMerge(cat, base, extra) {
  poiLoading[cat.id] = false;
  var merged = mergePoiResults(base, extra);
  if (merged.length) {
    poiCache[cat.id] = merged;
    renderPoiCategory(cat, merged);
  }
  /* Reintento encolado (0.0.18): si llegó el GPS mientras esta carga
     estaba en curso, la re-petición se perdió por el guard poiLoading;
     en cuanto termina la última categoría en curso, volver a pedir
     alrededor del centro actual. Se fuerza, porque poiLastCenter pudo
     avanzar sin cargar nada. */
  if (poiRefetchQueued && !anyPoiLoading()) {
    poiRefetchQueued = false;
    fetchPois(true);
  }
}

function anyPoiLoading() {
  for (var i = 0; i < POI_CATEGORIES.length; i++) {
    if (poiLoading[POI_CATEGORIES[i].id]) return true;
  }
  return false;
}

function renderPoiCategory(cat, pois) {
  clearPoiCategory(cat.id);
  /* 0.15.4: si la categoría se apagó mientras la petición estaba en
     vuelo, no volver a dibujar sus marcadores: la capa del catálogo sí
     respeta el filtro, pero los marcadores en vivo no lo hacían y el
     círculo volvía solo. */
  if (!poiEnabled[cat.id]) return;
  if (!map) return;
  poiMarkers[cat.id] = pois.map(function (p) {
    var el = document.createElement('div');
    el.className = 'poi-marker';
    el.style.borderColor = cat.color;
    el.innerHTML = cat.icon;
    el.title = p.name;
    /* 0.0.21: sin listener propio; el toque se resuelve por delegación
       en el contenedor del mapa (ver attachPoiTapDelegation). La clave
       identifica al POI en el registro aunque el marcador se recree. */
    var key = poiKey(cat.id, p);
    el.setAttribute('data-poi-key', key);
    poiByKey[key] = { p: p, cat: cat };
    var marker = new mapboxgl.Marker({ element: el })
      .setLngLat([p.lng, p.lat])
      .addTo(map);
    return marker;
  });
  renderPoiHint();
}

/* Clave única de un POI para el registro de la delegación (0.0.21):
   su id de Mapbox si lo tiene; si no, nombre + coordenadas redondeadas. */
function poiKey(catId, p) {
  var id = p && p.id != null ? String(p.id) : '';
  if (id) return catId + '|' + id;
  var name = p && p.name ? p.name.trim().toLowerCase() : '';
  var lat = p && p.lat != null ? Math.round(p.lat * 10000) : 0;
  var lng = p && p.lng != null ? Math.round(p.lng * 10000) : 0;
  return catId + '|nc:' + name + '@' + lat + ',' + lng;
}

/* Sube desde el punto tocado hasta encontrar un .poi-marker (0.0.21). */
function poiMarkerFromTarget(t, container) {
  while (t && t !== container) {
    if (t.classList && t.classList.contains('poi-marker')) return t;
    t = t.parentNode;
  }
  return null;
}

/* Abre la ficha del POI del marcador dado (0.0.21). Devuelve si se abrió. */
function openPoiFromMarkerEl(el) {
  if (!el) return false;
  var hit = poiByKey[el.getAttribute('data-poi-key') || ''];
  if (!hit || !hit.p || !hit.cat) return false;
  openPoiPopup(hit.p, hit.cat);
  return true;
}

/* Toques en marcadores POI por delegación (0.0.21): los marcadores se
   destruyen y se vuelven a crear en cada recarga de POIs (moveend, GPS,
   cambio de zona), y un toque que cae justo en una re-creación pierde
   su listener propio y no abre la ficha. Un solo listener en el
   contenedor del mapa sobrevive a las re-creaciones. Además un detector
   de toque (touchstart/touchend con umbral de movimiento) cubre el caso
   en que el navegador no sintetice el click tras el toque. */
function attachPoiTapDelegation() {
  if (poiTapDelegated || !map) return;
  var container = null;
  try { container = map.getContainer(); } catch (e) { container = null; }
  if (!container) return;
  poiTapDelegated = true;
  container.addEventListener('click', function (e) {
    if (Date.now() - lastPoiTouchTap < 800) return; /* Ya lo abrió el touchend. */
    var el = poiMarkerFromTarget(e.target, container);
    if (el) openPoiFromMarkerEl(el);
  });
  container.addEventListener('touchstart', function (e) {
    var t = e.targetTouches && e.targetTouches[0];
    var el = t ? poiMarkerFromTarget(t.target, container) : null;
    poiTouchStart = el ? { x: t.clientX, y: t.clientY, key: el.getAttribute('data-poi-key') } : null;
  }, { passive: true });
  container.addEventListener('touchend', function (e) {
    if (!poiTouchStart) return;
    var t = e.changedTouches && e.changedTouches[0];
    var start = poiTouchStart;
    poiTouchStart = null;
    if (!t) return;
    var moved = Math.max(Math.abs(t.clientX - start.x), Math.abs(t.clientY - start.y));
    if (moved > 14) return; /* Fue un arrastre, no un toque. */
    /* El marcador pudo recrearse entre el toque y el fin: buscar el
       elemento que está ahora mismo en ese punto. */
    var el = null;
    try { el = document.elementFromPoint(t.clientX, t.clientY); } catch (ex) { el = null; }
    el = el ? poiMarkerFromTarget(el, container) : null;
    var opened = false;
    if (el) opened = openPoiFromMarkerEl(el);
    if (!opened && start.key) {
      var hit = poiByKey[start.key];
      if (hit) { openPoiPopup(hit.p, hit.cat); opened = true; }
    }
    if (opened) lastPoiTouchTap = Date.now();
  }, { passive: true });
}

/* Ficha de un POI al tocarlo: nombre, categoría, ruta hacia él o
   usarlo como lugar de una misión (abre el formulario con el lugar
   y sus coordenadas ya puestos). */
function openPoiPopup(p, cat) {
  if (!map) return;
  closeMissionPopup();
  var box = document.createElement('div');
  box.className = 'mission-popup';
  var head = document.createElement('div');
  head.className = 'mission-popup-head';
  var chip = document.createElement('span');
  chip.className = 'mission-popup-type';
  chip.style.background = cat.color;
  chip.textContent = cat.label;
  head.appendChild(chip);
  var title = document.createElement('h3');
  title.textContent = p.name;
  var desc = document.createElement('p');
  desc.className = 'mission-popup-desc';
  desc.textContent = p.address || 'Sin dirección registrada.';
  var actions = document.createElement('div');
  actions.className = 'mission-popup-actions';
  var btnRoute = document.createElement('button');
  btnRoute.type = 'button';
  btnRoute.className = 'btn btn-primary';
  btnRoute.textContent = 'CÓMO LLEGAR';
  /* Línea de error dentro de la ficha: si la ruta falla, el motivo se
     ve aquí mismo, junto a ABRIR EN MAPS (ver el botón de abajo). */
  var errLine = document.createElement('p');
  errLine.className = 'mission-popup-error';
  errLine.hidden = true;
  btnRoute.addEventListener('click', function () {
    /* No cerrar la ficha todavía (8 dic 2026, reporte de Alex): antes
       se cerraba antes de saber si la ruta se dibujó, y si la Directions
       API fallaba el único aviso quedaba arriba de la página, fuera de
       la vista del mapa: sin ruta, sin motivo visible y sin alternativa
       (las misiones no sufren esto porque el panel persiste con su
       propio CÓMO LLEGAR y los enlaces a otras apps). La ficha solo se
       cierra cuando la ruta rosa ya se dibujó; si falla, se muestra el
       motivo aquí mismo y queda ABRIR EN MAPS a la mano. */
    errLine.hidden = true;
    requestRoute({ title: p.name, lat: p.lat, lng: p.lng }, function () {
      closeMissionPopup();
    }, function (msg) {
      errLine.textContent = msg + ' PRUEBA CON ABRIR EN MAPS.';
      errLine.hidden = false;
    });
  });
  var btnUse = document.createElement('button');
  btnUse.type = 'button';
  btnUse.className = 'btn';
  btnUse.textContent = 'USAR COMO LUGAR';
  btnUse.addEventListener('click', function () {
    closeMissionPopup();
    openForm(null);
    var placeText = p.address ? (p.name + ', ' + p.address) : p.name;
    $('form-place').value = placeText;
    placePick = { name: placeText, lat: p.lat, lng: p.lng };
  });
  /* Si la ruta dentro de la app falla (Directions API), este botón
     siempre funciona: abre Google Maps con la ruta al punto, sin llave. */
  var btnMaps = document.createElement('button');
  btnMaps.type = 'button';
  btnMaps.className = 'btn';
  btnMaps.textContent = 'ABRIR EN MAPS';
  btnMaps.addEventListener('click', function () {
    window.open('https://www.google.com/maps/dir/?api=1&destination=' + p.lat + ',' + p.lng, '_blank');
  });
  actions.appendChild(btnRoute);
  actions.appendChild(btnMaps);
  actions.appendChild(btnUse);
  box.appendChild(head);
  box.appendChild(title);
  box.appendChild(desc);
  box.appendChild(actions);
  box.appendChild(errLine);
  currentPopup = new mapboxgl.Popup({ offset: 15, maxWidth: '300px', closeButton: true })
    .setLngLat([p.lng, p.lat])
    .setDOMContent(box)
    .addTo(map);
  currentPopup.on('close', function () { currentPopup = null; refreshOverlayState(); });
  refreshOverlayState();
}

/* Geocodifica el lugar de una misión y guarda sus coordenadas reales.
   Con guardia anti-duplicados: sin ella, cada renderAll volvería a pedir
   la misma geocodificación para una misión sin coordenadas. */
function geocodeAndAttach(mission, background) {
  if (!mission || !mission.place) return;
  if (geocodingNow[mission.id]) return;
  geocodingNow[mission.id] = true;
  /* 0.15.8: Search Box primero (el negocio real); el v5 solo como
     respaldo para direcciones. Sigue sin tocar misiones que ya tienen
     coordenadas (solo corre para las que no tienen).
     0.15.13: el reintento AUTOMÁTICO (al abrir la app, al cargar el
     mapa, al cerrar importación) va SOLO por v5 (Temporary Geocoding,
     100,000 gratis): sin acción del usuario no se queman sesiones, y
     una misión que nunca resuelve ya no gasta 1 sesión por apertura.
     La importación explícita sigue con Search Box. */
  var resolver = background ? resolvePlaceByTextV5 : resolvePlaceByText;
  resolver(mission.place, function (res) {
    delete geocodingNow[mission.id];
    if (!res) return; /* Sin resultado real: no inventar coordenadas. */
    /* 0.15.10: el lugar queda con el NOMBRE canónico resuelto, no con
       el texto crudo del evento (p. ej. 'Galerías Altama' -> 'Altama
       City Center, Av. Ejército Mexicano 1202, Tampico'): texto y
       coordenadas siempre coinciden, también al importar. */
    mission.place = res.name || mission.place;
    mission.lat = res.lat;
    mission.lng = res.lng;
    mission.approx = !!res.approx; /* 0.15.10: el aproximado queda guardado y se muestra en panel/lista/tarjeta. */
    mission.needsGeocode = false;
    saveMissions();
    renderAll();
  });
}

/* Re-geocodifica en secuencia, con pausa breve entre llamadas para no
   saturar la API, las misiones con lugar pero sin coordenadas, para que
   también tengan pin y tarjeta en el mapa. Solo usa las coordenadas que
   devuelve la API; sin resultado no se inventa nada. Si ya hay un pase
   en curso, no se arranca otro. */
var regeocodeTimer = null;
function regeocodeMissingCoords() {
  if (regeocodeTimer) return;
  /* 0.0.21: no geocodificar mientras el estilo está cargando (misma
     ráfaga que los POIs); queda en espera y se vacía al cargar. */
  if (styleLoading) { regeocodePending = true; return; }
  var pending = missions.filter(function (m) {
    return m.place && m.lat == null && m.lng == null;
  });
  var i = 0;
  function next() {
    if (i >= pending.length) { regeocodeTimer = null; return; }
    var m = pending[i++];
    if (m.place && m.lat == null && m.lng == null) geocodeAndAttach(m, true);
    regeocodeTimer = setTimeout(next, 350);
  }
  next();
}

/* ---------------- Misiones sin lugar, crear tocando el mapa y lupa (0.5.0) ----------------
 * Una misión "sin lugar" es una misión activa, visible, sin coordenadas
 * (lat/lng null): no tiene pin ni tarjeta porque no hay punto al que ir.
 * Tiene presencia en el mapa de dos formas: el pin Casa (su ancla) y el
 * botón de casa bajo la lupa (0.15.4; antes un listado colapsable SIN
 * LUGAR arriba a la izquierda, que se empalmaba con las tarjetas). Las
 * misiones sin lugar de otros tipos se ven en la tarjeta de Casa, en su
 * sección SIN LUGAR. Además se puede crear una misión manteniendo
 * presionado un punto vacío del mapa, y buscar un lugar con la lupa para
 * volar hasta él y crear ahí. */
function homeStorageKey() { return HOME_STORAGE_PREFIX + userId; }

function loadHome() {
  homeLocation = null;
  try {
    var raw = localStorage.getItem(homeStorageKey());
    if (raw) {
      var p = JSON.parse(raw);
      if (p && isFinite(p.lng) && isFinite(p.lat)) homeLocation = [p.lng, p.lat];
    }
  } catch (e) { homeLocation = null; }
}

function saveHome() {
  try {
    if (homeLocation) localStorage.setItem(homeStorageKey(), JSON.stringify({ lng: homeLocation[0], lat: homeLocation[1] }));
    else localStorage.removeItem(homeStorageKey());
  } catch (e) { /* Ignorar. */ }
}

/* Botón de casa en el mapa (0.15.4): debajo de la lupa. Con casa,
   vuela a ella y abre su tarjeta; sin casa, va a la pantalla de
   misiones. La insignia se elige en CONFIGURACIÓN (contador / aviso /
   nada, por defecto contador) y se guarda en localStorage; solo se
   muestra si hay al menos 1 misión sin lugar. */
var HOME_BADGE_KEY = 'misiones:home-badge';
var homeBadge = 'contador';
function loadHomeBadge() {
  try {
    var v = localStorage.getItem(HOME_BADGE_KEY);
    if (v === 'contador' || v === 'aviso' || v === 'nada') homeBadge = v;
  } catch (e) { /* Seguir con el contador. */ }
}
function saveHomeBadge() {
  try { localStorage.setItem(HOME_BADGE_KEY, homeBadge); } catch (e) { /* Ignorar. */ }
}
function updateHomeButton() {
  var badge = $('btn-home-badge');
  if (!badge) return;
  var n = placelessMissions().length;
  if (n < 1 || homeBadge === 'nada') { badge.hidden = true; return; }
  badge.hidden = false;
  badge.classList.toggle('badge-aviso', homeBadge === 'aviso');
  badge.textContent = homeBadge === 'aviso' ? '!' : (n > 99 ? '99+' : String(n));
}
function renderHomeBadgeSetting() {
  var radios = document.querySelectorAll('input[name="home-badge"]');
  for (var i = 0; i < radios.length; i++) radios[i].checked = radios[i].value === homeBadge;
}
function goHome() {
  if (homeLocation) {
    cameraFlying = true; /* El vuelo es de la app: la tarjeta no se cierra a mitad de camino. */
    try {
      var z = 15;
      try { z = Math.max(15, map.getZoom() || 15); } catch (e) { z = 15; }
      map.flyTo({ center: [homeLocation[0], homeLocation[1]], zoom: z });
    } catch (e) { /* Seguir sin vuelo. */ }
    openHomePopup();
    return;
  }
  setView('misiones');
}

/* Misiones sin lugar: activas, visibles, sin coordenadas, con el filtro
   activo aplicado (igual que los pines y las tarjetas). */
function placelessMissions() {
  return missions.filter(function (m) {
    if (m.hidden || m.completed) return false;
    if (m.lat != null && m.lng != null) return false;
    /* 0.5.0: ocultar la categoría Casa oculta también su pin y su
       listado de misiones sin lugar. */
    if (isCategoryHidden(m.type)) return false;
    if (filter !== 'todas' && m.type !== filter) return false;
    /* 0.15.10: una misión programada a más de 2 días sin lugar también
       aparece en SIN LUGAR (antes la 0.10.0 la dejaba solo en la lista). */
    return true;
  });
}

/* La casa nace en la primera ubicación GPS precisa (0.5.0): el lugar
   tranquilo del usuario. Si no hay GPS ni casa, el pin no se inventa:
   solo queda el listado. */
function ensureHomeFromGps() {
  if (homeLocation || !userLocation) return;
  homeLocation = [userLocation[0], userLocation[1]];
  saveHome();
  renderHomeMarker();
}

/* Pin Casa sobre el mapa (0.5.0): casa amarilla, más grande que un pin
   normal, solo si hay misiones sin lugar que juntar. Se dibuja con los
   pines, así sobrevive a los cambios de estilo del mapa. */
function renderHomeMarker() {
  if (homeMarker) { try { homeMarker.remove(); } catch (e) { /* Ignorar. */ } homeMarker = null; }
  if (!map || !homeLocation) { closeHomeCard(); return; }
  if (!placelessMissions().length) { closeHomeCard(); return; } /* Sin misiones sin lugar: sin pin Casa. */
  var el = document.createElement('div');
  el.className = 'map-pin home-pin';
  el.innerHTML = CATEGORY_ICONS.casa;
  el.title = 'CASA · MISIONES SIN LUGAR';
  el.addEventListener('click', function () { openHomePopup(); });
  homeMarker = new mapboxgl.Marker({ element: el }).setLngLat(homeLocation).addTo(map);
}

var homeCard = null; /* Tarjeta de Casa (0.15.1): .map-card anclada al pin. */
var homeCardOutsideHandler = null;

/* Cierra la tarjeta de Casa (0.15.1). */
function closeHomeCard() {
  if (homeCard && homeCard.parentNode) homeCard.parentNode.removeChild(homeCard);
  homeCard = null;
  if (homeCardOutsideHandler) {
    try { document.removeEventListener('pointerdown', homeCardOutsideHandler, true); } catch (e) { /* Seguir. */ }
    homeCardOutsideHandler = null;
  }
  refreshOverlayState();
}

/* Tarjeta del pin Casa (0.15.1): mismo patrón que los demás pines
   (tocar → tarjeta con acciones), pero como .map-card anclada al pin
   y limitada al viewport, no como Popup de Mapbox. Distancia a casa
   (sin GPS no se inventa: '—'), misiones de Casa pendientes, CÓMO
   LLEGAR (ruta a casa) y Nueva misión de casa (formulario con Casa
   preseleccionada). */
function openHomePopup() {
  if (!map || !homeLocation) return;
  closeMissionPopup();
  closeHomeCard();
  var layer = $('map-cards');
  if (!layer) return;
  var list = missions.filter(function (m) { return m.type === 'casa' && !m.completed && !m.hidden; });
  var card = document.createElement('div');
  card.className = 'map-card home-card';
  card.id = 'home-card';
  card.style.borderLeftColor = '#FFD60A';
  var icon = document.createElement('span');
  icon.className = 'map-card-icon';
  icon.style.background = '#FFD60A';
  icon.style.color = '#000';
  icon.innerHTML = CATEGORY_ICONS.casa;
  var body = document.createElement('div');
  body.className = 'map-card-body';
  var titleRow = document.createElement('div');
  titleRow.style.display = 'flex';
  titleRow.style.alignItems = 'center';
  var title = document.createElement('span');
  title.className = 'map-card-title';
  title.textContent = 'CASA';
  var closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'home-card-close';
  closeBtn.textContent = '✕';
  closeBtn.setAttribute('aria-label', 'Cerrar tarjeta de Casa');
  closeBtn.addEventListener('click', function (e) { e.stopPropagation(); closeHomeCard(); });
  titleRow.appendChild(title);
  titleRow.appendChild(closeBtn);
  body.appendChild(titleRow);
  var dist = document.createElement('span');
  dist.className = 'home-card-dist';
  if (userLocation) {
    var km = distanceKm(userLocation[0], userLocation[1], homeLocation[0], homeLocation[1]);
    dist.textContent = km < 1 ? 'A ' + Math.round(km * 1000) + ' M' : 'A ' + km.toFixed(1).replace('.', ',') + ' KM';
  } else {
    dist.textContent = 'DISTANCIA —';
  }
  body.appendChild(dist);
  var listEl = document.createElement('div');
  listEl.className = 'home-card-list';
  if (!list.length) {
    var empty = document.createElement('span');
    empty.className = 'home-card-empty';
    empty.textContent = 'SIN MISIONES DE CASA PENDIENTES';
    listEl.appendChild(empty);
  } else {
    list.slice(0, 4).forEach(function (m) {
      var row = document.createElement('button');
      row.type = 'button';
      row.className = 'home-card-row';
      var t = document.createElement('span');
      t.textContent = m.title;
      var xp = document.createElement('span');
      xp.className = 'home-card-xp';
      xp.textContent = '+' + displayXp(m) + ' XP';
      row.appendChild(t);
      row.appendChild(xp);
      row.addEventListener('click', function () {
        closeHomeCard();
        selectMission(m.id, false, true);
      });
      listEl.appendChild(row);
    });
    if (list.length > 4) {
      var more = document.createElement('span');
      more.className = 'home-card-empty';
      more.textContent = 'Y ' + (list.length - 4) + ' MÁS EN LA LISTA';
      listEl.appendChild(more);
    }
  }
  body.appendChild(listEl);
  /* 0.15.4: las misiones sin lugar de otros tipos también se ven en
     la tarjeta de Casa (antes vivían en la barra SIN LUGAR, que se
     quita). */
  var placeless = placelessMissions().filter(function (m) { return m.type !== 'casa'; });
  if (placeless.length) {
    var plTitle = document.createElement('span');
    plTitle.className = 'home-card-section';
    plTitle.textContent = 'SIN LUGAR';
    body.appendChild(plTitle);
    var plList = document.createElement('div');
    plList.className = 'home-card-list';
    placeless.slice(0, 4).forEach(function (m) {
      var row = document.createElement('button');
      row.type = 'button';
      row.className = 'home-card-row';
      var t = document.createElement('span');
      t.textContent = m.title;
      var xp = document.createElement('span');
      xp.className = 'home-card-xp';
      xp.textContent = '+' + displayXp(m) + ' XP';
      row.appendChild(t);
      row.appendChild(xp);
      row.addEventListener('click', function () {
        closeHomeCard();
        selectMission(m.id, false, true);
      });
      plList.appendChild(row);
    });
    if (placeless.length > 4) {
      var more = document.createElement('span');
      more.className = 'home-card-empty';
      more.textContent = 'Y ' + (placeless.length - 4) + ' MÁS EN SIN LUGAR';
      plList.appendChild(more);
    }
    body.appendChild(plList);
  }
  var hint = document.createElement('span');
  hint.className = 'map-card-desc';
  hint.textContent = 'PARA MOVER TU CASA: MANTÉN PRESIONADO EL MAPA EN EL NUEVO LUGAR Y ELIGE ESTABLECER CASA.';
  body.appendChild(hint);
  var actions = document.createElement('div');
  actions.className = 'map-card-actions';
  var btnRoute = document.createElement('button');
  btnRoute.type = 'button';
  btnRoute.className = 'btn btn-primary';
  btnRoute.textContent = 'CÓMO LLEGAR';
  btnRoute.addEventListener('click', function () {
    requestRoute({ title: 'Casa', lat: homeLocation[1], lng: homeLocation[0] }, function () {
      closeHomeCard();
    }, function (msg) {
      noteMap(msg, false);
    });
  });
  var btnNew = document.createElement('button');
  btnNew.type = 'button';
  btnNew.className = 'btn';
  btnNew.textContent = 'Nueva misión de casa';
  btnNew.addEventListener('click', function () {
    closeHomeCard();
    openForm(null, 'casa');
  });
  actions.appendChild(btnRoute);
  actions.appendChild(btnNew);
  body.appendChild(actions);
  card.appendChild(icon);
  card.appendChild(body);
  layer.appendChild(card);
  homeCard = card;
  positionHomeCard();
  /* Tocar fuera cierra la tarjeta (sin botón Cancelar aparte: la ✕
     también la cierra; el toque que abrió la tarjeta ya ocurrió). */
  homeCardOutsideHandler = function (e) {
    if (homeCard && homeCard.contains(e.target)) return;
    if (e.target && e.target.closest && e.target.closest('.home-pin')) return;
    closeHomeCard();
  };
  document.addEventListener('pointerdown', homeCardOutsideHandler, true);
  refreshOverlayState();
}

/* Geocodificación inversa: nombre real del punto tocado en el mapa
   (calle / lugar), nunca inventado; sin resultado se usa la coordenada.
   0.15.8: el v5 reverse ordena por relevancia de tipo, no por distancia:
   en esta zona el primer feature puede ser una dirección a ~1 km en otra
   calle, y mover el pin unos metros cambia cuál dirección lejana gana
   (calles esencialmente aleatorias). Por eso se usa primero Search Box
   reverse y se toma el MÁS CERCANO; si falla o no hay resultados, se cae
   al v5 (comportamiento anterior). La etiqueta es solo eso, una etiqueta:
   nunca mueve el pin.
   0.15.9: la 0.15.8 elegía la feature con menor `properties.distance`,
   pero la respuesta REAL del endpoint /reverse de Search Box NO trae
   `distance` en properties (verificado contra los docs oficiales de
   Mapbox, sección /reverse: cada feature trae geometry.coordinates y
   properties.{name, mapbox_id, feature_type, address, full_address,
   place_formatted, context, coordinates, ...}; `distance` solo existe
   en los SUGGEST, no en reverse). Con la API real `best` quedaba
   siempre null y SIEMPRE se caía al v5, que devuelve la calle lejana.
   El mock del probe/harness 0.15.8 inventaba `distance` en properties,
   por eso pasaba en pruebas y fallaba en vivo (el buscador sí funciona
   porque suggest/retrieve usan el esquema correcto). Ahora la distancia
   se calcula AQUÍ con haversine (distanceKm) desde la geometry de cada
   feature hasta el pin, y se prefiere address/poi, luego street.
   El endpoint /reverse NO lleva session_token (no es parámetro
   documentado; se factura por petición, no por sesión): se quitó.
   Si el /reverse falla con error HTTP (429, 403, 401...), NO se cae al
   v5 en silencio: se guarda el error y el callback recibe
   { error: true } para que quien llama lo muestre. */
/* ---------------- Inversa: del punto a la dirección ----------------
 * 0.15.10: la etiqueta del pin es la dirección MÁS CERCANA al punto.
 * La 0.15.9 elegía por tier primero (address/poi siempre ganaba a
 * street, a cualquier distancia): si la calle del pin no tenía
 * direcciones con datos cerca, la única feature address era la de OTRA
 * calle (Zacatecas 201 a 200 m del pin en Morelos; Coral 109 lejos del
 * pin en Ayuntamiento) y ganaba a la calle correcta, que estaba a ~5 m.
 * Determinista por lugar: siempre la misma equivocada. Ahora el tier
 * solo desempata DENTRO de 100 m: si hay una address/poi a menos de
 * 100 m, gana la más cercana de ellas; si no, gana la feature más
 * cercana sea cual sea su tier (normalmente la calle del pin). Y
 * aproximado es > 100 m (antes 250 m: un error de 200 m se mostraba
 * como exacto, y Alex dice que 200 m no es aceptable).
 * 0.15.12: el corte a 100 m SÍ funcionaba para las address (probe P1/P2:
 * La Potranca a 5,2 km -> SIN DIRECCIÓN CERCANA · A ~5147 M; la
 * haversine es correcta). El agujero era la ETIQUETA: nm se tomaba de
 * full_address para CUALQUIER tipo de feature. En los puntos que
 * fallan la respuesta no trae addresses de la calle del pin, pero sí
 * una CALLE cercana (LineString que pasa por el pin) cuyo full_address
 * trae un número de otra dirección ("Avenida 4 De Abril 1102"): la
 * calle está cerca, el corte pasa, y el número lejano se mostraba como
 * dirección exacta (probe P3/P4). Arreglo: una calle solo aporta su
 * nombre; solo address/poi aportan dirección con número. Además: sin
 * geometría útil no hay candidato (P8), y coherencia de calle: si la
 * address elegida es de otra calle que las cercanas al pin, su punto
 * está desplazado en el dato y se muestra la calle del pin como
 * APROX. (P11). Las coordenadas del pin nunca estuvieron mal: la
 * misión guarda coordenadas y dirección por separado y CÓMO LLEGAR
 * usa lat,lng (Alex, 11 dic ~14:39). */
var REVERSE_NEAR_KM = 0.1; /* 100 m: radio de cercanía y umbral de aproximado. */

/* Punto representativo de una feature para medir su distancia al pin.
 * Search Box devuelve geometry Point siempre (doc oficial), pero si
 * viniera una línea (LineString) se toma el punto de la línea más
 * cercano al pin (antes coordinates[0] era un array y el haversine
 * daba NaN: la primera calle ganaba siempre, sin aviso). 0.15.12: SIN
 * geometría útil NO hay candidato: el respaldo a
 * properties.coordinates permitía que una feature sin geometría
 * afirmara una dirección cercana solo por sus coordenadas declaradas
 * (probe P8: address sin geometry + properties.coordinates cerca del
 * pin mostraba "Calle La Potranca 400-3" como exacta). La precisión
 * (accuracy) se sigue leyendo de properties.coordinates aparte. */
function featurePoint(f, lng, lat) {
  var g = f && f.geometry;
  if (g && g.coordinates) {
    if (Array.isArray(g.coordinates[0])) {
      /* Línea: punto más cercano al pin sobre sus segmentos (si hay
         pin para medir); sin pin, el primer vértice. */
      var pts = g.coordinates;
      if (lng == null || lat == null) {
        return (pts[0] && typeof pts[0][0] === 'number') ? { lng: pts[0][0], lat: pts[0][1] } : null;
      }
      var bestPt = null, bestD = Infinity;
      for (var i = 0; i + 1 < pts.length; i++) {
        var a = pts[i], b = pts[i + 1];
        if (!a || !b || a[0] == null || a[1] == null || b[0] == null || b[1] == null) continue;
        var near = nearestOnSegment(lng, lat, a[0], a[1], b[0], b[1]);
        if (near.dKm < bestD) { bestD = near.dKm; bestPt = near; }
      }
      /* Sin segmentos válidos: vértice más cercano. */
      if (!bestPt) {
        pts.forEach(function (pt) {
          if (!pt || pt[0] == null || pt[1] == null) return;
          var d = distanceKm(lng, lat, pt[0], pt[1]);
          if (d < bestD) { bestD = d; bestPt = { lng: pt[0], lat: pt[1], dKm: d }; }
        });
      }
      return bestPt ? { lng: bestPt.lng, lat: bestPt.lat } : null;
    }
    if (typeof g.coordinates[0] === 'number' && typeof g.coordinates[1] === 'number') {
      return { lng: g.coordinates[0], lat: g.coordinates[1] };
    }
  }
  /* 0.15.12: sin geometría útil no hay punto (ver comentario arriba). */
  return null;
}

/* Punto de un segmento [a,b] más cercano a (lng,lat), en proyección
 * equirectangular local (válida a estas distancias: < 1 km). */
function nearestOnSegment(lng, lat, ax, ay, bx, by) {
  var kx = 111.32 * Math.cos(lat * Math.PI / 180), ky = 111.32;
  var px = (lng - ax) * kx, py = (lat - ay) * ky;
  var dx = (bx - ax) * kx, dy = (by - ay) * ky;
  var len2 = dx * dx + dy * dy;
  var t = len2 ? (px * dx + py * dy) / len2 : 0;
  if (t < 0) t = 0; else if (t > 1) t = 1;
  var nx = ax + t * (bx - ax), ny = ay + t * (by - ay);
  return { lng: nx, lat: ny, dKm: distanceKm(lng, lat, nx, ny) };
}

/* Elige la feature de inversa que etiqueta el pin: distancia primero,
 * tier solo dentro del radio de cercanía. cands: [{feature, tier, dKm,
 * accuracy}]. Devuelve el candidato elegido o null. */
function pickReverseCandidate(cands) {
  if (!cands.length) return null;
  var near = cands.filter(function (c) { return c.dKm <= REVERSE_NEAR_KM; });
  var pool = near.length ? near : cands;
  var best = null;
  pool.forEach(function (c) {
    if (!best) { best = c; return; }
    if (c.tier < best.tier || (c.tier === best.tier && c.dKm < best.dKm)) best = c;
  });
  return best;
}

/* ¿La precisión declarada por Mapbox para esta feature la hace
 * aproximada aunque su punto quede cerca? (Search Box y v5: 'street'
 * o 'approximate' = punto de calle/localidad, no del número.) */
function isApproxAccuracy(acc) {
  return acc === 'street' || acc === 'approximate';
}

/* 0.15.12: etiqueta de una feature de la inversa según su tipo. Una
 * calle (street) SOLO aporta su nombre: su full_address/place_name
 * puede traer un número de otra dirección (probe P3/P4: la calle
 * "Avenida 4 De Abril" cerca del pin con full_address "Avenida
 * 4 De Abril 1102, ..." se mostraba como dirección exacta del pin
 * aunque el número esté a 5+ km; el corte a 100 m no la detenía
 * porque la CALLE sí está cerca). Solo address/poi aportan la
 * dirección completa con número. */
function reverseLabelSB(f, kind) {
  var p = (f && f.properties) || {};
  if (kind === 'address' || kind === 'poi') {
    var nm = p.full_address || p.address || p.name || null;
    /* Nombre + dirección completa; si la dirección ya empieza por el
       nombre, no repetirlo ("Av. Ejército Mexicano, Av. Ejército
       Mexicano 1202, ..."). */
    if (nm && p.name && p.full_address && p.full_address.indexOf(p.name) !== 0) nm = p.name + ', ' + p.full_address;
    return nm;
  }
  return p.name || null;
}
function reverseLabelV5(f, kind) {
  if (kind === 'address' || kind === 'poi') return f.place_name || f.text || null;
  return f.text || null;
}

/* 0.15.12: normalizar un nombre de calle para comparar (minúsculas,
 * sin acentos, sin el tipo de vía al inicio, sin puntuación).
 * Devuelve la lista de tokens: "Av. 4 De Abril" -> ["4","de","abril"]. */
var REVERSE_STREET_TYPES = ['calle', 'av', 'avenida', 'avda', 'c', 'cda', 'cerrada', 'plaza', 'pza', 'blvd', 'bulevar', 'calz', 'calzada', 'fracc', 'fraccionamiento', 'priv', 'privada', 'circuito', 'cto', 'andador', 'and', 'prolongacion', 'prol', 'diagonal', 'diag'];
function normalizeStreetName(s) {
  if (!s) return [];
  var t = String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  t = t.replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  var toks = t ? t.split(' ') : [];
  while (toks.length > 1 && REVERSE_STREET_TYPES.indexOf(toks[0]) !== -1) toks.shift();
  return toks;
}
function streetNamesMatch(a, b) {
  if (!a.length || !b.length) return false;
  if (a.join(' ') === b.join(' ')) return true;
  /* Una es prefijo de la otra ("durango" vs "durango sur"; "4 de
     abril" vs "4 de abril 1102" si el nombre trae el número): es la
     misma calle. Comparar por tokens, no por subcadena, para no
     confundir "calle 12" con "calle 120". */
  var short = a.length <= b.length ? a : b, long = a.length <= b.length ? b : a;
  for (var i = 0; i < short.length; i++) if (short[i] !== long[i]) return false;
  return true;
}

/* 0.15.12: coherencia de calle (probe P11). Si la candidata elegida es
 * una address y la respuesta trae calles cerca del pin (<= 100 m), la
 * calle de esa address debe ser una de ellas; si no, el punto de la
 * address está desplazado en el dato de Mapbox (su número está lejos
 * aunque su punto caiga cerca del pin): no afirmar el número; devolver
 * la calle del pin como aproximada. Sin calles cerca en la respuesta
 * no hay con qué comparar y manda solo la distancia. Los POI no se
 * comprueban (su nombre no es una calle) y si la elegida es una calle
 * tampoco (su etiqueta ya es el nombre de la calle). Límite: si la
 * respuesta trae una calle que cruza pero no la del pin, una address
 * correcta de la calle del pin se degrada a su calle como APROX.
 * (menos precisa, nunca una dirección equivocada como exacta). */
function reverseStreetCheck(cands, best) {
  if (!best || best.kind !== 'address') return null;
  var a = normalizeStreetName(best.street);
  if (!a.length) return null;
  var nearStreets = cands.filter(function (c) { return c.kind === 'street' && c.dKm <= REVERSE_NEAR_KM; });
  if (!nearStreets.length) return null;
  var nearest = null, match = false;
  nearStreets.forEach(function (c) {
    var n = normalizeStreetName(c.street);
    if (n.length && streetNamesMatch(a, n)) match = true;
    if (!nearest || c.dKm < nearest.dKm) nearest = c;
  });
  if (match) return null;
  return { streetName: nearest.street || nearest.label };
}

function reverseGeocode(lng, lat, callback) {
  var token = getMapboxKey();
  if (!token) { callback(null); return; }
  var sbUrl = 'https://api.mapbox.com/search/searchbox/v1/reverse?longitude=' + lng +
    '&latitude=' + lat + '&language=es&limit=5' +
    '&access_token=' + token;
  fetch(sbUrl).then(function (r) {
    if (!r.ok) { noteMapboxError(r.status); return { __httpError: true }; }
    clearMapboxError();
    return r.json();
  }).then(function (data) {
    if (!data) { reverseGeocodeV5(lng, lat, callback); return; }
    if (data.__httpError) { callback(null, { error: true }); return; }
    var cands = [];
    (data.features || []).forEach(function (f) {
      var p = f.properties || {};
      var pt = featurePoint(f, lng, lat);
      if (!pt) return;
      var kind = p.feature_type === 'address' ? 'address'
        : (p.feature_type === 'poi' ? 'poi'
        : (p.feature_type === 'street' ? 'street' : 'other'));
      var tier = (kind === 'address' || kind === 'poi') ? 0 : (kind === 'street' ? 1 : 2);
      var acc = (p.coordinates && p.coordinates.accuracy) || '';
      /* 0.15.12: la etiqueta depende del tipo (una calle solo aporta
         su nombre) y se guarda la calle para la coherencia de calle. */
      cands.push({ feature: f, kind: kind, tier: tier, dKm: distanceKm(lng, lat, pt.lng, pt.lat), accuracy: acc,
        label: reverseLabelSB(f, kind), street: p.name || null });
    });
    var best = pickReverseCandidate(cands);
    if (best) {
      var nm = best.label;
      /* 0.15.11: si la candidata más cercana está a más de 100 m, su
         nombre NO es la dirección del pin (La Potranca a ~900 m del pin
         en Ayuntamiento 7): se devuelve sin nombre, con la calle lejana
         solo como pista (farName/farKm). La 0.15.10 la mostraba como
         "APROX.: <calle>" y el usuario la leía como el lugar. */
      if (best.dKm > REVERSE_NEAR_KM) { callback(null, { approx: true, farName: nm, farKm: best.dKm }); return; }
      /* 0.15.12: coherencia de calle (probe P11): si la address elegida
         es de otra calle que las cercanas al pin, su punto está
         desplazado en el dato; mostrar la calle del pin como
         aproximada, no afirmar el número. */
      var sc = reverseStreetCheck(cands, best);
      if (sc) { callback(sc.streetName, { approx: true }); return; }
      /* La más cercana, dentro de 100 m: exacta salvo accuracy de calle. */
      callback(nm, { approx: isApproxAccuracy(best.accuracy) });
      return;
    }
    reverseGeocodeV5(lng, lat, callback);
  }).catch(function () { reverseGeocodeV5(lng, lat, callback); });
}
/* Respaldo de la inversa con el v5 (solo cuando Search Box devuelve OK
   sin features útiles, o falla la red: NUNCA tras un error HTTP de
   Search Box, que se muestra en vez de caer aquí). Misma regla que
   Search Box: distancia primero, tier solo dentro de 100 m (el v5
   ordena por relevancia de tipo, no por distancia). */
function reverseGeocodeV5(lng, lat, callback) {
  var token = getMapboxKey();
  if (!token) { callback(null); return; }
  var url = 'https://api.mapbox.com/geocoding/v5/mapbox.places/' +
    lng + ',' + lat + '.json?access_token=' + token + '&language=es&limit=5';
  fetch(url).then(function (r) {
    if (!r.ok) { noteMapboxError(r.status); return { __httpError: true }; }
    clearMapboxError();
    return r.json();
  }).then(function (data) {
    if (!data) { callback(null); return; }
    if (data.__httpError) { callback(null, { error: true }); return; }
    var cands = [];
    (data.features || []).forEach(function (f) {
      if (!f.center) return;
      var t = (f.place_type && f.place_type[0]) || '';
      var kind = t === 'address' ? 'address' : (t === 'poi' ? 'poi' : (t === 'street' ? 'street' : 'other'));
      var tier = (kind === 'address' || kind === 'poi') ? 0 : (kind === 'street' ? 1 : 2);
      var acc = ((f.properties || {}).accuracy) || '';
      cands.push({ feature: f, kind: kind, tier: tier, dKm: distanceKm(lng, lat, f.center[0], f.center[1]), accuracy: acc,
        label: reverseLabelV5(f, kind), street: f.text || null });
    });
    var best = pickReverseCandidate(cands);
    if (!best) { callback(null); return; }
    /* 0.15.11: igual que en Search Box: una calle a más de 100 m no es
       la dirección del pin (solo pista). */
    if (best.dKm > REVERSE_NEAR_KM) {
      callback(null, { approx: true, farName: best.label, farKm: best.dKm });
      return;
    }
    /* 0.15.12: coherencia de calle, igual que en Search Box (probe P11). */
    var sc = reverseStreetCheck(cands, best);
    if (sc) { callback(sc.streetName, { approx: true }); return; }
    callback(best.label, { approx: isApproxAccuracy(best.accuracy) });
  }).catch(function () { callback(null); });
}

/* Abre el formulario con un lugar ya puesto (punto tocado en el mapa o
   resultado de la lupa): el nombre viene de la API o es la coordenada;
   las coordenadas son las reales del punto. Con `anchor` (punto tocado, en
   coordenadas de cliente) la hoja se abre como TARJETA FLOTANTE sobre
   ese punto (0.14.0); sin él, como hoja normal. 0.15.0: ya NO muestra
   ESTABLECER CASA AQUÍ (esa acción vive en la tarjeta PIN COLOCADO). */
function openFormWithPlace(name, lat, lng, anchor, approx) {
  openForm(null);
  var label = name || (lat.toFixed(5) + ', ' + lng.toFixed(5));
  $('form-place').value = label;
  placePick = { name: label, lat: lat, lng: lng, approx: !!approx };
  updateFormXp();
  if (anchor) showFormFloating(anchor);
}

/* Fija la casa en el punto elegido con long-press (tarjeta PIN COLOCADO)
   y cierra la tarjetita (0.15.0; antes leía el lugar del formulario). */
function setHomeFromForm() {
  if (!pinPlacedPoint || pinPlacedPoint.lat == null || pinPlacedPoint.lng == null) return;
  homeLocation = [pinPlacedPoint.lng, pinPlacedPoint.lat];
  saveHome();
  closePinPlacedCard();
  renderMarkers();
  updateHomeButton();

}

/* Cierra la tarjetita PIN COLOCADO y elimina el pin temporal (0.15.0). */
function closePinPlacedCard() {
  if (pinPlacedCard && pinPlacedCard.parentNode) pinPlacedCard.parentNode.removeChild(pinPlacedCard);
  pinPlacedCard = null;
  if (pinPlacedMarker) { try { pinPlacedMarker.remove(); } catch (e) { /* Sin mapa: seguir. */ } pinPlacedMarker = null; }
  if (pinPlacedOutsideHandler) {
    try { document.removeEventListener('pointerdown', pinPlacedOutsideHandler, true); } catch (e) { /* Seguir. */ }
    pinPlacedOutsideHandler = null;
  }
  pinPlacedSub = null;
  pinPlacedPoint = null;
  refreshOverlayState();
}

/* 0.15.10: la tarjeta PIN COLOCADO muestra la dirección que devolvió
   la inversa (antes no mostraba nombre: el usuario solo descubría la
   dirección — y si era aproximada — al abrir el formulario). */
function updatePinPlacedCardLabel() {
  if (!pinPlacedSub || !pinPlacedPoint) return;
  var pt = pinPlacedPoint;
  if (pt.reverseError) { pinPlacedSub.textContent = 'SIN DIRECCIÓN: ' + (pt.reverseError || 'ERROR DE MAPBOX'); return; }
  /* 0.15.11: sin dirección cerca: la calle más cercana es solo una
     pista (a ~900 m), nunca la dirección del pin. */
  if (pt.farName) { pinPlacedSub.textContent = 'SIN DIRECCIÓN CERCANA · A ~' + Math.round(pt.farKm * 1000) + ' M: ' + pt.farName; return; }
  if (pt.name) { pinPlacedSub.textContent = (pt.reverseApprox ? 'APROX.: ' : '') + pt.name; return; }
  pinPlacedSub.textContent = '¿QUÉ QUIERES HACER?';
}

/* Tarjetita PIN COLOCADO (0.15.0): al mantener pulsado el mapa 600 ms se
   coloca un pin temporal en el punto y se abre esta tarjeta con el MISMO
   estilo visual de las fichas de misión sobre el mapa (.map-card, anclada
   sobre el punto), sin esperar a la geocodificación inversa (el nombre se
   resuelve en paralelo y se usa si el usuario elige Agendar Misión).
   "Agendar Misión" abre el formulario flotante con el lugar pre-llenado;
   "Establecer Casa" fija la casa ahí. No hay botón Cancelar: tocar fuera
   de la tarjeta la cierra Y elimina el pin temporal. */
function showPinPlacedCard(anchor, lat, lng) {
  closePinPlacedCard();
  pinPlacedPoint = { name: null, lat: lat, lng: lng, anchor: anchor };
  var layer = $('map-cards');
  if (!layer) return;
  /* Pin temporal en el punto (Mapbox Marker, rosa sólido; se mueve con
     el mapa como los demás pines). */
  if (map) {
    try {
      var pinEl = document.createElement('div');
      pinEl.className = 'map-pin pin-temp';
      pinEl.style.background = '#FF2D78';
      pinEl.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-7-5.5-7-11a7 7 0 0 1 14 0c0 5.5-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>';
      pinEl.title = 'Pin colocado';
      pinPlacedMarker = new mapboxgl.Marker({ element: pinEl }).setLngLat([lng, lat]).addTo(map);
    } catch (e) { pinPlacedMarker = null; }
  }
  var card = document.createElement('div');
  card.className = 'map-card pin-placed-card';
  card.id = 'pin-placed-card';
  var icon = document.createElement('span');
  icon.className = 'map-card-icon';
  icon.style.background = '#FF2D78';
  icon.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-7-5.5-7-11a7 7 0 0 1 14 0c0 5.5-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>';
  var body = document.createElement('div');
  body.className = 'map-card-body';
  var title = document.createElement('span');
  title.className = 'map-card-title';
  title.textContent = 'PIN COLOCADO';
  var sub = document.createElement('span');
  sub.className = 'map-card-desc';
  sub.textContent = '¿QUÉ QUIERES HACER?';
  pinPlacedSub = sub; /* 0.15.10: la inversa actualiza este subtítulo con la dirección. */
  var actions = document.createElement('div');
  actions.className = 'map-card-actions';
  var btnMission = document.createElement('button');
  btnMission.type = 'button';
  btnMission.className = 'btn btn-primary';
  btnMission.textContent = 'Agendar Misión';
  btnMission.addEventListener('click', function () {
    var pt = pinPlacedPoint;
    if (!pt) return;
    closePinPlacedCard();
    /* El formulario flotante anclado al punto toma el lugar de la tarjetita. */
    openFormWithPlace(pt.name || null, pt.lat, pt.lng, pt.anchor, !!(pt.reverseApprox || pt.approx));
    /* 0.15.11: si la inversa aún no ha llegado, queda pendiente: cuando
       responda, applyReverseToForm actualiza el campo y el aviso. */
    pendingPinForm = pt;
    /* 0.15.9: si la inversa falló (p. ej. límite de cuenta), el error se
       muestra aquí: el campo lleva las coordenadas (nunca una calle
       equivocada) y el pin quedó donde se puso. */
    if (pt.reverseError) noteInline('note-form', pt.reverseError + '. EL PIN QUEDÓ DONDE LO PUSISTE; LA DIRECCIÓN NO SE PUDO LEER.');
    else if (pt.farName) noteInline('note-form', 'NO HAY DIRECCIÓN CERCA DEL PIN (LA MÁS CERCANA ESTÁ A ~' + Math.round((pt.farKm || 0) * 1000) + ' M: ' + pt.farName + '). EL PIN QUEDÓ DONDE LO PUSISTE; ESCRIBE LA DIRECCIÓN SI LA SABES.');
    else if (pt.reverseApprox) noteInline('note-form', 'UBICACIÓN APROXIMADA (LA DIRECCIÓN MÁS CERCANA ESTÁ LEJOS DEL PIN): REVISA EL PIN EN EL MAPA ANTES DE GUARDAR.');
    else if (pt.approx) noteInline('note-form', 'UBICACIÓN APROXIMADA (CENTRO DE CALLE O LOCALIDAD): REVISA EL PIN EN EL MAPA ANTES DE GUARDAR.');
  });
  var btnHome = document.createElement('button');
  btnHome.type = 'button';
  btnHome.className = 'btn';
  btnHome.textContent = 'Establecer Casa';
  btnHome.addEventListener('click', setHomeFromForm);
  actions.appendChild(btnMission);
  actions.appendChild(btnHome);
  body.appendChild(title);
  body.appendChild(sub);
  body.appendChild(actions);
  card.appendChild(icon);
  card.appendChild(body);
  layer.appendChild(card);
  pinPlacedCard = card;
  /* Anclada sobre el punto, como las fichas de misión (translate(-50%,-100%)
     del .map-card): la coordenada del punto va 14 px bajo la tarjeta. */
  var r = layer.getBoundingClientRect();
  /* 0.15.1: anclada sobre el punto pero limitada al viewport, como las
     fichas de misión (si el punto queda cerca de un borde, la tarjeta
     se recoloca en vez de salirse). */
  clampMapCard(card, anchor.x - r.left, anchor.y - r.top - 14);
  /* Tocar fuera cierra la tarjeta Y elimina el pin temporal (sin botón
     Cancelar). El listener se instala al abrir: el toque que abrió la
     tarjeta ya ocurrió, así que no se auto-descarta. */
  pinPlacedOutsideHandler = function (e) {
    if (pinPlacedCard && pinPlacedCard.contains(e.target)) return;
    closePinPlacedCard();
  };
  document.addEventListener('pointerdown', pinPlacedOutsideHandler, true);
  refreshOverlayState();
}

/* Crear tocando el mapa (0.5.0): mantener presionado 600 ms un punto
   VACÍO del mapa abre la tarjetita PIN COLOCADO (0.15.0; antes abría
   directo el formulario). No se dispara al arrastrar (movimiento > 12 px
   cancela), ni al tocar un pin, un POI, una tarjeta o un control (el
   objetivo del toque lo descarta), ni mientras se navega. */
function attachLongPressCreate() {
  if (!map) return;
  var container = null;
  try { container = map.getContainer(); } catch (e) { container = null; }
  if (!container || container.__longPressAttached) return;
  container.__longPressAttached = true;
  function onEmptyTarget(t) {
    if (!t || !t.closest) return true;
    return !t.closest('.map-pin, .cluster-pin, .cluster-list, .poi-marker, .map-card, .mapboxgl-ctrl, .mapboxgl-popup, button, a, input, select, textarea');
  }
  function cancel() {
    if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = null; }
    longPressStart = null;
  }
  function start(e) {
    if (navActive) return;
    if (!onEmptyTarget(e.target)) return;
    var pt = null;
    if (e.touches && e.touches[0]) pt = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    else if (e.clientX != null) pt = { x: e.clientX, y: e.clientY };
    if (!pt) return;
    longPressStart = pt;
    longPressTimer = setTimeout(function () {
      longPressTimer = null;
      var s = longPressStart;
      longPressStart = null;
      if (!s || !map) return;
      var rect = container.getBoundingClientRect();
      var ll = null;
      try { ll = map.unproject([s.x - rect.left, s.y - rect.top]); } catch (ex) { ll = null; }
      if (!ll) return;
      var lng = ll.lng, lat = ll.lat;
      /* 0.15.0: pin temporal + tarjetita PIN COLOCADO anclada sobre el
         punto (s, coordenadas de cliente); el nombre se resuelve en
         paralelo y se usa si el usuario elige Agendar Misión. */
      showPinPlacedCard({ x: s.x, y: s.y }, lat, lng);
      /* 0.15.11: la inversa se ata a ESTE pin (referencia propia), no al
         pinPlacedPoint global: si el usuario coloca otro pin o toca
         Agendar antes de que responda Mapbox, el resultado no se pierde
         ni contamina el pin nuevo: actualiza la tarjeta si sigue
         abierta, o el formulario si ya se abrió con este pin. */
      var placed = pinPlacedPoint;
      reverseGeocode(lng, lat, function (name, info) {
        if (!placed) return;
        placed.name = name || null;
        /* 0.15.9: si la inversa falló con error HTTP (p. ej. 429), el
           error se guarda para mostrarlo al abrir el formulario, en
           vez de una calle equivocada; si la dirección más cercana
           está lejos del pin, se marca aproximada. */
        placed.reverseError = (info && info.error) ? mapboxErrorText() : null;
        placed.reverseApprox = !!(info && info.approx);
        /* 0.15.11: calle lejana solo como pista (farName/farKm), nunca
           como dirección del pin. */
        placed.farName = (info && info.farName) || null;
        placed.farKm = (info && typeof info.farKm === 'number') ? info.farKm : null;
        if (pinPlacedPoint === placed) updatePinPlacedCardLabel(); /* 0.15.10: la tarjeta muestra la dirección. */
        else if (pendingPinForm === placed) applyReverseToForm(placed);
      });
    }, LONG_PRESS_MS);
  }
  function move(e) {
    if (!longPressStart) return;
    var pt = null;
    if (e.touches && e.touches[0]) pt = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    else if (e.clientX != null) pt = { x: e.clientX, y: e.clientY };
    if (!pt) return;
    if (Math.max(Math.abs(pt.x - longPressStart.x), Math.abs(pt.y - longPressStart.y)) > LONG_PRESS_MOVE_PX) cancel();
  }
  container.addEventListener('touchstart', start, { passive: true });
  container.addEventListener('touchmove', move, { passive: true });
  container.addEventListener('touchend', cancel, { passive: true });
  container.addEventListener('touchcancel', cancel, { passive: true });
  container.addEventListener('mousedown', start);
  container.addEventListener('mousemove', move);
  container.addEventListener('mouseup', cancel);
  container.addEventListener('mouseleave', cancel);
}

/* Lupa de búsqueda (0.5.0): busca un lugar (negocios reales primero,
   geocodificador después, igual que el formulario) y al elegir un
   resultado el mapa vuela hasta él y abre el formulario con el lugar. */
function openPlaceSearch() {
  var p = $('place-search');
  if (!p) return;
  p.hidden = false;
  var input = $('place-search-input');
  if (input) { input.value = ''; input.focus(); }
  var ul = $('place-search-results');
  if (ul) ul.innerHTML = '';
}

function closePlaceSearch() {
  var p = $('place-search');
  if (p) p.hidden = true;
  var ul = $('place-search-results');
  if (ul) ul.innerHTML = '';
}

function placeSearchResultItem(title, sub, onPick) {
  var li = document.createElement('li');
  li.innerHTML = esc(title) + (sub ? '<small>' + esc(sub) + '</small>' : '');
  li.addEventListener('click', onPick);
  return li;
}

/* Vuela hasta un lugar elegido y abre el formulario con él puesto.
 * `approx` (0.15.2): el punto viene del geocodificador v5 y es el
 * centro de una calle o localidad, no el número exacto: se avisa inline
 * en el formulario para que Alex revise el pin antes de guardar. El
 * aviso se pone DESPUÉS de abrir el formulario (openForm limpia
 * note-form al abrir). */
/* 0.15.8: la lupa ya NO abre directo la tarjeta gigante de crear
   misión. Al elegir un resultado, el mapa vuela a sus coordenadas y se
   muestra la tarjeta PIN COLOCADO (la misma que al dejar presionado,
   0.15.0, reutilizada tal cual): el usuario ve dónde cayó el pin y
   confirma si es ahí antes de crear la misión. Desde ahí "Agendar
   Misión" abre el formulario con el lugar prellenado del resultado, o
   "Establecer Casa". Red de seguridad frente a direcciones poco
   confiables: si el pin cae lejos, se ve de inmediato. El nombre viene
   del resultado elegido (no se re-resuelve con la inversa); el aviso de
   aproximado se guarda para mostrarlo al abrir el formulario. */
function flyToPlaceAndCreate(name, lat, lng, approx) {
  closePlaceSearch();
  if (map) {
    try { map.flyTo({ center: [lng, lat], zoom: Math.max(map.getZoom(), 15) }); } catch (e) { /* Sin mapa: seguir. */ }
  }
  /* Ancla = centro del mapa (ahí quedó el lugar tras volar). */
  var anchor = null;
  if (map) {
    try {
      var rect = map.getContainer().getBoundingClientRect();
      anchor = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    } catch (e) { anchor = null; }
  }
  if (!anchor) anchor = { x: (window.innerWidth || 390) / 2, y: (window.innerHeight || 844) / 2 };
  showPinPlacedCard(anchor, lat, lng);
  if (pinPlacedPoint) {
    pinPlacedPoint.name = name || null;
    pinPlacedPoint.approx = !!approx;
  }
}

function onPlaceSearchInput() {
  var q = $('place-search-input').value.trim();
  var ul = $('place-search-results');
  clearTimeout(placeSearchDebounce);
  if (q.length < 3) { ul.innerHTML = ''; return; }
  placeSearchDebounce = setTimeout(function () {
    if ($('place-search').hidden) return; /* Se cerró mientras se esperaba. */
    searchPlaces(q, function (results) {
      ul.innerHTML = '';
      if (!results.length) {
        /* Sin negocios: probar el geocodificador (direcciones de la zona). */
        geocode(q, function (geoResults) {
          ul.innerHTML = '';
          if (!geoResults.length) {
            /* 0.15.8: si Mapbox falló (límite de cuenta, sin acceso), se
               dice claro en vez de un "sin resultados" que esconde la
               causa. */
            var mbErr = mapboxErrorText();
            ul.innerHTML = '<li>' + (mbErr ? esc(mbErr) + '. ' : '') + 'Sin resultados reales a menos de 30 km para "' + esc(q) + '".</li>';
            return;
          }
          geoResults.forEach(function (r) {
            /* 0.15.2: dirección completa + distancia + marca de
               aproximado (el `center` del v5 puede ser el punto medio
               de la calle, no el número exacto). */
            var approx = isApproxGeocodeResult(r);
            var sub = r.name;
            var dist = searchDistanceText(r.lat, r.lng);
            if (dist) sub += ' · ' + dist;
            if (approx) sub += ' · UBICACIÓN APROXIMADA';
            ul.appendChild(placeSearchResultItem(r.short, sub, function () {
              flyToPlaceAndCreate(r.name, r.lat, r.lng, approx);
            }));
          });
        });
        return;
      }
      results.forEach(function (r) {
        /* 0.15.2: dirección completa + distancia (la que devuelve
           Search Box; si no viene, no se inventa). Las coordenadas
           llegan con retrieve, no con el center del geocodificador. */
        var sub = r.address;
        var dist = searchDistanceTextM(r.distanceM);
        if (dist) sub += ' · ' + dist;
        ul.appendChild(placeSearchResultItem(r.name, sub, function () {
          ul.innerHTML = '<li>Ubicando "' + esc(r.name) + '"…</li>';
          retrievePlace(r.mapbox_id, function (place) {
            if (place) flyToPlaceAndCreate(place.name + ', ' + place.address, place.lat, place.lng);
            else { ul.innerHTML = '<li>NO SE PUDO UBICAR "' + esc(r.name) + '". ELIGE OTRO LUGAR.' + (mapboxErrorText() ? ' ' + esc(mapboxErrorText()) + '.' : '') + '</li>'; }
          });
        }));
      });
    });
  }, 350);
}

/* ---------------- Render: lista ---------------- */
function filteredMissions() {
  /* 0.5.0: las misiones de una categoría oculta no aparecen en la lista
     (ni en OCULTAS): ocultar la categoría oculta a todo el grupo. */
  var base = filter === 'todas'
    ? missions.slice()
    : missions.filter(function (m) { return m.type === filter; });
  return base.filter(function (m) { return !isCategoryHidden(m.type); });
}

/* XP ganado por las misiones completadas de la lista (misma cuenta que
   el total: XP de misión + 10 por artículo de botín hecho + 100 de
   bonus al completar una recolección). */
function completedXP(list) {
  var t = 0;
  list.forEach(function (m) {
    if (!m.completed) return;
    t += displayXp(m);
    if (m.items) {
      m.items.forEach(function (it) { if (it.done) t += XP_PER_ITEM; });
      t += XP_SUPER_BONUS;
    }
  });
  return t;
}

/* Distancia desde el usuario a la misión, para la tarjeta horizontal
   (0.1.1, boceto "Misiones activas"): solo si la misión tiene
   coordenadas y hay ubicación GPS guardada; si no, cadena vacía. */
function missionDistanceText(m) {
  if (m.lat == null || m.lng == null || !userLocation) return '';
  var d = distanceKm(userLocation[0], userLocation[1], m.lng, m.lat);
  if (d < 1) return 'A ' + Math.round(d * 1000) + ' M';
  return 'A ' + d.toFixed(1).replace('.', ',') + ' KM';
}

function appendMissionRow(list, m) {
  var row = document.createElement('div');
  row.className = 'mission-row' + (editMode ? ' edit' : '');
  row.setAttribute('data-mission-id', m.id);
  /* 0.4.0 (modo Editar): casilla a la izquierda de la fila; tocar la
     fila marca/desmarca en vez de abrir el detalle. */
  if (editMode) {
    var cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.className = 'mission-check';
    cb.checked = !!editSelected[m.id];
    cb.setAttribute('aria-label', 'Seleccionar ' + m.title);
    cb.addEventListener('click', function (e) { e.stopPropagation(); toggleEditSelection(m.id); });
    row.appendChild(cb);
  }
  var btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'mission-item' + (m.completed ? ' completed' : '') +
    (m.id === selectedId ? ' selected' : '');
  /* Tarjeta horizontal estilo "Misiones activas" (0.1.1, boceto de
     Alex): portada con el color de la categoría y el icono blanco del
     tipo (no hay fotos en las misiones reales), pastilla del tipo en
     su propio slot arriba del título —nunca pegada al título (reporte
     de Alex 8 dic 2026: "SEGUIMIENTO 10PEARLS TRABAJO" se veía
     empalmado)—, título en sus propias líneas, descripción, meta con
     distancia y etiqueta NEW QUEST si es reciente; la recompensa es el
     XP, no $. La duración no existe en los datos de la misión, así
     que no se muestra. */
  var metaParts = [];
  var dist = missionDistanceText(m);
  if (dist) metaParts.push(dist);
  /* 0.10.0: el LÍMITE muestra fecha y hora si la hay; las programadas
     llevan su marca para que se vean en la lista aunque aún no estén
     en el mapa. */
  if (m.due) metaParts.push('LÍMITE ' + missionDueLabel(m));
  var schedRow = missionScheduleState(m);
  if (schedRow === 'far') metaParts.push('PROGRAMADA');
  if (schedRow === 'soon') metaParts.push('BLOQUEADA HASTA SU DÍA');
  if (m.approx) metaParts.push('UBICACIÓN APROXIMADA');
  if (m.place) metaParts.push(m.place);
  if (m.sourceCalendar) metaParts.push(m.sourceCalendar);
  if (m.example) metaParts.push('EJEMPLO');
  if (m.items) {
    var doneCount = m.items.filter(function (it) { return it.done; }).length;
    metaParts.push('BOTÍN ' + doneCount + '/' + m.items.length);
  }
  var meta = metaParts.join(' · ');
  var note = (m.desc || '').trim();
  if (note.length > 80) note = note.slice(0, 77) + '…';
  btn.innerHTML =
    '<span class="mission-cover" style="background:' + categoryColor(m.type) + '">' + categoryIcon(m.type) + '</span>' +
    '<span class="mission-body">' +
      '<span class="mission-type-chip" style="color:' + categoryColor(m.type) + '">' + categoryIcon(m.type) + esc(categoryLabel(m.type)) + '</span>' +
      '<span class="mission-title">' + esc(m.title) + '</span>' +
      (note ? '<span class="mission-desc">' + esc(note) + '</span>' : '') +
      ((meta || isNewMission(m)) ? '<span class="mission-meta">' + esc(meta) +
        (isNewMission(m) ? ' <span class="mission-new">NEW QUEST</span>' : '') +
      '</span>' : '') +
    '</span>' +
    '<span class="mission-xp">+' + displayXp(m) + ' XP</span>';
  btn.addEventListener('click', function () {
    /* 0.4.0: en modo Editar, tocar la fila marca/desmarca. */
    if (editMode) { toggleEditSelection(m.id); return; }
    selectMission(m.id, true, true);
  });
  row.appendChild(btn);
  list.appendChild(row);
}

/* ---------------- Categorías: filtros y edición (0.1.0) ----------------
 * Los filtros son las FILAS de la leyenda (Forma 2, mapa del menú):
 * icono + nombre + conteo de activas. Las filas SON el selector de
 * tipo: tocar una filtra por esa categoría, igual que antes los
 * círculos. Como las filas se recrean al cambiar las categorías, el
 * click se escucha con UN solo listener delegado en el nav. */
function renderFilters() {
  var nav = $('filters');
  if (!nav) return;
  /* Si el filtro activo ya no existe (categoría eliminada u oculta),
     volver a "todas". */
  if (filter !== 'todas' && (!categoryById(filter) || isCategoryHidden(filter))) filter = 'todas';
  nav.innerHTML = '';
  function countActive(catId) {
    var n = 0;
    missions.forEach(function (m) {
      /* 0.4.0: las ocultas no cuentan en la leyenda. 0.5.0: tampoco las
         de una categoría oculta. */
      if (!m.hidden && !m.completed && !isCategoryHidden(m.type) && (catId === 'todas' || m.type === catId)) n++;
    });
    return n;
  }
  function row(catId, iconHtml, name, title) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'legend-row' + (filter === catId ? ' active' : '');
    b.setAttribute('data-filter', catId);
    b.setAttribute('aria-label', title);
    b.title = title;
    var ic = document.createElement('span');
    ic.className = 'legend-row-icon';
    ic.innerHTML = iconHtml;
    var nm = document.createElement('span');
    nm.className = 'legend-row-name';
    nm.textContent = name;
    var ct = document.createElement('span');
    ct.className = 'legend-row-count';
    ct.textContent = String(countActive(catId));
    b.appendChild(ic);
    b.appendChild(nm);
    b.appendChild(ct);
    nav.appendChild(b);
    return b;
  }
  row('todas', ICON_ALL, 'TODAS LAS MISIONES', 'Todas las misiones');
  categories.forEach(function (c) {
    /* 0.5.0: las categorías ocultas no aparecen en la leyenda/filtros. */
    if (c.hidden) return;
    row(c.id, categoryIcon(c.id), c.name.toUpperCase(), 'Misiones de ' + c.name);
  });
  if (!nav._delegated) {
    nav._delegated = true;
    nav.addEventListener('click', function (e) {
      var t = e.target;
      var btn = (t && t.closest) ? t.closest('.legend-row') : null;
      if (!btn || !nav.contains(btn)) return;
      filter = btn.getAttribute('data-filter');
      var btns = nav.querySelectorAll('.legend-row');
      btns.forEach(function (x) { x.classList.toggle('active', x === btn); });
      renderList();
      /* 0.1.1: al cambiar el filtro se redibujan también los pines y
         las tarjetas del mapa, no solo la lista. */
      renderMarkers();
      /* 0.2.0: la leyenda vive en el cajón; al elegir un filtro se
         cierra para ver el mapa filtrado. */
      setLegendOpen(false);
    });
  }
}

/* Mostrar u ocultar el menú (0.15.0): la leyenda es una tarjeta
   flotante sobre el mapa, SIN velo oscuro (no hay drawer-scrim): el
   mapa del fondo sigue visible. Por defecto cerrado. */
function setLegendOpen(open) {
  var legend = $('legend');
  if (!legend) return;
  legend.classList.toggle('open', !!open);
  /* 0.4.0 (bug 0.3.0: #cat-list nacía vacía porque renderCategorySettings
     solo se llamaba desde openSettings(), que no tiene quien la llame):
     al abrir el cajón, la lista de categorías siempre se dibuja, para
     que esté poblada y fresca (p. ej. tras cargar listas de Tasks). */
  /* 0.15.3 (acordeón): al abrir el menú, TODAS las secciones nacen
     contraídas; se puede tener más de una abierta a la vez. */
  if (open) collapseAllLegendSections();
  if (open) renderCategorySettings();
}

/* Acordeón del menú (0.15.3): cada sección se contrae/despliega con su
   encabezado; varias pueden estar abiertas a la vez. */
function collapseAllLegendSections() {
  var heads = document.querySelectorAll('[data-legend-toggle]');
  for (var i = 0; i < heads.length; i++) setLegendSection(heads[i].getAttribute('data-legend-toggle'), false);
}
function setLegendSection(id, open) {
  var sec = document.querySelector('[data-legend-section="' + id + '"]');
  if (!sec) return;
  var body = sec.querySelector('.legend-section-body');
  var head = sec.querySelector('[data-legend-toggle="' + id + '"]');
  if (body) body.hidden = !open;
  if (head) head.setAttribute('aria-expanded', open ? 'true' : 'false');
}
function toggleLegendSection(id) {
  var sec = document.querySelector('[data-legend-section="' + id + '"]');
  if (!sec) return;
  var body = sec.querySelector('.legend-section-body');
  setLegendSection(id, !!(body && body.hidden));
}
/* 0.15.3: el M del rail y el ☰ del teléfono son toggle (antes solo
   abrían); la ✕ sigue cerrando. */
function toggleLegend() {
  var legend = $('legend');
  setLegendOpen(!(legend && legend.classList.contains('open')));
}

/* Vistas de la pantalla principal (0.2.0, render de Alex): mapa a
   pantalla completa, lista, rangos y perfil. Una sola visible a la
   vez; el mapa se repone al volver (resize) porque Mapbox no pinta
   bien un lienzo que estuvo oculto. */
var currentView = 'mapa';
/* Panel derecho contraído (0.15.0, solo ≥ 768 px): la tarjeta flotante
   se oculta y revela el mapa que ya estaba debajo; al reabrir vuelve
   a la misma vista. En teléfono no aplica (la tarjeta inferior se
   cierra volviendo a MAPA). */
var panelCollapsed = false;
function setPanelCollapsed(collapsed) {
  panelCollapsed = !!collapsed;
  var app = $('app');
  if (app) app.classList.toggle('panel-collapsed', panelCollapsed);
  setView(currentView);
}
/* Layout ancho (0.15.0): tablet y escritorio (≥ 768 px) usan el mapa
   a pantalla completa como capa base + panel derecho flotante, en vez
   de la rejilla de 3 columnas de la 0.14.0. Con guarda por si el
   navegador no tiene matchMedia (jsdom viejo): entonces siempre es
   móvil. */
function isWideLayout() {
  try {
    return !!(window.matchMedia && window.matchMedia('(min-width: 768px)').matches);
  } catch (e) { return false; }
}
function setView(name) {
  var views = ['mapa', 'misiones', 'rangos', 'perfil'];
  if (views.indexOf(name) < 0) name = 'mapa';
  currentView = name;
  var app = $('app');
  if (app) app.setAttribute('data-view', name);
  var wide = isWideLayout();
  views.forEach(function (v) {
    var el = $('view-' + v);
    if (!el) return;
    if (wide) {
      /* 0.15.0: el mapa SIEMPRE está visible a pantalla completa; la
         vista elegida flota en la tarjeta derecha (con MAPA, la lista
         de misiones, como en el mockup aprobado). Contraída, la
         tarjeta se oculta y queda solo el mapa. */
      el.hidden = (v !== 'mapa' && (panelCollapsed || (v !== name && !(name === 'mapa' && v === 'misiones'))));
    } else {
      /* 0.15.0: en teléfono el mapa también queda siempre visible
         detrás: la vista elegida es una tarjeta flotante inferior
         sobre él, no una pantalla que lo tape. */
      el.hidden = (v !== name && v !== 'mapa');
    }
  });
  /* Botón post-it para reabrir el panel (0.15.0; icono v4 en la
     0.15.2): solo en ancho y solo con el panel contraído; vuelve a la
     misma vista que estaba abierta. */
  var reopen = $('btn-reopen-panel');
  if (reopen) reopen.hidden = !(panelCollapsed && wide);
  var navMap = { mapa: 'btn-nav-map', misiones: 'btn-nav-missions', rangos: 'btn-nav-rangos', perfil: 'btn-nav-perfil' };
  views.forEach(function (v) {
    var b = $(navMap[v]);
    if (b) b.classList.toggle('active', v === name);
  });
  setLegendOpen(false);
  if (name === 'mapa' && map) {
    try { map.resize(); } catch (e) { /* Sin mapa. */ }
    renderMapCards();
  }
  if (name === 'rangos' || name === 'perfil') renderHUD();
  refreshOverlayState();
}

/* Entradas de importar (0.2.0, corrección de Alex 8 dic 2026): dos
   filas separadas con los nombres exactos "IMPORTAR DESDE GOOGLE
   CALENDAR" e "IMPORTAR DESDE GOOGLE TASKS" (la etiqueta
   "SUGERENCIAS" ya no se usa). Cada una abre SU propio panel; al
   abrirla se marca esa fuente como revisada (apaga su punto rosa). */
function openCalendarImport() {
  markSuggestionsReviewed('cal');
  updateSuggestionBadges();
  importFromCalendar();
}

function openTasksImport() {
  markSuggestionsReviewed('tasks');
  updateSuggestionBadges();
  importFromTasks();
}

/* Puerta de autorización en los paneles de importar (0.6.0, modo
   invitado): sin sesión, el panel explica que hay que autorizar Google
   (solo lectura) y ofrece el inicio de sesión AHÍ, en vez de un aviso
   seco. Al llegar los datos reales, la puerta se esconde y vuelven la
   lista y los botones de agregar. */
function showImportAuthGate(src) {
  var box = src === 'cal' ? $('cal-suggestions') : $('tasks-suggestions');
  var gate = src === 'cal' ? $('cal-auth-gate') : $('tasks-auth-gate');
  var list = src === 'cal' ? $('cal-list') : $('tasks-list');
  if (!box) return;
  if (gate) gate.hidden = false;
  if (list) list.hidden = true;
  var bulk = box.querySelector('.sug-bulk');
  if (bulk) bulk.hidden = true;
  box.hidden = false;
}

function hideImportAuthGate(src) {
  var box = src === 'cal' ? $('cal-suggestions') : $('tasks-suggestions');
  var gate = src === 'cal' ? $('cal-auth-gate') : $('tasks-auth-gate');
  var list = src === 'cal' ? $('cal-list') : $('tasks-list');
  if (gate) gate.hidden = true;
  if (list) list.hidden = false;
  if (box) {
    var bulk = box.querySelector('.sug-bulk');
    if (bulk) bulk.hidden = false;
  }
}

/* Conteo de pendientes por fuente (0.2.0): lo que se puede importar
   todavía (sin duplicados; en el súper, lo que no está en el botín). */
function pendingCalendarCount() {
  var n = 0;
  calSuggestions.forEach(function (ev) {
    if (!missionWithTitleExists(ev.summary || 'Evento sin título')) n++;
  });
  return n;
}

function pendingTasksCount() {
  var n = 0;
  taskSuggestions.forEach(function (entry) {
    var listTitle = entry.list.title || 'Lista sin nombre';
    var shopping = isShoppingList(listTitle);
    entry.tasks.forEach(function (task) {
      var title = (task.title || '').trim();
      if (!title) return;
      if (shopping) {
        var sup = null;
        for (var i = 0; i < missions.length; i++) {
          if (missions[i].title.toLowerCase() === SUPER_TITLE.toLowerCase() && missions[i].items) { sup = missions[i]; break; }
        }
        if (!(sup && sup.items.some(function (it) { return it.name.trim().toLowerCase() === title.toLowerCase(); }))) n++;
      } else if (!missionWithTitleExists(title)) n++;
    });
  });
  return n;
}

function suggestionsReviewed(src) {
  try { return localStorage.getItem('misiones:sug-visto-' + src) === '1'; } catch (e) { return false; }
}

function markSuggestionsReviewed(src) {
  try { localStorage.setItem('misiones:sug-visto-' + src, '1'); } catch (e) { /* Ignorar. */ }
}

/* Insignias de pendientes (0.2.0): una por fuente (calendario y Tasks
   por separado), en el menú y en la leyenda (mismas clases, se
   actualizan todas a la vez). La insignia muestra el conteo y
   desaparece en 0; el punto rosa solo con sesión vigente, pendientes
   y sin revisar esa fuente. */
function updateSuggestionBadges() {
  var cal = pendingCalendarCount();
  var tas = pendingTasksCount();
  var bc = document.querySelectorAll('.sug-badge-cal');
  for (var i = 0; i < bc.length; i++) { bc[i].textContent = String(cal); bc[i].hidden = (cal === 0); }
  var bt = document.querySelectorAll('.sug-badge-tasks');
  for (var j = 0; j < bt.length; j++) { bt[j].textContent = String(tas); bt[j].hidden = (tas === 0); }
  var logged = !!profile && googleTokenValid();
  var dc = document.querySelectorAll('.sug-dot-cal');
  for (var k = 0; k < dc.length; k++) dc[k].hidden = !(logged && cal > 0 && !suggestionsReviewed('cal'));
  var dt = document.querySelectorAll('.sug-dot-tasks');
  for (var m = 0; m < dt.length; m++) dt[m].hidden = !(logged && tas > 0 && !suggestionsReviewed('tasks'));
}

/* Precarga silenciosa de sugerencias (0.2.0): para que las insignias
   de pendientes tengan el conteo real sin abrir el menú. Solo con
   sesión y token vigente; no muestra los paneles. */
function preloadSuggestions() {
  if (!profile || !googleTokenValid()) return;
  fetchCalendarEvents(true);
  fetchTaskLists(true);
}

/* Lista de categorías en la sección CREAR CATEGORÍA del cajón (0.4.0):
   cada fila es un contenedor con el botón principal (tocarlo abre el
   selector de icono, con el cajón abierto) y las flechas ↑/↓ para
   reordenar (sin arrastre: lo más robusto en móvil). Las 4 base también
   se pueden reordenar. Se dibuja en init() y cada vez que se abre el
   cajón (bug 0.3.0: antes solo se llamaba desde openSettings(), que no
   tiene quien la llame, y la lista nacía vacía). */
/* Posición de una categoría entre las visibles (para las flechas
   ↑/↓ de 0.15.4): moveCategory salta las ocultas, así que la primera
   y la última visibles no pueden subir ni bajar. */
function visibleCategoryIds() {
  return categories.filter(function (c) { return !c.hidden; }).map(function (c) { return c.id; });
}
function isFirstVisibleCategory(id) { var v = visibleCategoryIds(); return v.length > 0 && v[0] === id; }
function isLastVisibleCategory(id) { var v = visibleCategoryIds(); return v.length > 0 && v[v.length - 1] === id; }
/* Lista de categorías en la sección EDITAR CATEGORÍA del cajón
   (0.15.3): vista normal con lápiz (nombre), principal (icono),
   paleta (color) y botón de icono; sin flechas, ojo ni ✕ a simple
   vista. En modo REORGANIZAR: flechas ↑/↓ (0.15.4; antes handle de
   arrastre de 3 rayas), checkbox de selección, principal que también
   selecciona, y conteo "N MISIONES" en lugar de paleta/icono. Los
   recuadros de las filas solo existen en modo REORGANIZAR (CSS
   #cat-list.reorg). Las ocultas van en su propia sección OCULTAS, con
   MOSTRAR por fila (para editar una oculta hay que mostrarla
   primero). */
function renderCategorySettings() {
  var list = $('cat-list');
  if (!list) return;
  /* 0.15.4: la clase reorg marca el modo REORGANIZAR: los recuadros
     de las filas (CSS) solo existen con ella; en vista normal la fila
     va limpia. */
  list.classList.toggle('reorg', !!categoryEditMode);
  list.innerHTML = '';
  var hiddenBox = $('cat-hidden');
  var hiddenList = $('cat-hidden-list');
  if (hiddenList) hiddenList.innerHTML = '';
  var hiddenCount = 0;
  categories.forEach(function (c) {
    if (c.hidden) {
      hiddenCount++;
      if (!hiddenList) return;
      var hrow = document.createElement('div');
      hrow.className = 'cat-row';
      hrow.setAttribute('data-category-id', c.id);
      var hmain = document.createElement('div');
      hmain.className = 'cat-row-main';
      hmain.innerHTML = '<span class="cat-row-icon">' + categoryIcon(c.id) + '</span>' +
        '<span class="cat-row-name">' + esc(c.name) + '</span>' +
        '<span class="cat-row-color" style="background:' + esc(c.color) + '"></span>';
      hrow.appendChild(hmain);
      var show = document.createElement('button');
      show.type = 'button';
      show.className = 'btn btn-hidden-show';
      show.textContent = 'MOSTRAR';
      show.setAttribute('aria-label', 'Mostrar ' + c.name);
      show.addEventListener('click', function () { unhideCategory(c.id); });
      hrow.appendChild(show);
      if (!c.base) {
        var hdel = document.createElement('button');
        hdel.type = 'button';
        hdel.className = 'cat-tool-btn cat-del-btn';
        hdel.textContent = '✕';
        hdel.setAttribute('aria-label', 'Eliminar ' + c.name);
        hdel.addEventListener('click', function () { askDeleteCategories([c.id]); });
        hrow.appendChild(hdel);
      }
      hiddenList.appendChild(hrow);
      return;
    }
    var row = document.createElement('div');
    row.className = 'cat-row' + (catSelected[c.id] ? ' selected' : '');
    row.setAttribute('data-category-id', c.id);
    if (categoryEditMode) {
      /* Modo REORGANIZAR: flechas ↑/↓ (0.15.4), checkbox
         (seleccionar), principal (tocar también selecciona) y conteo
         de misiones. */
      /* 0.15.4: flechas ↑/↓ en vez de arrastre (el drag con 3 rayas
         falló en el iPhone real; moveCategory salta las ocultas). */
      var order = document.createElement('div');
      order.className = 'cat-row-order';
      var up = document.createElement('button');
      up.type = 'button';
      up.className = 'cat-order-btn';
      up.textContent = '↑';
      up.setAttribute('aria-label', 'Subir ' + c.name);
      up.title = 'Subir';
      up.disabled = isFirstVisibleCategory(c.id);
      up.addEventListener('click', function () { moveCategory(c.id, -1); });
      var down = document.createElement('button');
      down.type = 'button';
      down.className = 'cat-order-btn';
      down.textContent = '↓';
      down.setAttribute('aria-label', 'Bajar ' + c.name);
      down.title = 'Bajar';
      down.disabled = isLastVisibleCategory(c.id);
      down.addEventListener('click', function () { moveCategory(c.id, 1); });
      order.appendChild(up);
      order.appendChild(down);
      row.appendChild(order);
      var sel = document.createElement('button');
      sel.type = 'button';
      sel.className = 'cat-select' + (catSelected[c.id] ? ' on' : '');
      sel.innerHTML = catSelected[c.id] ? ICON_CHECK : '';
      sel.setAttribute('aria-label', 'Seleccionar ' + c.name);
      sel.setAttribute('aria-pressed', catSelected[c.id] ? 'true' : 'false');
      sel.addEventListener('click', function () { toggleCatSelected(c.id); });
      row.appendChild(sel);
      var main = document.createElement('button');
      main.type = 'button';
      main.className = 'cat-row-main';
      main.innerHTML = '<span class="cat-row-icon">' + categoryIcon(c.id) + '</span>' +
        '<span class="cat-row-name">' + esc(c.name) + '</span>' +
        '<span class="cat-row-color" style="background:' + esc(c.color) + '"></span>';
      main.addEventListener('click', function () { toggleCatSelected(c.id); });
      row.appendChild(main);
      var count = document.createElement('span');
      count.className = 'cat-count';
      var n = missions.filter(function (m) { return m.type === c.id; }).length;
      count.textContent = n + (n === 1 ? ' MISIÓN' : ' MISIONES');
      row.appendChild(count);
    } else {
      /* Vista normal (0.15.4): lápiz (nombre), icono, nombre, punto de
         color, paleta (color), botón de icono — todo sin recuadro. La
         zona central ya no es un botón: picar el nombre no hace nada
         (el icono se cambia con su propio botón). */
      var pencil = document.createElement('button');
      pencil.type = 'button';
      pencil.className = 'cat-tool-btn cat-pencil-btn';
      pencil.innerHTML = ICON_PENCIL;
      pencil.setAttribute('aria-label', 'Cambiar el nombre de ' + c.name);
      pencil.title = 'Cambiar nombre';
      pencil.addEventListener('click', function () { openCategoryEditor(c.id, 'name'); });
      row.appendChild(pencil);
      var main2 = document.createElement('div');
      main2.className = 'cat-row-main';
      main2.innerHTML = '<span class="cat-row-icon">' + categoryIcon(c.id) + '</span>' +
        '<span class="cat-row-name">' + esc(c.name) + '</span>' +
        '<span class="cat-row-color" style="background:' + esc(c.color) + '"></span>';
      row.appendChild(main2);
      var palette = document.createElement('button');
      palette.type = 'button';
      palette.className = 'cat-tool-btn cat-palette-btn';
      palette.innerHTML = ICON_PALETTE;
      palette.setAttribute('aria-label', 'Cambiar el color de ' + c.name);
      palette.title = 'Cambiar color';
      palette.addEventListener('click', function () { openCategoryEditor(c.id, 'color'); });
      row.appendChild(palette);
      var iconBtn = document.createElement('button');
      iconBtn.type = 'button';
      iconBtn.className = 'cat-tool-btn cat-icon-btn';
      iconBtn.innerHTML = ICON_IMAGE;
      iconBtn.setAttribute('aria-label', 'Cambiar el icono de ' + c.name);
      iconBtn.title = 'Cambiar icono';
      iconBtn.addEventListener('click', function () { openIconPicker(c.id); });
      row.appendChild(iconBtn);
    }
    list.appendChild(row);
  });
  if (hiddenBox) hiddenBox.hidden = hiddenCount === 0;
  updateCatReorgButtons();
}

/* Mover una categoría un lugar arriba (dir -1) o abajo (dir +1) y
   guardar el orden: se refleja en leyenda, filtros y formulario. */
function moveCategory(id, dir) {
  var i = -1;
  for (var j = 0; j < categories.length; j++) { if (categories[j].id === id) { i = j; break; } }
  if (i < 0) return;
  /* 0.5.0: saltar las ocultas al mover: subir/bajar mueve entre las
     categorías visibles, no entre huecos invisibles. */
  var k = i + dir;
  while (k >= 0 && k < categories.length && categories[k].hidden) k += dir;
  if (k < 0 || k >= categories.length) return;
  var tmp = categories[i];
  categories[i] = categories[k];
  categories[k] = tmp;
  saveCategories();
  renderCategorySettings();
  renderAll();
}

/* ---------------- Gestión de categorías: ocultar / eliminar (0.5.0) ----------------
 * (8 dic 2026, aclaración de Alex: al pedir "editar misiones para
 * ocultarlas o eliminarlas" se refería a las CATEGORÍAS; la gestión de
 * misiones de la 0.4.0 queda como está y se añade esta.)
 * Control elegido, el más simple sin librerías: un botón de ojo por
 * fila para ocultar/mostrar y una ✕ para eliminar, junto a las flechas
 * ↑/↓ de la 0.4.0. Ocultar quita la categoría de la leyenda/filtros y
 * del selector del formulario, y sus misiones de la lista, el mapa y
 * los conteos (como ocultar una misión, pero a todo el grupo); se
 * restaura desde la sección OCULTAS. Eliminar (con confirmación) mueve
 * sus misiones a Misiones Principales y guarda el slug en eliminadas
 * para que la importación no la recree. Las 4 base NO se pueden
 * eliminar (siempre existen); solo se pueden ocultar. */
var ICON_EYE = ICON_OPEN + '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.8"/>' + ICON_CLOSE;
/* Iconos de línea del editor de categorías (0.15.3): lápiz (nombre),
   paleta de acuarela (color), 3 rayas (arrastrar), check (selección) e
   imagen (cambiar icono). */
var ICON_PENCIL = ICON_OPEN + '<path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1z"/>' + ICON_CLOSE;
var ICON_PALETTE = ICON_OPEN + '<path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-1 1.4-2.4-.6-1.6.5-2.6 2.1-2.6H17a4 4 0 0 0 4-4c0-5-4-9-9-9z"/><circle cx="7.5" cy="11.5" r="1.1" fill="currentColor" stroke="none"/><circle cx="11" cy="7.5" r="1.1" fill="currentColor" stroke="none"/><circle cx="15" cy="9.5" r="1.1" fill="currentColor" stroke="none"/>' + ICON_CLOSE;
var ICON_TRASH = ICON_OPEN + '<path d="M4 7h16"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/><path d="M6 7l1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13"/><path d="M10 11v6M14 11v6"/>' + ICON_CLOSE;
var ICON_CHECK = ICON_OPEN + '<path d="M4 12.5l5 5L20 6.5"/>' + ICON_CLOSE;
var ICON_IMAGE = ICON_OPEN + '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M4 18l5-5 3 3 4-4 4 4"/>' + ICON_CLOSE;
var ICON_EYE_OFF = ICON_OPEN + '<path d="M9.9 4.2A9.5 9.5 0 0 1 12 4c6.5 0 10 8 10 8a17 17 0 0 1-2.2 3.2M6 6.5A16.6 16.6 0 0 0 2 12s3.5 8 10 8c1.4 0 2.7-.4 3.9-1"/><path d="m3 3 18 18"/>' + ICON_CLOSE;

function hideCategory(id) {
  var c = categoryById(id);
  if (!c || c.hidden) return;
  c.hidden = true;
  saveCategories();
  /* Si era el filtro activo, volver a "todas" (la fila ya no existe). */
  if (filter === id) filter = 'todas';
  renderCategorySettings();
  renderAll();

}

function unhideCategory(id) {
  var c = categoryById(id);
  if (!c || !c.hidden) return;
  c.hidden = false;
  saveCategories();
  renderCategorySettings();
  renderAll();

}

/* Aviso de eliminar categoría (0.15.3): el aviso dice que se eliminan
   las misiones asignadas y los botones son CANCELAR (totalmente rosa,
   destacado) y ACEPTAR (solo margen rosa). Las 4 base no se pueden
   eliminar: ELIMINAR queda bloqueado si alguna está seleccionada. */
var catDeletePending = []; /* ids pendientes de confirmar. */
function askDeleteCategories(ids) {
  var list = (ids || []).filter(function (id) { var c = categoryById(id); return c && !c.base; });
  if (!list.length) return;
  catDeletePending = list;
  var names = list.map(function (id) { var c = categoryById(id); return c ? c.name : id; });
  var n = 0;
  list.forEach(function (id) { n += missions.filter(function (m) { return m.type === id; }).length; });
  var txt = $('cat-del-confirm-text');
  if (txt) txt.textContent = '¿ELIMINAR ' + (list.length === 1 ? 'LA CATEGORÍA "' + names[0].toUpperCase() + '"' : list.length + ' CATEGORÍAS') + '? ESTO ELIMINARÁ ' + (n === 0 ? 'NINGUNA MISIÓN ASIGNADA' : (n === 1 ? '1 MISIÓN ASIGNADA' : n + ' MISIONES ASIGNADAS')) + '.';
  var box = $('cat-del-confirm');
  if (box) {
    box.hidden = false;
    if (box.scrollIntoView) { try { box.scrollIntoView({ block: 'nearest' }); } catch (e) { /* Seguir. */ } }
  }
}
function closeCatDelConfirm() {
  catDeletePending = [];
  var box = $('cat-del-confirm');
  if (box) box.hidden = true;
}
function confirmDeleteCategories() {
  var list = catDeletePending.slice();
  closeCatDelConfirm();
  if (!list.length) return;
  list.forEach(function (id) { deleteCategoryNow(id); });
  catSelected = {};
  saveCategories();
  renderCategorySettings();
  renderAll();
}
function deleteCategoryNow(id) {
  var c = categoryById(id);
  if (!c || c.base) return;
  /* 0.15.3: eliminar la categoría ELIMINA sus misiones asignadas (antes
     pasaban a Misiones Principales); el aviso lo dice. El slug se guarda
     en eliminadas para que la importación no la recree. */
  missions = missions.filter(function (m) { return m.type !== id; });
  saveMissions();
  categories = categories.filter(function (x) { return x.id !== id; });
  if (!isCategoryDeleted(id)) { deletedCategories.push(id); saveDeletedCategories(); }
  if (filter === id) filter = 'todas';
}
function deleteCategory(id) {
  /* 0.15.3: siempre con el aviso nuevo (CANCELAR destacado); la
     eliminación borra también sus misiones. */
  askDeleteCategories([id]);
}
/* Categoría para una misión importada (0.5.0): si la categoría de la
   lista de Tasks o del calendario fue eliminada, NO se recrea: la
   misión va a Misiones Principales. */
function categoryIdForImport(name) {
  var id = slugifyCategory(name);
  if (isCategoryDeleted(id)) return 'misiones-principales';
  return ensureCategory(name).id;
}

/* Selector de icono (rejilla de los 20) para una categoría. El cambio
   se guarda y se refleja en filtros, tarjetas, pines y formulario. */
function openIconPicker(catId) {
  var cat = categoryById(catId);
  if (!cat) return;
  iconPickerCatId = catId;
  $('icon-picker-name').textContent = cat.name.toUpperCase();
  var grid = $('icon-grid');
  grid.innerHTML = '';
  CATEGORY_ICON_IDS.forEach(function (iconId) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'icon-pick' + (cat.icon === iconId ? ' active' : '');
    b.setAttribute('aria-label', iconId);
    b.title = iconId;
    b.innerHTML = CATEGORY_ICONS[iconId];
    b.addEventListener('click', function () {
      setCategoryIcon(catId, iconId);
      openIconPicker(catId); /* Re-dibujar con el nuevo activo. */
      renderAll();
    });
    grid.appendChild(b);
  });
  $('icon-picker').hidden = false;
  /* 0.4.0 (bug 0.3.0): el selector vive dentro del cajón con scroll; si
     está bajo el pliegue, bajar hasta él para que quede visible. El
     cajón se queda abierto: nada aquí lo cierra. */
  var picker = $('icon-picker');
  if (picker && picker.scrollIntoView) picker.scrollIntoView({ block: 'nearest' });
}

function addCategoryFromInput() {
  var input = $('cat-new-name');
  var name = (input.value || '').trim();
  if (!name) { noteInline('note-cat', 'ESCRIBE EL NOMBRE DE LA CATEGORÍA'); return; }
  var c = ensureCategory(name);
  /* 0.5.0: recrearla a mano la quita de eliminadas: la importación
     podrá volver a crearla si hace falta. */
  var di = deletedCategories.indexOf(c.id);
  if (di !== -1) { deletedCategories.splice(di, 1); saveDeletedCategories(); }
  input.value = '';
  renderCategorySettings();
  renderAll();

}

function renderList() {
  var list = $('mission-list');
  /* Título del filtro activo sobre las tareas (8 dic 2026, pedido de
     Alex): al tocar un tipo de misión aparece su nombre arriba de la
     lista, con el color del tipo. */
  var titleEl = $('filter-title');
  if (titleEl) {
    titleEl.textContent = filter === 'todas' ? 'TODAS LAS MISIONES' : categoryLabel(filter);
    titleEl.style.color = filter === 'todas' ? '#ffffff' : categoryColor(filter);
  }
  /* Si el panel estaba en línea dentro de la lista, sacarlo antes de
     vaciarla para no destruirlo. OJO: al sacarlo queda DESCONECTADO del
     documento, y getElementById ya no lo encuentra: por eso se pasa la
     referencia local a placePanel en vez de que la vuelva a buscar por
     id (ese era el bug que rompía el panel al tocar la segunda misión:
     placePanel recibía null y selectMission moría con TypeError). */
  var panel = $('mission-panel');
  if (panel.parentNode === list) list.removeChild(panel);
  list.innerHTML = '';
  var shown = filteredMissions();
  $('empty-list').hidden = shown.length !== 0;
  /* 0.4.0: las ocultas no van en activas/completadas; van en su propia
     sección al final, con MOSTRAR para traerlas de vuelta. */
  var visible = shown.filter(function (m) { return !m.hidden; });
  var hiddenMs = shown.filter(function (m) { return !!m.hidden; });
  /* Activas arriba y completadas agrupadas en su propia sección, como
     en el Space personal: no desaparecen, quedan con su XP ganado. */
  var active = visible.filter(function (m) { return !m.completed; });
  var done = visible.filter(function (m) { return m.completed; });
  active.forEach(function (m) { appendMissionRow(list, m); });
  if (done.length) {
    var head = document.createElement('div');
    head.className = 'mission-group-head';
    head.textContent = 'COMPLETADAS · ' + done.length + ' · +' + completedXP(done) + ' XP';
    list.appendChild(head);
    done.forEach(function (m) { appendMissionRow(list, m); });
  }
  if (hiddenMs.length) {
    var hhead = document.createElement('div');
    hhead.className = 'mission-group-head';
    hhead.textContent = 'OCULTAS · ' + hiddenMs.length;
    list.appendChild(hhead);
    hiddenMs.forEach(function (m) { appendHiddenRow(list, m); });
  }
  placePanel(panel);
  updatePanelScrollLock(); /* 0.9.0: el bloqueo del fondo sigue al panel. */
}

/* ---------------- Modo Editar (0.4.0) ----------------
 * Selección múltiple en la vista MISIÓNES para OCULTAR o ELIMINAR en
 * lote. Entrar al modo cierra el panel de detalle y limpia la
 * selección; salir no cambia nada. */
var editMode = false;
var editSelected = {}; /* id → true */
function setEditMode(on) {
  editMode = !!on;
  editSelected = {};
  var btn = $('btn-edit-mode');
  if (btn) btn.textContent = editMode ? '✕ CANCELAR' : 'EDITAR';
  var bar = $('edit-bar');
  if (bar) bar.hidden = !editMode;
  if (editMode) {
    var panel = $('mission-panel');
    if (panel) panel.hidden = true;
    selectedId = null;
  }
  updateEditBar();
  renderList();
}
function toggleEditSelection(id) {
  if (editSelected[id]) delete editSelected[id]; else editSelected[id] = true;
  updateEditBar();
  renderList();
}
function editSelectedMissions() {
  var out = [];
  for (var i = 0; i < missions.length; i++) {
    if (editSelected[missions[i].id]) out.push(missions[i]);
  }
  return out;
}
function updateEditBar() {
  var n = editSelectedMissions().length;
  var c = $('edit-count');
  if (c) c.textContent = n + (n === 1 ? ' SELECCIONADA' : ' SELECCIONADAS');
  var hb = $('btn-edit-hide');
  if (hb) hb.disabled = n === 0;
  var db = $('btn-edit-delete');
  if (db) db.disabled = n === 0;
}
function hideSelectedMissions() {
  var sel = editSelectedMissions();
  if (!sel.length) return;
  sel.forEach(function (m) { m.hidden = true; });
  saveMissions();
  setEditMode(false);
  renderAll();

}
function deleteSelectedMissions() {
  var sel = editSelectedMissions();
  if (!sel.length) return;
  if (!window.confirm('¿Eliminar ' + sel.length + (sel.length === 1 ? ' misión?' : ' misiones?') + ' No se podrán recuperar desde la app.')) return;
  /* 0.4.0: los títulos quedan descartados para que la importación no
     los vuelva a ofrecer. */
  sel.forEach(function (m) { dismissTitle(m.title); });
  missions = missions.filter(function (m) { return !editSelected[m.id]; });
  saveMissions();
  var panel = $('mission-panel');
  if (panel) panel.hidden = true;
  selectedId = null;
  setEditMode(false);
  renderAll();

}

/* Fila de misión oculta (sección OCULTAS): título + pastilla del tipo
   + botón MOSTRAR para traerla de vuelta. */
function appendHiddenRow(list, m) {
  var row = document.createElement('div');
  row.className = 'mission-row hidden-row';
  row.setAttribute('data-mission-id', m.id);
  var item = document.createElement('div');
  item.className = 'hidden-item';
  item.innerHTML =
    '<span class="mission-cover" style="background:' + categoryColor(m.type) + '">' + categoryIcon(m.type) + '</span>' +
    '<span class="hidden-title">' + esc(m.title) + '</span>' +
    '<span class="mission-type-chip" style="color:' + categoryColor(m.type) + '">' + esc(categoryLabel(m.type)) + '</span>';
  var show = document.createElement('button');
  show.type = 'button';
  show.className = 'btn btn-hidden-show';
  show.textContent = 'MOSTRAR';
  show.addEventListener('click', function () { unhideMission(m); });
  item.appendChild(show);
  row.appendChild(item);
  list.appendChild(row);
}
function unhideMission(m) {
  m.hidden = false;
  saveMissions();
  renderAll();

}

/* Bloqueo del scroll de fondo (0.9.0): con el panel de misión abierto,
   la lista de atrás no debe moverse con el gesto; solo el contenido del
   panel hace scroll dentro del panel. El panel es una hoja fija hija de
   #app, hermana de la lista (.view-scroll): sin este bloqueo, un gesto
   sobre el panel —sobre todo cuando su contenido cabe y no tiene scroll
   propio, como la misión del predial de Alex— termina moviendo la lista
   de atrás en iOS Safari, y el usuario no puede llegar al contenido del
   panel. Se sincroniza en renderList(), por donde pasan todas las
   aperturas y cierres del panel (selectMission, ✕, borrar, salir de
   sesión, modo Editar). */
function updatePanelScrollLock() {
  var app = $('app');
  var panel = $('mission-panel');
  if (!app || !panel) return;
  app.classList.toggle('panel-open', !panel.hidden);
}

/* Coloca el panel de detalle (0.2.0): el panel ya no se mueve dentro
   de la lista; es una hoja fija sobre la vista actual, así que aquí
   solo se asegura de que siga siendo hijo directo del #app (si quedó
   dentro de la lista por un DOM viejo en caliente, se saca). */
function placePanel(panelNode) {
  var panel = panelNode || $('mission-panel');
  if (!panel) return;
  panel.classList.remove('inline');
  var app = $('app');
  if (app && panel.parentNode !== app) app.appendChild(panel);
}

/* Lleva la fila de la misión seleccionada arriba de la lista (0.2.0):
   la página ya no hace scroll (vistas fijas); solo se sube la fila
   para que la hoja de detalle no la tape. Sin fila visible
   (selección desde el mapa), no se hace nada. */
function scrollSelectedRowIntoView() {
  if (currentView !== 'misiones') return;
  var row = $('mission-list').querySelector('[data-mission-id="' + selectedId + '"]');
  if (row) row.scrollIntoView({ behavior: 'auto', block: 'start' });
}

/* ---------------- Render: panel ----------------
 * El panel es una hoja fija sobre la vista actual (placePanel lo deja
 * como hijo directo de #app, con clase .sheet): NO se inserta en línea
 * bajo la fila (el comentario viejo que decía eso era incorrecto; en la
 * 0.9.0 se corrige). El detalle se abre con todos sus botones arriba
 * (las acciones están al inicio del panel, antes del botín y las
 * sugerencias). El scroll es instantáneo a la fila, DESPUÉS de rellenar
 * el contenido y re-renderizar la lista: antes se hacía scroll antes de
 * rellenar y el layout cambiaba después, por eso la vista terminaba
 * abajo de la página. Los re-renderizados internos (marcar botín,
 * completar) NO hacen scroll. Con el panel abierto, updatePanelScrollLock
 * (0.9.0, en renderList) bloquea el scroll de la lista de atrás: solo el
 * contenido del panel hace scroll dentro del panel. */
function selectMission(id, centerMap, scrollToPanel) {
  selectedId = id;
  var m = getMission(id);
  if (!m) { $('mission-panel').hidden = true; renderList(); refreshOverlayState(); return; }
  $('mission-panel').hidden = false;
  $('map-apps').hidden = true;
  $('panel-title').textContent = m.title;
  /* Ficha (0.1.1, estética unificada): el tipo va en la meta, en su
     propia línea bajo el título —nunca pegado a él—; el XP lleva el +
     como en la lista y en la tarjeta del mapa; la distancia aparece
     cuando la misión tiene coordenadas y hay GPS. Sin emoji. */
  var dist = missionDistanceText(m);
  /* 0.10.0: la meta muestra fecha y hora del LÍMITE; si la misión está
     programada y aún no es su día, lo dice en la meta. */
  var schedPanel = missionScheduleState(m);
  var meta = categoryLabel(m.type) + ' · +' + displayXp(m) + ' XP' +
    (dist ? ' · ' + dist : '') +
    (m.due ? ' · LÍMITE ' + missionDueLabel(m) : '') + (m.completed ? ' · COMPLETADA' : '') +
    ((schedPanel === 'soon' || schedPanel === 'far') ? ' · BLOQUEADA HASTA SU DÍA' : '') +
    (m.approx ? ' · UBICACIÓN APROXIMADA' : '');
  $('panel-meta').textContent = meta;
  var pd = $('panel-desc');
  if (m.desc) { pd.textContent = m.desc; pd.hidden = false; } else { pd.hidden = true; }
  $('panel-place').textContent = m.place ? m.place : 'Sin lugar asignado.';
  /* 0.10.0: una misión programada no se puede completar antes de su
     día: el botón lo dice claro y queda deshabilitado (no un botón que
     falla en silencio). El guardia de completeMission() cubre además
     la ficha del pin y cualquier otra vía. 0.15.10: igual a más de
     2 días (antes 'far' sí se podía completar desde el panel). */
  if (schedPanel === 'soon' || schedPanel === 'far') {
    $('btn-complete').disabled = true;
    $('btn-complete').textContent = 'BLOQUEADA HASTA EL ' + m.due;
  } else {
    $('btn-complete').disabled = false;
    $('btn-complete').textContent = m.completed ? 'MISIÓN COMPLETADA' : 'COMPLETAR MISIÓN · +' + displayXp(m) + ' XP';
  }
  renderLoot(m);
  renderPlaceSuggestions(m);
  renderPhotoSection(m); /* 0.12.0: foto de la actividad en encargos/retos completados. */
  renderList();
  if (scrollToPanel) scrollSelectedRowIntoView();
  if (centerMap && map && m.lat != null && m.lng != null) {
    map.flyTo({ center: [m.lng, m.lat], zoom: 14 });
  }
  refreshOverlayState(); /* 0.15.2: con el detalle abierto la píldora de
    encargos se esconde (en teléfono tapaba los botones del panel). */
  /* 0.15.15: la seleccionada manda en la anti-colisión y va completa
     aunque el zoom sea de etiqueta; re-renderizar para que se vea ya. */
  try { renderMapCards(); } catch (e) { /* Sin mapa: seguir. */ }
}

function renderLoot(m) {
  var box = $('panel-loot');
  if (!m.items) { box.hidden = true; return; }
  box.hidden = false;
  var doneCount = m.items.filter(function (it) { return it.done; }).length;
  $('loot-count').textContent = 'BOTÍN ' + doneCount + '/' + m.items.length;
  $('loot-fill').style.width = (m.items.length ? (doneCount / m.items.length * 100) : 0) + '%';
  var ul = $('loot-list');
  ul.innerHTML = '';
  m.items.forEach(function (item, idx) {
    var li = document.createElement('li');
    li.className = 'loot-item' + (item.done ? ' checked' : '');
    var cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = !!item.done;
    cb.setAttribute('aria-label', item.name);
    cb.addEventListener('change', function () { toggleLootItem(m, idx); });
    var span = document.createElement('span');
    span.textContent = item.name;
    var xp = document.createElement('span');
    xp.className = 'loot-xp';
    xp.textContent = item.done ? '+10 XP' : '+10 XP';
    var del = document.createElement('button');
    del.type = 'button';
    del.className = 'loot-del';
    del.textContent = '✕';
    del.setAttribute('aria-label', 'Quitar ' + item.name);
    del.addEventListener('click', function () { removeLootItem(m, idx); });
    li.appendChild(cb);
    li.appendChild(span);
    li.appendChild(xp);
    li.appendChild(del);
    ul.appendChild(li);
  });
}

/* Sugerencias de lugar reales según la misión (solo negocios de la API).
 * Verificado: "papelería" sugiere papelerías reales de Tampico
 * (20 de Noviembre 502; Cap. Emilio Carranza 906) y "supermercado"
 * un súper real (Av. Universidad 402, Tampico). */
var placeSuggestCache = {}; /* 0.15.13: query+zona -> resultados, para no re-quemar suggest al reabrir el detalle. */
function renderPlaceSuggestions(m) {
  var box = $('panel-suggest');
  var hay = /regal|envolver|papeler/i.test(m.title + ' ' + (m.place || ''));
  var esSuper = /s[uú]per|compra/i.test(m.title) || m.type === 'lista-de-compras';
  var query = null;
  if (hay) query = 'papelería';
  else if (esSuper) query = 'supermercado';
  if (!query) { box.hidden = true; return; }
  box.hidden = false;
  var ul = $('suggest-list');
  ul.innerHTML = '<li>Buscando lugares reales cerca de ti (30 km)…</li>';
  /* 0.15.13: esta sugerencia se dispara sola al abrir el detalle y se
     re-disparaba en cada render; se cachea por consulta y zona
     redondeada (~3 km) durante la sesión de la app. El retrieve sigue
     siendo solo al tocar USAR ESTE LUGAR. */
  var c0 = searchCenter();
  var cacheKey = query + '@' + Math.round(c0[0] * 30) + ',' + Math.round(c0[1] * 30);
  var renderResults = function (results) {
    ul.innerHTML = '';
    if (!results.length) {
      ul.innerHTML = '<li>No se encontraron lugares reales a menos de 30 km para esta búsqueda.</li>';
      return;
    }
    results.forEach(function (r) {
      var li = document.createElement('li');
      var span = document.createElement('span');
      /* 0.15.2: nombre + dirección completa + distancia (la que devuelve
         Search Box; sin ella no se inventa). */
      var dist = searchDistanceTextM(r.distanceM);
      span.textContent = r.name + ' · ' + r.address + (dist ? ' · ' + dist : '');
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn';
      btn.textContent = 'USAR ESTE LUGAR';
      btn.addEventListener('click', function () {
        btn.disabled = true;
        btn.textContent = 'BUSCANDO…';
        retrievePlace(r.mapbox_id, function (place) {
          if (!place) {
            noteInline('note-panel', 'NO SE PUDO UBICAR "' + r.name + '". ELIGE OTRO LUGAR.');
            btn.disabled = false;
            btn.textContent = 'USAR ESTE LUGAR';
            return;
          }
          m.place = place.name + ', ' + place.address;
          m.lat = place.lat;
          m.lng = place.lng;
          saveMissions();
          renderAll();
          selectMission(m.id, true, true);
        });
      });
      li.appendChild(span);
      li.appendChild(btn);
      ul.appendChild(li);
    });
  };
  if (placeSuggestCache[cacheKey]) { renderResults(placeSuggestCache[cacheKey]); return; }
  searchPlaces(query, function (results) {
    placeSuggestCache[cacheKey] = results;
    renderResults(results);
  });
}

/* ---------------- Botín del súper ---------------- */
function toggleLootItem(m, idx) {
  var item = m.items[idx];
  item.done = !item.done;
  if (item.done) {

    var doneCount = m.items.filter(function (it) { return it.done; }).length;
    if (doneCount === m.items.length && !m.completed) {
      m.completed = true;
      awardCompletionXp(m); /* 0.15.1: el XP cobrado depende de la verificación. */
      saveMissions();
      renderAll();
      selectMission(m.id, false);

      return;
    }
  }
  saveMissions();
  renderAll();
  selectMission(m.id, false);
}

function removeLootItem(m, idx) {
  m.items.splice(idx, 1);
  saveMissions();
  renderAll();
  selectMission(m.id, false);
}

function addLootItem(m, name) {
  var n = (name || '').trim();
  if (!n) return;
  m.items.push({ name: n, done: false });
  saveMissions();
  renderAll();
  selectMission(m.id, false);
}

/* ---------------- Completar / reabrir / borrar ---------------- */
/* Reabrir (0.8.0; 9 dic 2026, pedido de Alex: una completada no se
   podía devolver a pendiente; corrección ~01:24: sin botón REABRIR
   aparte, el propio botón rosa MISIÓN COMPLETADA del detalle es el
   interruptor, al tocarlo reabre): la misión vuelve a activa,
   recupera su pin y su tarjeta en el mapa, vuelve al grupo de
   activas y los conteos se actualizan. El XP no se guarda aparte:
   totalXP() se deriva en vivo de las completadas, así que al reabrir
   el XP de esa misión se resta solo y no se puede farmear (al volver
   a completar suma lo mismo una sola vez). Para el súper funciona
   igual: sus artículos quedan como estaban y el bonus vuelve al
   completarlo. */
function reopenMission(m) {
  if (!m.completed) return;
  m.completed = false;
  m.xpAwarded = null; /* 0.15.1: al re-completar se vuelve a cobrar. */
  m.verified = false;
  saveMissions();
  renderAll();
  selectMission(m.id, false);

}

function completeMission(m) {
  if (m.completed) return;
  /* 0.10.0: una misión programada no se puede completar antes de su
     día. Aviso claro con el motivo, nunca en silencio: el botón del
     detalle ya está deshabilitado, pero la ficha del pin y cualquier
     otra vía pasan por aquí. 0.15.10: igual a más de 2 días. */
  if (missionScheduleState(m) === 'soon' || missionScheduleState(m) === 'far') {
    noteInline('note-panel', 'ESTA MISIÓN ESTÁ BLOQUEADA HASTA SU DÍA: ' + missionDueLabel(m));

    return;
  }
  if (m.items) {
    var pending = m.items.filter(function (it) { return !it.done; }).length;
    if (pending > 0) {
      noteInline('note-panel', 'AÚN FALTAN ' + pending + ' ARTÍCULOS DEL BOTÍN. MÁRCALOS TODOS PARA COMPLETAR LA MISIÓN.');

      return;
    }
  }
  m.completed = true;
  awardCompletionXp(m); /* 0.15.1: el XP cobrado depende de la verificación. */
  saveMissions();
  if (m.catalogRef) onErrandComplete(m); /* 0.12.0: gancho de dinero para la 0.13.0. */
  economyOnMissionComplete(m); /* 0.13.0: racha, boost de XP y logros. */
  renderAll();
  selectMission(m.id, false);

}

function deleteMission(m) {
  if (!window.confirm('¿Borrar la misión "' + m.title + '"?')) return;
  removeMissionPhoto(m); /* 0.12.0: la foto vive en su propia clave; se borra con la misión. */
  /* 0.4.0: el título queda descartado para que la importación no lo
     vuelva a ofrecer. */
  dismissTitle(m.title);
  missions = missions.filter(function (x) { return x.id !== m.id; });
  saveMissions();
  selectedId = null;
  $('mission-panel').hidden = true;
  renderAll();
}

/* ---------------- Estilo del mapa ----------------
 * Selector oscuro / calles / satélite (8 dic 2026, pedido de Alex).
 * El estilo elegido se guarda en el navegador y se recuerda al reabrir;
 * si aún no hay mapa (sin llave), se aplica al crearlo. */
function getMapStyle() {
  var id = '';
  try { id = localStorage.getItem(MAP_STYLE_STORAGE) || ''; } catch (e) { id = ''; }
  for (var i = 0; i < MAP_STYLES.length; i++) {
    if (MAP_STYLES[i].id === id) return MAP_STYLES[i];
  }
  return MAP_STYLES[0]; /* Oscuro por defecto. */
}

function renderMapStyleButtons() {
  var current = getMapStyle().id;
  var btns = document.querySelectorAll('#map-style .map-style-btn');
  for (var i = 0; i < btns.length; i++) {
    btns[i].classList.toggle('active', btns[i].getAttribute('data-style') === current);
  }
}

function setMapStyle(id) {
  var style = null;
  for (var i = 0; i < MAP_STYLES.length; i++) {
    if (MAP_STYLES[i].id === id) style = MAP_STYLES[i];
  }
  if (!style) return;
  try { localStorage.setItem(MAP_STYLE_STORAGE, style.id); } catch (e) { /* Ignorar. */ }
  renderMapStyleButtons();
  /* 0.0.21: empieza una carga de estilo nueva: no disparar ráfagas de
     API hasta que asiente, y el reintento de un 429 anterior ya no
     aplica a esta selección. */
  styleLoading = true;
  styleLoadedFlag = false;
  cancelStyleRetry();
  styleRetryDone = false;
  var rb = $('btn-retry-style');
  if (rb) rb.hidden = true;
  if (map) map.setStyle(style.url); /* El 'style.load' repone pins y ruta. */
}

/* ---------------- Mapa Mapbox ---------------- */
function initMap() {
  if (!getMapboxKey()) {
    renderKeyState(); /* Sin llave: se muestra el aviso sobre el mapa. */
    return;
  }
  if (map) return; /* Ya inicializado. */
  if (typeof mapboxgl === 'undefined') {
    noteMap('NO SE PUDO CARGAR MAPBOX (SIN CONEXIÓN O CDN BLOQUEADO). TUS MISIONES GUARDADAS SIGUEN DISPONIBLES.', false);
    $('map-offline').hidden = false;
    return;
  }
  mapboxgl.accessToken = getMapboxKey();
  geoControl = null; /* 0.0.20: el mapa se recrea (p. ej. al cambiar la llave): el botón GPS es nuevo. */
  gpsButtonFixed = false;
  poiTapDelegated = false; /* 0.0.21: la delegación de toques en POIs también es nueva con el mapa. */
  styleLoading = true; /* 0.0.21: el estilo empieza cargando; las ráfagas de API esperan. */
  styleLoadedFlag = false;
  map = new mapboxgl.Map({
    container: 'map',
    style: getMapStyle().url,
    center: MAP_CENTER,
    zoom: 12
  });
  /* Controles del mapa (0.2.0, render): zoom arriba a la derecha y
     brújula abajo a la izquierda, como dos controles separados (el
     render los muestra separados, no en un solo bloque). */
  map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-right');
  map.addControl(new mapboxgl.NavigationControl({ showZoom: false }), 'bottom-left');
  var geo = new mapboxgl.GeolocateControl({
    /* Ubicación precisa: sin enableHighAccuracy el navegador (sobre todo
       Safari en iPhone con "Ubicación precisa" desactivada) devuelve una
       posición aproximada de varios kilómetros, con el círculo enorme
       centrado en la ciudad cercana (Altamira). La ubicación que se
       muestra es siempre la que devuelve el navegador: nunca se inventa
       ni se corrige a mano. */
    positionOptions: { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 },
    trackUserLocation: true,
    showUserHeading: true
  });
  map.addControl(geo);
  geoControl = geo; /* 0.0.20: referencia para re-encender el seguimiento si el toque lo apagó. */
  attachGpsButtonFix(); /* 0.0.20: el botón GPS debe centrar siempre al tocarlo (ver abajo). */
  attachPoiTapDelegation(); /* 0.0.21: toques en marcadores POI por delegación en el contenedor. */
  attachLongPressCreate(); /* 0.5.0: mantener presionado un punto vacío crea una misión ahí. */
  geo.on('geolocate', function (e) {
    /* Misma entrada que la petición directa de init() (0.0.18): al
       llegar el GPS se vuelve a pedir los POIs alrededor del usuario. */
    if (e && e.coords) onUserLocation(e.coords.longitude, e.coords.latitude, e.coords.accuracy, e.coords.speed);
  });
  geo.on('error', function () {
    /* Sin GPS: los POIs usan el centro visible del mapa. */
  });
  map.on('load', function () {
    /* 0.0.21: el estilo inicial ya cargó; las ráfagas de API pueden correr. */
    styleLoading = false;
    styleLoadedFlag = true;
    poiFetchPending = false; /* La carga de abajo ya pide los POIs. */
    cancelStyleRetry();
    styleRetryDone = false;
    var rb0 = $('btn-retry-style');
    if (rb0) rb0.hidden = true;
    renderMarkers();
    renderPoiToggles();
    fetchPois(true);
    renderPlaceLayer(); /* 0.11.0: capa del catálogo al cargar el mapa. */
    /* Al mover el mapa más de 3 km, recargar los POIs de la zona nueva. */
    map.on('moveend', function () { fetchPois(false); renderPlaceLayer(); });
    /* Misiones con lugar pero sin coordenadas (p. ej. la geocodificación
       falló cuando se guardaron): intentar ubicarlas ahora que hay mapa
       y llave, en secuencia para no saturar la API, para que también
       tengan su pin y su tarjeta. */
    regeocodeMissingCoords();
    /* Intentar ubicación en vivo al cargar (pide permiso al usuario). */
    try { geo.trigger(); } catch (e) { /* Sin permiso: se sigue sin ubicación. */ }
    attachGpsButtonFix(); /* 0.0.20: el botón ya existe tras el permiso; por si no existía al crear el mapa. */
    setTimeout(attachGpsButtonFix, 1000); /* 0.0.20: respaldo por si el permiso tardó en resolverse. */
  });
  map.on('style.load', function () {
    /* Cambiar de estilo borra las capas y fuentes propias (la ruta
       dibujada) y puede dejar los marcadores desincronizados: reponer
       todo. Los controles (navegación, GPS) y los popups sobreviven
       porque son DOM, no capas del estilo. */
    /* 0.0.21: el estilo nuevo ya cargó; lo que quedó en espera mientras
       cargaba se vacía con debounce (no junto a la ráfaga de mosaicos). */
    styleLoading = false;
    styleLoadedFlag = true;
    cancelStyleRetry();
    styleRetryDone = false;
    var rb1 = $('btn-retry-style');
    if (rb1) rb1.hidden = true;
    renderMarkers();
    if (currentRouteGeometry) drawRoute(currentRouteGeometry);
    renderPlaceLayer(); /* 0.11.0: el cambio de estilo borra la fuente del catálogo: reponerla. */
    schedulePoiFlush();
  });
  /* Red de seguridad (0.0.17): si el 'load' inicial no se dispara (p. ej.
     la carga del estilo falló con 429 y el mapa quedó sin pines ni
     tarjetas), reponerlos cuando el mapa quede inactivo. Sin esto, las
     tarjetas solo aparecían al cambiar de estilo. */
  map.once('idle', function () { if (!markersRendered) renderMarkers(); });
  /* Las tarjetas sobre el mapa se reposicionan al mover el mapa (0.0.17:
     al terminar de mover o de cambiar el zoom se vuelven a crear, para
     que aparezcan las que entran en vista y desaparezcan las que salen). */
  ['move', 'zoom', 'rotate', 'resize'].forEach(function (ev) {
    map.on(ev, positionMapCards);
  });
  /* 0.15.4: el vuelo de la app terminó (ver cameraFlying): las fichas
     ya pueden cerrarse si su pin quedó fuera de la pantalla. Se registra
     ANTES del moveend de renderMapCards para que el re-posicionado de
     ese mismo moveend ya vea la bandera limpia. */
  map.on('moveend', function () {
    if (cameraFlying) { cameraFlying = false; positionMapCards(); }
  });
  map.on('moveend', renderMapCards);
  map.on('zoomend', renderMapCards);
  map.on('moveend', renderPlaceLayer); /* 0.11.0: al mover, solo quedan los lugares del área visible. */
  map.on('zoomend', renderPlaceLayer);
  /* Reposicionar al cambiar el tamaño del contenedor del mapa (0.0.17):
     el evento 'resize' de Mapbox solo se dispara con map.resize(), que no
     corre cuando el contenedor cambia de tamaño por el layout (p. ej. la
     barra del navegador en el móvil). */
  if (typeof ResizeObserver !== 'undefined') {
    var mapEl = $('map');
    if (mapEl) {
      /* 0.0.21: en el móvil la barra del navegador al aparecer/desaparecer
         cambia el alto del contenedor y cada cambio llamaba a map.resize(),
         que puede pedir mosaicos nuevos en bucle (sospecha del 429 de
         satélite). Solo redimensionar si el tamaño cambió de verdad
         (>1 px) y con debounce de 150 ms. */
      var mapSizeObserver = new ResizeObserver(function () {
        var w = mapEl.clientWidth, h = mapEl.clientHeight;
        if (mapSizeLast && Math.abs(w - mapSizeLast.w) <= 1 && Math.abs(h - mapSizeLast.h) <= 1) return;
        mapSizeLast = { w: w, h: h };
        if (mapResizeTimer) clearTimeout(mapResizeTimer);
        mapResizeTimer = setTimeout(function () {
          mapResizeTimer = null;
          try { map.resize(); } catch (e) { /* Sin mapa: seguir. */ }
          positionMapCards();
        }, 150);
      });
      /* El tamaño inicial es la referencia, no un cambio: sin esto, la
         primera notificación del observador (que llega con el tamaño
         inicial) pediría un map.resize() innecesario al arrancar. */
      mapSizeLast = { w: mapEl.clientWidth, h: mapEl.clientHeight };
      mapSizeObserver.observe(mapEl);
    }
  }
  map.on('error', function (e) {
    /* Mostrar el error real, no el aviso genérico (0.0.16): el aviso viejo
       culpaba a la llave aunque funcionara (p. ej. al pasar a SATÉLITE
       fallaba la carga del estilo o de un mosaico, no la llave). */
    var err = (e && e.error) || {};
    try { console.error('[mapa] error de Mapbox:', e); } catch (ex) { /* Sin consola: seguir. */ }
    var status = parseInt(err.status != null ? err.status : (err.error && err.error.status), 10);
    if (isNaN(status)) status = null;
    var msg = (typeof err.message === 'string' ? err.message : '').trim();
    if (msg.length > 120) msg = msg.slice(0, 120) + '…';
    /* 0.0.21: guardar el último error para el diagnóstico GPS y liberar
       la espera de estilo (si el estilo falla, lo en espera no debe
       quedarse atascado; se vacía con debounce). */
    lastMapError = { status: status, message: msg };
    styleLoading = false;
    schedulePoiFlush();
    var detail = msg ? ' ' + msg.toUpperCase() : '';
    if (status === 429) {
      /* Límite de velocidad por minuto de Mapbox (8 dic 2026, reporte de
         Alex; el contador se reinicia cada 60 s): no es la llave ni el
         plan mensual. El satélite lo dispara solo: su estilo pide foto
         raster + calles vectoriales a la vez, el doble de mosaicos en
         una ráfaga (Alex esperó un minuto, cambió a satélite una sola
         vez y volvió a dar 429). Un solo reintento automático del estilo
         tras ~60 s si el estilo no llegó a cargar; si solo fallan
         mosaicos, el reintento es manual con el botón. */
      if (getMapStyle().id === 'satellite') {
        noteMap('ERROR DEL MAPA (429) EN SATÉLITE: EL ESTILO SATÉLITE PIDE EL DOBLE DE IMÁGENES (FOTO + CALLES) Y SE ALCANZÓ EL LÍMITE POR MINUTO. SE REINTENTARÁ SOLO EN ~60 S, O TOCA REINTENTAR. NO ES TU LLAVE NI TU PLAN.', true);
      } else {
        noteMap('ERROR DEL MAPA (429): DEMASIADAS PETICIONES POR MINUTO. SE REINTENTARÁ SOLO EN ~60 S, O TOCA REINTENTAR. NO ES TU LLAVE NI TU PLAN.', true);
      }
      var rb2 = $('btn-retry-style');
      if (rb2) rb2.hidden = false;
      if (!styleLoadedFlag) scheduleStyleRetry();
    } else if (status === 401 || status === 403) {
      noteMap('ERROR DEL MAPA (' + status + '): MAPBOX RECHAZÓ TU LLAVE. REVÍSALA EN API KEY.' + detail, false);
    } else if (status) {
      noteMap('ERROR DEL MAPA (' + status + '): NO SE PUDO CARGAR EL ESTILO O UN MOSAICO.' + detail, false);
    } else if (msg) {
      noteMap('ERROR DEL MAPA: ' + msg.toUpperCase(), false);
    } else {
      noteMap('EL MAPA DE MAPBOX DIO UN ERROR SIN DETALLE. PRUEBA RECARGAR LA PÁGINA.', false);
    }
  });
}

function renderMarkers() {
  if (!map) return;
  Object.keys(markers).forEach(function (id) {
    if (markers[id]) markers[id].remove();
  });
  markers = {};
  missions.forEach(function (m) {
    /* 0.4.0: las ocultas no tienen pin. 0.5.0: tampoco las de una
       categoría oculta. 0.8.0: tampoco las completadas (decisión de
       Alex 9 dic 2026: el pin tenue confundía al usuario promedio;
       al completar, el pin desaparece del mapa por completo).
       0.15.10: las programadas a más de 2 días SÍ tienen pin (gris,
       como las 'soon'): la 0.10.0 las dejaba solo en la lista y la
       misión "ni siquiera nacía" en el mapa aunque existiera con
       coordenadas correctas (la navegación lo probaba). */
    if (m.hidden) return;
    if (m.completed) return;
    if (isCategoryHidden(m.type)) return;
    if (m.lat == null || m.lng == null) return;
    var schedPin = missionScheduleState(m);
    /* 0.1.1: la leyenda filtra también el mapa: con una categoría
       seleccionada, solo sus misiones tienen pin (y tarjeta). */
    if (filter !== 'todas' && m.type !== filter) return;
    var el = document.createElement('div');
    el.className = 'map-pin' + ((schedPin === 'soon' || schedPin === 'far') ? ' scheduled-soon' : '');
    /* 0.10.0: a 2 días o menos el pin es GRIS OSCURO con el mismo
       icono de su categoría, pero en gris: se ve que existe y que aún
       está bloqueada por temporalidad. 0.15.10: igual a más de 2 días. */
    el.style.background = (schedPin === 'soon' || schedPin === 'far') ? '#3d3d3d' : categoryColor(m.type);
    el.innerHTML = categoryIcon(m.type);
    el.title = m.title;
    el.addEventListener('click', function () {
      /* 0.15.15: tocar el pin selecciona la misión: su tarjeta sobre
         el mapa se abre completa (aunque el zoom sea de etiqueta) y
         con prioridad máxima en la anti-colisión, colapsando las que
         estorben. La ficha popup de siempre se abre igual. */
      selectedId = m.id;
      renderMapCards();
      openMissionPopup(m);
    });
    var marker = new mapboxgl.Marker({ element: el })
      .setLngLat([m.lng, m.lat])
      .addTo(map);
    markers[m.id] = marker;
  });
  renderHomeMarker(); /* 0.5.0: el pin Casa va con los pines (sobrevive al cambio de estilo). */
  renderEventMarkers(); /* 0.13.0: pins de eventos descubiertos (solo con demo). */
  renderMapCards();
  markersRendered = true;
}

/* Tarjetas de misión sobre el mapa (8 dic 2026, pedido de Alex; foto de
   Jess Yin que inspiró la app): las tarjetas se ven DIRECTAMENTE SOBRE
   el mapa, ancladas a su pin, sin tocar nada. Solo misiones activas con
   lugar dentro de la zona visible del mapa. Al tocar una tarjeta se abre
   el detalle de esa misión. No es el popup que solo sale al tocar el pin. */
var mapCards = {}; /* id de misión -> elemento de tarjeta sobre el mapa */

/* Clamp de tarjetas sobre el mapa (0.15.1): una tarjeta anclada a su
   pin debe quedar siempre completa dentro del viewport, esté donde
   esté el pin. Con translate(-50%,-100%) la tarjeta cuelga ENCIMA del
   pin: su borde inferior es `top` y su borde superior `top - h`. Si no
   cabe arriba (pin en los ~122 px superiores, issue preexistente), se
   baja hasta que su borde superior quede a 8 px; si el desplazamiento
   por no taparse entre tarjetas la empuja abajo, su borde inferior se
   fija por encima de la barra inferior (teléfono) o del borde (ancho).
   El botón circular "+" ocupa la esquina inferior derecha: si la
   tarjeta cae sobre su banda, se sube por encima de él. Sin medidas
   reales (jsdom) no se toca nada: el drive headless lo verifica. */
/* 0.15.4: ¿el pin está a la vista? En vista inclinada getBounds() se
   infla (el frustum proyectado sobre el suelo se estira hacia el
   horizonte), así que se decide por la posición del pin EN PANTALLA
   (map.project). Margen: el pin puede asomar un poco fuera sin que la
   tarjeta desaparezca. Detrás de la cámara la proyección sale
   reflejada: se detecta con el viaje de vuelta — unproject del punto
   proyectado debe devolver (casi) el mismo punto. */
/* 0.15.5: era 80 px. Con 80, un pin hasta 80 px FUERA de la pantalla
   seguía contando como "a la vista" y su tarjeta se quedaba puesta
   (reproducido en probe7: en 2D un pin a 72 px fuera de la pantalla
   seguía con tarjeta; en inclinada, un pin a 12 km también). En el
   teléfono eso se veía como "la tarjeta se ve aunque el evento ya no
   esté a la vista". Con 16 px el margen solo evita el parpadeo cuando
   el pin roza el borde; al salir de verdad, la tarjeta se cierra. */
var CARD_SCREEN_MARGIN = 16;
var cameraFlying = false; /* Un vuelo de la app (flyTo) está en curso: las fichas no se cierran a mitad del vuelo. */
function pinOnScreen(lng, lat) {
  if (!map) return false;
  var p = null;
  try { p = map.project([lng, lat]); } catch (e) { return false; }
  if (!p || !isFinite(p.x) || !isFinite(p.y)) return false;
  var w = window.innerWidth || 0, h = window.innerHeight || 0;
  try {
    var cv = map.getCanvas ? map.getCanvas() : null;
    if (cv && cv.clientWidth) w = cv.clientWidth;
    if (cv && cv.clientHeight) h = cv.clientHeight;
  } catch (e) { /* Seguir con la ventana. */ }
  var m = CARD_SCREEN_MARGIN;
  if (p.x < -m || p.x > w + m || p.y < -m || p.y > h + m) return false;
  try {
    var back = map.unproject([p.x, p.y]);
    if (!back) return false;
    if (Math.abs(back.lng - lng) > 0.05 || Math.abs(back.lat - lat) > 0.05) return false;
  } catch (e) { return false; }
  return true;
}

/* Clamp puro (0.15.15): dado el tamaño de una tarjeta y su ancla
   deseada (centro x, borde inferior top), devuelve el ancla final
   dentro del viewport. Lo usan clampMapCard (Casa/lugar/evento/PIN
   COLOCADO) y la anti-colisión de tarjetas de misión, que necesita
   el rect final ANTES de decidir si la tarjeta cabe sin encimarse. */
function clampCardXY(w, h, x, top) {
  var layer = $('map-cards');
  var r = layer ? layer.getBoundingClientRect() : null;
  var vw = (r && r.width) || window.innerWidth || 0;
  var vh = (r && r.height) || window.innerHeight || 0;
  if (!vw || !vh || !w || !h) return { x: x, top: top };
  var wide = isWideLayout();
  var leftMin = (wide ? 100 : 8) + w / 2; /* Rail de 76 px + márgenes en ancho. */
  var rightReserve = (wide && !panelCollapsed ? 404 : 8); /* Panel derecho de 380 px. */
  /* Columna derecha de controles del mapa (zoom, capas, GPS, lupa):
     la tarjeta no debe quedar debajo de ellos cuando cruza su banda
     (los primeros ~340 px). */
  if (top - h < 340) rightReserve += 64;
  var rightMax = vw - rightReserve - w / 2;
  if (rightMax < leftMin) x = vw / 2; /* Tarjeta más ancha que el hueco visible. */
  else {
    if (x < leftMin) x = leftMin;
    if (x > rightMax) x = rightMax;
  }
  if (top - h < 8) top = h + 8; /* No se sale por arriba. */
  var bottomMax = wide ? vh - 12 : vh - 92; /* Barra inferior flotante en teléfono. */
  if (top > bottomMax) top = bottomMax; /* No se sale por abajo. */
  /* Píldora de encargos visible: la tarjeta no debe quedar debajo de
     ella (sus botones quedarían fuera de alcance). Se lee su rect en
     vivo: la píldora aparece y desaparece según haya ofertas cerca. */
  var pill = $('errand-pill');
  if (pill && !pill.hidden && pill.offsetWidth) {
    var pillTop = pill.getBoundingClientRect().top - (r ? r.top : 0);
    if (top > pillTop - 8) top = pillTop - 8;
  }
  /* Botón circular "+": esquina inferior derecha (56 px + 12 px de
     margen; en teléfono sube 84 px por la píldora inferior). */
  var fabLeft = vw - (wide && !panelCollapsed ? 404 : 0) - 68;
  var fabTop = wide ? vh - 68 : vh - 140;
  if (x + w / 2 > fabLeft && top > fabTop) top = fabTop;
  if (top - h < 8) top = h + 8;
  return { x: x, top: top };
}

function clampMapCard(el, x, top) {
  var w = el.offsetWidth || 0;
  var h = el.offsetHeight || 0;
  if (!w || !h) { el.style.left = x + 'px'; el.style.top = top + 'px'; return; }
  var pos = clampCardXY(w, h, x, top);
  el.style.left = pos.x + 'px';
  el.style.top = pos.top + 'px';
}

/* Reposiciona la tarjeta de Casa junto a su pin (0.15.1): la llama
   positionMapCards en cada movimiento del mapa. */
function positionHomeCard() {
  if (!homeCard || !map || !homeLocation) return;
  /* 0.15.4: si el pin sale de la pantalla, la ficha se cierra (no se
     queda flotando); salvo durante un vuelo de la app. */
  if (!pinOnScreen(homeLocation[0], homeLocation[1])) {
    if (!cameraFlying) closeHomeCard();
    return;
  }
  var p = null;
  try { p = map.project([homeLocation[0], homeLocation[1]]); } catch (e) { p = null; }
  if (!p) return;
  clampMapCard(homeCard, p.x, p.y - 14);
}

function renderMapCards() {
  var layer = $('map-cards');
  if (!layer || !map) return;
  Object.keys(mapCards).forEach(function (id) {
    var old = mapCards[id];
    if (old && old.parentNode) old.parentNode.removeChild(old);
  });
  mapCards = {};
  var zoom = MIN_CARD_ZOOM;
  try { zoom = map.getZoom(); } catch (e) { zoom = MIN_CARD_ZOOM; }
  if (zoom < MIN_CARD_ZOOM) { positionMapCards(); return; } /* Alejado: sin tarjetas (0.0.17); 0.15.16: el agrupamiento de pines sí se actualiza. */
  missions.forEach(function (m) {
    /* 0.4.0: las ocultas no tienen tarjeta. 0.5.0: tampoco las de una
       categoría oculta. 0.15.10: las programadas a más de 2 días SÍ
       tienen tarjeta (gris, como las 'soon'): antes vivían solo en la
       lista y la misión "ni siquiera nacía" en el mapa. */
    if (m.hidden || m.completed || m.lat == null || m.lng == null) return;
    if (isCategoryHidden(m.type)) return;
    var schedCard = missionScheduleState(m);
    /* 0.1.1: la leyenda filtra también el mapa (igual que los pines). */
    if (filter !== 'todas' && m.type !== filter) return;
    /* 0.15.4: a la vista por posición en pantalla del pin (pinOnScreen),
       no por límites: en vista inclinada los límites se inflan. */
    if (!pinOnScreen(m.lng, m.lat)) return;
    var el = document.createElement('div');
    el.className = 'map-card' + ((schedCard === 'soon' || schedCard === 'far') ? ' scheduled-soon' : '');
    el.style.borderLeftColor = (schedCard === 'soon' || schedCard === 'far') ? '#3d3d3d' : categoryColor(m.type);
    /* 0.1.1, estética "Misiones activas": la portada de la tarjeta es
       el color de la categoría con el icono blanco del tipo (igual que
       la tarjeta de la lista), no la inicial del título en negro.
       0.10.0: la tarjeta de una misión bloqueada es gris, como su pin. */
    var icon = document.createElement('span');
    icon.className = 'map-card-icon';
    icon.style.background = (schedCard === 'soon' || schedCard === 'far') ? '#3d3d3d' : categoryColor(m.type);
    icon.innerHTML = categoryIcon(m.type);
    var body = document.createElement('div');
    body.className = 'map-card-body';
    var title = document.createElement('span');
    title.className = 'map-card-title';
    title.textContent = m.title;
    body.appendChild(title);
    var note = (m.desc || m.place || '').trim();
    if (note) {
      var desc = document.createElement('span');
      desc.className = 'map-card-desc';
      desc.textContent = note.length > 80 ? note.slice(0, 77) + '…' : note;
      body.appendChild(desc);
    }
    var meta = document.createElement('span');
    meta.className = 'map-card-meta';
    if (isNewMission(m)) {
      var tag = document.createElement('span');
      tag.className = 'map-card-new';
      tag.textContent = 'NEW QUEST';
      meta.appendChild(tag);
    }
    /* 0.10.0: la tarjeta de una misión bloqueada dice hasta cuándo lo
       está; la del día de la misión muestra su hora si la tiene.
       0.15.10: igual a más de 2 días. */
    if (schedCard === 'soon' || schedCard === 'far') {
      var blocked = document.createElement('span');
      blocked.className = 'map-card-blocked';
      blocked.textContent = 'BLOQUEADA HASTA EL ' + missionDueLabel(m);
      meta.appendChild(blocked);
    } else if (m.dueTime) {
      var tm = document.createElement('span');
      tm.className = 'map-card-time';
      tm.textContent = m.dueTime;
      meta.appendChild(tm);
    }
    /* Distancia desde el usuario, cuando existe (igual que en la lista). */
    var dist = missionDistanceText(m);
    if (dist) {
      var d = document.createElement('span');
      d.className = 'map-card-dist';
      d.textContent = dist;
      meta.appendChild(d);
    }
    var xp = document.createElement('span');
    xp.className = 'map-card-xp';
    xp.textContent = '+' + displayXp(m) + ' XP';
    meta.appendChild(xp);
    body.appendChild(meta);
    el.appendChild(icon);
    el.appendChild(body);
    el.addEventListener('click', function () { selectMission(m.id, false, true); });
    layer.appendChild(el);
    mapCards[m.id] = el;
  });
  positionMapCards();
}

/* Anti-colisión de tarjetas (0.15.15): nivel mostrado por misión en
   el último reposicionado ('full' | 'chip' | 'pin'), para la
   histéresis anti-parpadeo al mover el mapa levemente. */
var cardLevelState = {};
var CARD_LEVEL_RANK = { pin: 0, chip: 1, full: 2 };

/* Tamaño de una tarjeta en un nivel: el real si el navegador ya hizo
   layout (cacheado por elemento y nivel para no forzar reflow en cada
   frame de paneo); si no hay layout (primer frame, jsdom), la medida
   del CSS (190/170 px de ancho; etiqueta ~150x32). */
function cardSize(el, level) {
  var cacheKey = level === 'chip' ? '_sizeChip' : '_sizeFull';
  if (el[cacheKey]) return el[cacheKey];
  var wasChip = el.classList.contains('card-chip');
  if (level === 'chip' && !wasChip) el.classList.add('card-chip');
  if (level !== 'chip' && wasChip) el.classList.remove('card-chip');
  var w = el.offsetWidth || 0;
  var h = el.offsetHeight || 0;
  if (level === 'chip' && !wasChip) el.classList.remove('card-chip');
  if (level !== 'chip' && wasChip) el.classList.add('card-chip');
  if (!w || !h) {
    if (level === 'chip') { w = 150; h = 32; }
    else { w = isWideLayout() ? 190 : 170; h = 118; }
    return { w: w, h: h };
  }
  el[cacheKey] = { w: w, h: h };
  return el[cacheKey];
}

/* Prioridad al resolver colisiones (0.15.15): la seleccionada primero;
   después la de fecha límite más próxima (sin fecha, al final);
   después la más cercana al usuario (sin GPS, al final); desempate
   estable por fecha de creación e id, para que el orden no baile
   entre frames. */
function cardPriorityCompare(a, b) {
  var aSel = a.m.id === selectedId ? 0 : 1;
  var bSel = b.m.id === selectedId ? 0 : 1;
  if (aSel !== bSel) return aSel - bSel;
  var aDue = a.m.due ? a.m.due + 'T' + (a.m.dueTime || '23:59') : '9999';
  var bDue = b.m.due ? b.m.due + 'T' + (b.m.dueTime || '23:59') : '9999';
  if (aDue !== bDue) return aDue < bDue ? -1 : 1;
  var aDist = userLocation ? distanceKm(userLocation[0], userLocation[1], a.m.lng, a.m.lat) : Infinity;
  var bDist = userLocation ? distanceKm(userLocation[0], userLocation[1], b.m.lng, b.m.lat) : Infinity;
  if (aDist !== bDist) return aDist - bDist;
  var aCreated = a.m.createdAt || 0;
  var bCreated = b.m.createdAt || 0;
  if (aCreated !== bCreated) return aCreated - bCreated;
  return a.m.id < b.m.id ? -1 : (a.m.id > b.m.id ? 1 : 0);
}

/* ---------------- Pin con número y lista (0.15.16) ----------------
   Misiones cuyos pines caen a menos de CLUSTER_PIN_PX en pantalla se
   agrupan en un solo pin con el conteo; tocarlo abre la lista del
   grupo y tocar una misión la selecciona y abre su tarjeta completa
   con prioridad máxima, igual que tocar un pin. Sin agrupar, la
   segunda misión quedaba colapsada a pin exactamente debajo del otro
   pin: invisible e intocable (reporte de Alex, Altama/Cinépolis). */
var clusterPins = {}; /* firma del grupo (ids ordenados) -> elemento .cluster-pin */
var clusterGroups = []; /* grupos vigentes [{sig, ids, x, y}] del último reposicionado */
var clusterPrevOf = {}; /* id de misión -> firma de su grupo en el pase anterior (histéresis) */
var clusterListEl = null; /* Hoja con la lista del grupo abierto, o null */
var openClusterSig = null; /* Firma del grupo cuya lista está abierta, o null */
var clusterOutsideHandler = null; /* pointerdown que cierra la lista al tocar fuera */

function markerElement(id) {
  var mk = markers[id];
  if (!mk) return null;
  return mk.getElement ? mk.getElement() : mk.el;
}

/* Calcula los grupos por espacio en pantalla, oculta los pines de los
   miembros, dibuja/actualiza los pines con número y devuelve
   { grouped: {id:true}, rects: [...] } para que positionMapCards
   suprima tarjetas/etiquetas de miembros (salvo la seleccionada) y
   trate cada pin de grupo como un elemento más de la anti-colisión.
   Corre en cada reposicionado (move/zoom/rotate/resize), a cualquier
   zoom: el problema existe también con solo pines (<12). */
function computeMissionClusters() {
  var layer = $('map-cards');
  var result = { grouped: {}, rects: [] };
  if (!layer || !map) return result;
  var candidates = [];
  Object.keys(markers).forEach(function (id) {
    try {
      var m = getMission(id);
      if (!m || m.hidden || m.completed || m.lat == null || m.lng == null) return;
      if (isCategoryHidden(m.type)) return;
      if (filter !== 'todas' && m.type !== filter) return;
      if (!pinOnScreen(m.lng, m.lat)) return;
      var p = map.project([m.lng, m.lat]);
      candidates.push({ id: id, m: m, x: p.x, y: p.y });
    } catch (e) { /* Una misión con problema no aborta el agrupamiento. */ }
  });
  /* Orden estable por prioridad (la misma de las tarjetas): la semilla
     de cada grupo es su misión prioritaria y el orden no baila. */
  candidates.sort(cardPriorityCompare);
  var assigned = {};
  var groups = [];
  candidates.forEach(function (seed) {
    if (assigned[seed.id]) return;
    var members = [seed];
    var cx = seed.x, cy = seed.y;
    candidates.forEach(function (c) {
      if (c === seed || assigned[c.id]) return;
      /* Histéresis: quien ya estaba en el grupo de la semilla en el
         pase anterior se queda hasta CLUSTER_PIN_PX + 10; quien no,
         entra solo a menos de CLUSTER_PIN_PX del centroide. */
      var prevSig = clusterPrevOf[seed.id];
      var radius = (prevSig && clusterPrevOf[c.id] === prevSig)
        ? CLUSTER_PIN_PX + CLUSTER_HYSTERESIS_PX : CLUSTER_PIN_PX;
      var dx = c.x - cx, dy = c.y - cy;
      if (dx * dx + dy * dy < radius * radius) {
        members.push(c);
        cx = members.reduce(function (s, mm) { return s + mm.x; }, 0) / members.length;
        cy = members.reduce(function (s, mm) { return s + mm.y; }, 0) / members.length;
      }
    });
    members.forEach(function (mm) { assigned[mm.id] = true; });
    if (members.length >= 2) {
      groups.push({
        sig: members.map(function (mm) { return mm.id; }).sort().join('|'),
        ids: members.map(function (mm) { return mm.id; }),
        x: cx, y: cy
      });
    }
  });
  /* Pines individuales: ocultos si su misión está agrupada, visibles
     si no (también restaura los que salieron de la pantalla o del
     grupo en este pase). */
  var nextPrevOf = {};
  groups.forEach(function (g) {
    g.ids.forEach(function (id) { result.grouped[id] = true; nextPrevOf[id] = g.sig; });
  });
  Object.keys(markers).forEach(function (id) {
    var el = markerElement(id);
    if (el) el.style.display = result.grouped[id] ? 'none' : '';
  });
  clusterPrevOf = nextPrevOf;
  /* Pines con número: reutilizar elementos por firma, quitar los que
     ya no existen, crear los nuevos. */
  var liveSigs = {};
  groups.forEach(function (g) {
    liveSigs[g.sig] = true;
    var el = clusterPins[g.sig];
    if (!el) {
      el = document.createElement('div');
      el.className = 'cluster-pin';
      el.setAttribute('role', 'button');
      el.addEventListener('click', function () { toggleClusterList(el._clusterSig); });
      layer.appendChild(el);
      clusterPins[g.sig] = el;
    }
    el._clusterSig = g.sig;
    el._clusterIds = g.ids.slice();
    var label = String(g.ids.length);
    if (el.textContent !== label) el.textContent = label;
    el.title = g.ids.length + ' misiones aquí';
    el.style.left = g.x + 'px';
    el.style.top = g.y + 'px';
    el.classList.toggle('cluster-open', openClusterSig === g.sig);
    result.rects.push({
      left: g.x - CLUSTER_PIN_SIZE / 2, right: g.x + CLUSTER_PIN_SIZE / 2,
      top: g.y - CLUSTER_PIN_SIZE / 2, bottom: g.y + CLUSTER_PIN_SIZE / 2
    });
  });
  Object.keys(clusterPins).forEach(function (sig) {
    if (!liveSigs[sig]) {
      var el = clusterPins[sig];
      if (el && el.parentNode) el.parentNode.removeChild(el);
      delete clusterPins[sig];
    }
  });
  clusterGroups = groups;
  /* Si la lista abierta ya no corresponde a un grupo vigente (zoom
     que desagrupó, misión completada/borrada), se cierra sola. */
  if (openClusterSig && !liveSigs[openClusterSig]) closeClusterList();
  return result;
}

function toggleClusterList(sig) {
  if (openClusterSig === sig) { closeClusterList(); return; }
  openClusterList(sig);
}

function openClusterList(sig) {
  var group = null;
  clusterGroups.forEach(function (g) { if (g.sig === sig) group = g; });
  if (!group) return;
  closeClusterList();
  var members = group.ids.map(function (id) { return getMission(id); })
    .filter(function (m) { return !!m; })
    .map(function (m) { return { m: m }; })
    .sort(cardPriorityCompare)
    .map(function (c) { return c.m; });
  if (!members.length) return;
  var sheet = document.createElement('section');
  sheet.className = 'cluster-list';
  sheet.id = 'cluster-list';
  var head = document.createElement('h4');
  head.textContent = members.length + ' MISIONES AQUÍ';
  sheet.appendChild(head);
  members.forEach(function (m) {
    var sched = missionScheduleState(m);
    var blocked = (sched === 'soon' || sched === 'far');
    var item = document.createElement('button');
    item.type = 'button';
    item.className = 'cluster-item' + (blocked ? ' scheduled-soon' : '');
    var icon = document.createElement('span');
    icon.className = 'cluster-item-icon';
    icon.style.background = blocked ? '#3d3d3d' : categoryColor(m.type);
    icon.innerHTML = categoryIcon(m.type);
    var body = document.createElement('span');
    body.className = 'cluster-item-body';
    var title = document.createElement('span');
    title.className = 'cluster-item-title';
    title.textContent = m.title;
    body.appendChild(title);
    var place = document.createElement('span');
    place.className = 'cluster-item-place';
    place.textContent = (m.place || m.desc || 'Sin lugar').trim();
    body.appendChild(place);
    var meta = document.createElement('span');
    meta.className = 'cluster-item-meta';
    if (blocked) {
      var blockedEl = document.createElement('span');
      blockedEl.className = 'map-card-blocked';
      blockedEl.textContent = 'BLOQUEADA HASTA EL ' + missionDueLabel(m);
      meta.appendChild(blockedEl);
    } else {
      if (isNewMission(m)) {
        var tag = document.createElement('span');
        tag.className = 'map-card-new';
        tag.textContent = 'NEW QUEST';
        meta.appendChild(tag);
      }
      if (m.dueTime) {
        var tm = document.createElement('span');
        tm.className = 'map-card-time';
        tm.textContent = m.dueTime;
        meta.appendChild(tm);
      }
      var dist = missionDistanceText(m);
      if (dist) {
        var d = document.createElement('span');
        d.className = 'map-card-dist';
        d.textContent = dist;
        meta.appendChild(d);
      }
    }
    if (meta.childNodes.length) body.appendChild(meta);
    var xp = document.createElement('span');
    xp.className = 'cluster-item-xp';
    xp.textContent = '+' + displayXp(m) + ' XP';
    item.appendChild(icon);
    item.appendChild(body);
    item.appendChild(xp);
    item.addEventListener('click', function () {
      /* Igual que tocar un pin: selecciona, su tarjeta completa se
         abre con prioridad máxima y la ficha popup se abre igual. */
      closeClusterList();
      selectedId = m.id;
      renderMapCards();
      openMissionPopup(m);
    });
    sheet.appendChild(item);
  });
  document.body.appendChild(sheet);
  clusterListEl = sheet;
  openClusterSig = sig;
  var pin = clusterPins[sig];
  if (pin) pin.classList.add('cluster-open');
  /* Tocar fuera cierra la lista (mismo patrón que PIN COLOCADO); el
     pin de grupo se excluye porque su click alterna abrir/cerrar. */
  clusterOutsideHandler = function (e) {
    if (clusterListEl && clusterListEl.contains(e.target)) return;
    if (e.target && e.target.closest && e.target.closest('.cluster-pin')) return;
    closeClusterList();
  };
  document.addEventListener('pointerdown', clusterOutsideHandler, true);
  refreshOverlayState();
}

function closeClusterList() {
  if (clusterOutsideHandler) {
    document.removeEventListener('pointerdown', clusterOutsideHandler, true);
    clusterOutsideHandler = null;
  }
  if (clusterListEl && clusterListEl.parentNode) clusterListEl.parentNode.removeChild(clusterListEl);
  clusterListEl = null;
  if (openClusterSig && clusterPins[openClusterSig]) {
    clusterPins[openClusterSig].classList.remove('cluster-open');
  }
  openClusterSig = null;
  refreshOverlayState();
}

function positionMapCards() {
  var layer = $('map-cards');
  if (!layer || !map) return;
  var zoom = MIN_CARD_ZOOM;
  try { zoom = map.getZoom(); } catch (e) { zoom = MIN_CARD_ZOOM; }
  /* 0.15.16: primero el agrupamiento por pantalla (a cualquier zoom:
     el pin tapado existe también con solo pines). Los miembros de un
     grupo no muestran tarjeta ni etiqueta, salvo la seleccionada; el
     pin con número participa en la anti-colisión como un elemento
     más (sus rects siembran placedRects). */
  var clusters = computeMissionClusters();
  /* Primera pasada (0.15.5: cada tarjeta en su propio try/catch, una
     que falla no aborta a las demás): candidatas a la vista con su
     posición en pantalla; el resto se oculta como siempre. */
  var candidates = [];
  Object.keys(mapCards).forEach(function (id) {
    var el = mapCards[id];
    try {
      var m = getMission(id);
      /* 0.10.0: una programada a más de 2 días tampoco tiene tarjeta
         (si su estado cambió desde que se dibujó, se oculta aquí).
         0.15.10: sí tiene, gris como las 'soon' (ver renderMapCards). */
      if (!m || m.hidden || m.completed || m.lat == null || m.lng == null) { el.style.display = 'none'; delete cardLevelState[id]; return; }
      if (isCategoryHidden(m.type)) { el.style.display = 'none'; delete cardLevelState[id]; return; }
      /* Al alejar (zoom < 12) o fuera de la zona visible, la tarjeta se
         oculta (0.0.17): antes se quedaba puesta aunque el pin ya no se
         viera, y al alejar mucho se seguían viendo todas. 0.15.4: la zona
         visible se decide por la posición en pantalla del pin
         (pinOnScreen), no por los límites: en vista inclinada los límites
         se inflan y la tarjeta se quedaba pegada. */
      if (zoom < MIN_CARD_ZOOM || !pinOnScreen(m.lng, m.lat)) { el.style.display = 'none'; delete cardLevelState[id]; return; }
      /* 0.15.16: miembro de un grupo: sin tarjeta ni etiqueta (lo
         representa el pin con número), salvo la seleccionada, cuya
         tarjeta completa se muestra como hoy. */
      if (clusters.grouped[id] && id !== selectedId) { el.style.display = 'none'; cardLevelState[id] = 'pin'; return; }
      var p = map.project([m.lng, m.lat]);
      candidates.push({ id: id, el: el, m: m, x: p.x, top: p.y - 14 });
    } catch (e) {
      /* 0.15.5: una tarjeta con problema no aborta el reposicionado de
         las demás: se oculta y se sigue con la siguiente. */
      try { el.style.display = 'none'; } catch (e2) { /* Seguir. */ }
      delete cardLevelState[id];
    }
  });
  /* Segunda pasada (0.15.15): niveles por zoom + anti-colisión.
     Nivel deseado: seleccionada siempre completa; zoom >= FULL_CARD_ZOOM
     completa; zoom medio etiqueta corta. En orden de prioridad, cada
     misión intenta su nivel deseado y baja (completa -> etiqueta ->
     solo pin) hasta caber sin encimarse con lo ya puesto. Las que
     caben se quedan visibles, varias a la vez: NO es «una sola
     tarjeta» (rechazado en 0.15.4). Histéresis de 10 px: la que ya se
     veía en un nivel tolera encime leve antes de colapsar; la que
     estaba colapsada necesita hueco claro antes de expandirse, para
     que mover el mapa levemente no haga parpadear tarjetas. */
  candidates.sort(cardPriorityCompare);
  var placedRects = clusters.rects.slice(); /* 0.15.16: los pines de grupo ya ocupan su sitio. */
  candidates.forEach(function (c) {
    try {
      var desired = (c.id === selectedId || zoom >= FULL_CARD_ZOOM) ? 'full' : 'chip';
      var prev = cardLevelState[c.id] || 'pin';
      var levels = desired === 'full' ? ['full', 'chip'] : ['chip'];
      var shown = 'pin';
      for (var i = 0; i < levels.length; i++) {
        var level = levels[i];
        var size = cardSize(c.el, level);
        var pos = clampCardXY(size.w, size.h, c.x, c.top);
        var rect = {
          left: pos.x - size.w / 2, right: pos.x + size.w / 2,
          top: pos.top - size.h, bottom: pos.top
        };
        /* Margen de prueba: separación mínima 6 px entre tarjetas,
           ajustada por histéresis según el nivel anterior. */
        var margin = CARD_LEVEL_RANK[prev] >= CARD_LEVEL_RANK[level] ? -4 : 16;
        var collides = placedRects.some(function (r) {
          return rect.left - margin < r.right && rect.right + margin > r.left &&
            rect.top - margin < r.bottom && rect.bottom + margin > r.top;
        });
        if (!collides || c.id === selectedId) {
          c.el.classList.toggle('card-chip', level === 'chip');
          c.el.style.display = '';
          c.el.style.left = pos.x + 'px';
          c.el.style.top = pos.top + 'px';
          c.el.style.zIndex = c.id === selectedId ? '3' : (level === 'full' ? '2' : '1');
          placedRects.push(rect);
          shown = level;
          break;
        }
      }
      if (shown === 'pin') c.el.style.display = 'none';
      cardLevelState[c.id] = shown;
    } catch (e) {
      try { c.el.style.display = 'none'; } catch (e2) { /* Seguir. */ }
      cardLevelState[c.id] = 'pin';
    }
  });
  /* 0.15.5: cada ficha se reposiciona por separado: si una falla, las
     demás se siguen reposicionando/cerrando. */
  try { positionHomeCard(); } catch (e) { /* Seguir. */ }
  try { positionPlaceCard(); /* 0.15.2: la ficha de lugar/encargo sigue a su pin. */ } catch (e) { /* Seguir. */ }
  try { positionEventCard(); /* 0.15.4: la tarjeta de evento también sigue a su pin (y se cierra si sale de la pantalla). */ } catch (e) { /* Seguir. */ }
}

/* Ficha de misión estilo GTA al tocar un pin (8 dic 2026, pedido de Alex):
   título, descripción, XP, tipo y botones (Completar, Cómo llegar, Editar),
   como los marcadores de misión del videojuego. La ficha es un Popup de
   Mapbox con contenido propio; solo hay una abierta a la vez. */
/* 0.15.1: la píldora de encargos se esconde mientras haya una capa
   abierta sobre el mapa (formulario, ficha de lugar/misión, tarjeta de
   Casa o PIN COLOCADO), para no tapar sus botones; al cerrar la capa
   vuelve sola. Solo cuenta si el mapa está visible: en teléfono, con
   una pestaña a pantalla completa la ficha queda detrás y la píldora
   debe seguir visible. */
function refreshOverlayState() {
  var app = $('app');
  if (!app) return;
  var mapShown = isWideLayout() || currentView === 'mapa';
  var open = !$('mission-form-wrap').hidden ||
    !$('mission-panel').hidden ||
    (mapShown && (!!currentPopup || !!homeCard || !!pinPlacedCard || !!placeCard || !!eventCard || !!clusterListEl));
  app.classList.toggle('overlay-open', open);
}

function closeMissionPopup() {
  if (currentPopup) { currentPopup.remove(); currentPopup = null; }
  closeClusterList(); /* 0.15.16: la lista del grupo también se cierra aquí. */
  closeHomeCard();
  closePlaceCard(); /* 0.15.2: la ficha de lugar/encargo también se cierra aquí. */
  closeEventCard(); /* 0.15.4: la tarjeta de evento también se cierra aquí. */
  refreshOverlayState();
}

function openMissionPopup(m) {
  if (!map || m.lat == null || m.lng == null) return;
  closeMissionPopup();
  var box = document.createElement('div');
  box.className = 'mission-popup';
  var head = document.createElement('div');
  head.className = 'mission-popup-head';
  var chip = document.createElement('span');
  chip.className = 'mission-popup-type';
  chip.style.background = categoryColor(m.type);
  chip.textContent = categoryLabel(m.type);
  var xp = document.createElement('span');
  xp.className = 'mission-popup-xp';
  xp.textContent = '+' + displayXp(m) + ' XP';
  head.appendChild(chip);
  head.appendChild(xp);
  var title = document.createElement('h3');
  title.textContent = m.title;
  var desc = document.createElement('p');
  desc.className = 'mission-popup-desc';
  desc.textContent = m.desc || (m.place ? m.place : 'Sin descripción.');
  var meta = document.createElement('p');
  meta.className = 'mission-popup-meta';
  var metaParts = [];
  if (m.place) metaParts.push(m.place);
  /* 0.1.1: distancia desde el usuario, cuando existe. Sin emoji. */
  var dist = missionDistanceText(m);
  if (dist) metaParts.push(dist);
  /* 0.10.0: el LÍMITE lleva fecha y hora; si está bloqueada por
     temporalidad, la ficha lo dice. */
  if (m.due) metaParts.push('LÍMITE ' + missionDueLabel(m));
  if (missionScheduleState(m) === 'soon' || missionScheduleState(m) === 'far') metaParts.push('BLOQUEADA HASTA SU DÍA');
  if (m.approx) metaParts.push('UBICACIÓN APROXIMADA');
  if (m.sourceCalendar) metaParts.push(m.sourceCalendar);
  if (m.completed) metaParts.push('COMPLETADA');
  meta.textContent = metaParts.join(' · ') || 'Sin lugar asignado.';
  var actions = document.createElement('div');
  actions.className = 'mission-popup-actions';
  var btnComplete = document.createElement('button');
  btnComplete.type = 'button';
  btnComplete.className = 'btn btn-primary';
  /* 0.10.0: el botón de la ficha también dice que está bloqueada; al
     tocarlo, completeMission() rechaza con el motivo (nunca en silencio). */
  btnComplete.textContent = missionScheduleState(m) === 'soon' ? 'BLOQUEADA HASTA EL ' + m.due
    : (m.completed ? 'MISIÓN COMPLETADA' : 'COMPLETAR · +' + displayXp(m) + ' XP');
  btnComplete.addEventListener('click', function () {
    closeMissionPopup();
    if (m.completed) reopenMission(m); else completeMission(m);
  });
  var btnRoute = document.createElement('button');
  btnRoute.type = 'button';
  btnRoute.className = 'btn';
  btnRoute.textContent = 'CÓMO LLEGAR';
  btnRoute.addEventListener('click', function () {
    closeMissionPopup();
    selectMission(m.id, true, true);
    requestRoute(m, null, function (msg) { noteInline('note-panel', msg); });
  });
  var btnEdit = document.createElement('button');
  btnEdit.type = 'button';
  btnEdit.className = 'btn';
  btnEdit.textContent = 'EDITAR';
  btnEdit.addEventListener('click', function () {
    closeMissionPopup();
    openForm(m);
  });
  actions.appendChild(btnComplete);
  actions.appendChild(btnRoute);
  actions.appendChild(btnEdit);
  box.appendChild(head);
  box.appendChild(title);
  box.appendChild(desc);
  box.appendChild(meta);
  box.appendChild(actions);
  currentPopup = new mapboxgl.Popup({ offset: 15, maxWidth: '300px', closeButton: true })
    .setLngLat([m.lng, m.lat])
    .setDOMContent(box)
    .addTo(map);
  currentPopup.on('close', function () { currentPopup = null; refreshOverlayState(); });
  refreshOverlayState();
}

function drawRoute(geometry) {
  if (!map) return;
  currentRouteGeometry = geometry; /* Guardarla: al cambiar de estilo hay que re-dibujarla. */
  setCancelRouteVisible(true); /* 0.2.1: con ruta dibujada aparece el botón para cancelarla. */
  /* 0.15.2: la píldora flotante NAVEGAR está eliminada; el botón grande
     "NAVEGAR EN LA APP" de la sección de ruta se habilita al dibujarse. */
  var navBtn = $('btn-navigate-in-app');
  if (navBtn) navBtn.disabled = false;
  if (map.getSource('route')) {
    map.getSource('route').setData({ type: 'Feature', geometry: geometry, properties: {} });
    return;
  }
  map.addSource('route', {
    type: 'geojson',
    data: { type: 'Feature', geometry: geometry, properties: {} }
  });
  /* Contorno oscuro bajo la línea rosa: que se lea sobre los tres estilos
     de mapa (oscuro, calles claras y satélite). */
  map.addLayer({
    id: 'route-casing',
    type: 'line',
    source: 'route',
    layout: { 'line-join': 'round', 'line-cap': 'round' },
    paint: { 'line-color': '#14060D', 'line-width': 9, 'line-opacity': 0.85 }
  });
  map.addLayer({
    id: 'route',
    type: 'line',
    source: 'route',
    layout: { 'line-join': 'round', 'line-cap': 'round' },
    paint: { 'line-color': '#FF2D78', 'line-width': 5 }
  });
}

/* Mostrar u ocultar el botón flotante para cancelar la ruta (0.2.1,
   pedido de Alex 8 dic 2026: al tocar CÓMO LLEGAR la ruta rosa se
   dibujaba y no había forma visible de quitarla). El botón solo existe
   mientras hay ruta dibujada. */
function setCancelRouteVisible(show) {
  var b = $('btn-cancel-route');
  if (b) b.hidden = !show;
}

/* Borrar la ruta dibujada (0.2.1): quita las dos capas ('route' y su
   contorno 'route-casing') y la fuente 'route', y vacía
   currentRouteGeometry para que un cambio de estilo no la resucite
   (el 'style.load' la re-dibuja si sigue guardada). No había ninguna
   forma de limpiar la ruta antes: ni función ni botón. El modo
   navegación es tema aparte y NO se construye aquí. */
function clearRoute() {
  /* 0.3.0: si se está navegando, cancelar la ruta también termina la
     navegación (sin ruta no hay nada que seguir). */
  if (navActive) stopNavigation({ silent: true });
  if (map) {
    try {
      if (map.getLayer && map.getLayer('route')) map.removeLayer('route');
      if (map.getLayer && map.getLayer('route-casing')) map.removeLayer('route-casing');
      if (map.getSource && map.getSource('route')) map.removeSource('route');
    } catch (e) { /* Sin ruta o mapa sin cargar: no hay nada que borrar. */ }
  }
  currentRouteGeometry = null;
  currentRouteInfo = null; /* 0.3.0: sin ruta no hay pasos ni destino que seguir. */
  navDest = null;
  setCancelRouteVisible(false);
  /* 0.15.2: sin ruta no hay a dónde navegar: el botón grande de la
     sección de ruta vuelve a deshabilitarse. */
  var navBtn = $('btn-navigate-in-app');
  if (navBtn) navBtn.disabled = true;

}

/* ---------------- Rutas ----------------
 * onOk/onFail (opcionales): la ficha del POI los usa para no cerrarse
 * hasta saber si la ruta se dibujó; si falla, la ficha sigue abierta
 * mostrando el motivo. Las llamadas de misiones no los pasan y su
 * comportamiento no cambia. */
function requestRoute(m, onOk, onFail) {
  var fail = function (msg) {
    if (onFail) onFail(msg);
    else noteMap(msg, false);
  };
  if (!getMapboxKey()) {
    fail('FALTA TU LLAVE DE MAPBOX: AGRÉGALA EN API KEY PARA DIBUJAR LA RUTA EN EL MAPA. TAMBIÉN PUEDES ABRIRLA EN OTRA APP ABAJO.');
    return;
  }
  if (!map) { fail('EL MAPA NO ESTÁ CARGADO: NO SE PUEDE DIBUJAR LA RUTA.'); return; }
  var go = function () {
    var from = userLocation || map.getCenter().toArray();
    /* 0.3.0: steps=true para las indicaciones de navegación (con
       language=es vienen en español) y overview=full para medir la
       distancia y el desvío sobre la geometría completa. */
    var url = 'https://api.mapbox.com/directions/v5/mapbox/driving/' +
      from[0] + ',' + from[1] + ';' + m.lng + ',' + m.lat +
      '?geometries=geojson&steps=true&language=es&overview=full&access_token=' + getMapboxKey();
    fetch(url).then(function (r) { return r.json(); }).then(function (data) {
      if (!data || !data.routes || !data.routes.length) {
        /* El código de la API (p. ej. NoRoute) se muestra para saber por
           qué falló: sin él solo se veía "no se pudo" sin motivo. */
        var code = (data && data.code) ? ' (' + String(data.code).toUpperCase() + ')' : '';
        fail('NO SE PUDO CALCULAR LA RUTA A "' + m.title + '"' + code + '.');
        return;
      }
      var route = data.routes[0];
      drawRoute(route.geometry);
      /* 0.3.0: guardar la ruta completa para la navegación (pasos con
         su indicación y su ubicación de maniobra, distancia y duración
         totales, destino). Cada paso lleva su índice de vértice más
         cercano en la geometría, para saber cuál es el siguiente giro. */
      currentRouteInfo = {
        geometry: route.geometry,
        steps: [],
        distance: route.distance,
        duration: route.duration,
        dest: [m.lng, m.lat],
        destTitle: m.title || ''
      };
      currentRouteInfo.steps = stepsFromRoute(route).map(function (s) {
        s.index = s.location ? indexForLocation(s.location) : 0;
        return s;
      });
      navDest = { lat: m.lat, lng: m.lng, title: m.title || '' };
      var mins = Math.round(route.duration / 60);
      var kms = (route.distance / 1000).toFixed(1);
      if (navActive) {
        /* 0.3.0, re-ruta en marcha: no hacer fitBounds (la vista la
           lleva el seguimiento) y avisar que la ruta se actualizó. */

      } else {

        var bounds = new mapboxgl.LngLatBounds();
        bounds.extend(from);
        bounds.extend([m.lng, m.lat]);
        map.fitBounds(bounds, { padding: 40 });
      }
      if (onOk) onOk();
    }).catch(function () {
      fail('ERROR AL PEDIR LA RUTA (SIN CONEXIÓN O MAPBOX NO RESPONDE).');
    });
  };
  if (m.lat == null || m.lng == null) {
    if (!m.place) {
      fail('ESTA MISIÓN NO TIENE LUGAR NI COORDENADAS: ASÍGNALE UN LUGAR PRIMERO.');
      return;
    }
    geocode(m.place, function (results) {
      if (!results.length) {
        fail('NO SE PUDO GEOCODIFICAR "' + m.place + '": NO HAY RUTA POSIBLE.');
        return;
      }
      m.lat = results[0].lat;
      m.lng = results[0].lng;
      saveMissions();
      renderAll();
      go();
    });
    return;
  }
  go();
}

/* ---------------- Modo navegación (0.3.0, aprobado por Alex 8 dic
   2026; diseño original spec ítem 27, tasks 57–60) ----------------
 * Tras trazar una ruta, el botón grande "NAVEGAR EN LA APP" de la
   sección de ruta entra al modo: el mapa sigue al usuario en vivo
 * (watchPosition de alta precisión) y la barra superior muestra la
 * siguiente indicación en español, la distancia a ese giro y lo que
 * falta. Llegada a ~30 m del destino, SALIR en cualquier momento,
 * re-ruta si se desvía más de 50 m. Sin voz en v1 (solo visual).
 * SALIR deja la ruta dibujada: solo CANCELAR RUTA la borra (y si se
 * toca durante la navegación, también la termina). La píldora
 * flotante NAVEGAR de la 0.3.0 se eliminó en la 0.15.2 (ver spec
 * punto 4). */

/* Pasos de la ruta tal como los devuelve Directions (legs[0].steps),
   reducidos a lo que usa la barra: indicación en español, ubicación
   de la maniobra, distancia y duración del paso. */
function stepsFromRoute(route) {
  var legs = (route && route.legs) || [];
  var steps = (legs[0] && legs[0].steps) || [];
  return steps.map(function (s) {
    return {
      instruction: (s.maneuver && s.maneuver.instruction) || '',
      location: (s.maneuver && s.maneuver.location) || null,
      distance: s.distance || 0,
      duration: s.duration || 0
    };
  });
}

/* Índice del vértice de la ruta más cercano a una ubicación (para
   saber en qué punto de la ruta está cada maniobra). */
function indexForLocation(loc) {
  var coords = (currentRouteInfo && currentRouteInfo.geometry && currentRouteInfo.geometry.coordinates) || [];
  var best = 0, bd = Infinity;
  for (var i = 0; i < coords.length; i++) {
    var d = distanceKm(loc[0], loc[1], coords[i][0], coords[i][1]);
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

/* Proyección de un punto sobre un segmento de la ruta (coordenadas
   planas locales: suficiente para medir desvíos de decenas de
   metros). Devuelve el punto proyectado y su distancia en km. */
function projectOnSegmentKm(lng, lat, a, b) {
  var kx = 111.32 * Math.cos(lat * Math.PI / 180); /* km por grado de longitud */
  var ky = 110.57; /* km por grado de latitud */
  var x = lng * kx, y = lat * ky;
  var x1 = a[0] * kx, y1 = a[1] * ky;
  var x2 = b[0] * kx, y2 = b[1] * ky;
  var dx = x2 - x1, dy = y2 - y1;
  var len2 = dx * dx + dy * dy;
  var t = len2 > 0 ? ((x - x1) * dx + (y - y1) * dy) / len2 : 0;
  if (t < 0) t = 0; else if (t > 1) t = 1;
  var px = x1 + t * dx, py = y1 + t * dy;
  return { point: [px / kx, py / ky], distKm: Math.sqrt((x - px) * (x - px) + (y - py) * (y - py)) };
}

/* Punto de la ruta más cercano a la posición: índice del segmento,
   distancia en km y punto proyectado sobre la ruta. */
function nearestOnRoute(lng, lat) {
  var coords = (currentRouteInfo && currentRouteInfo.geometry && currentRouteInfo.geometry.coordinates) || [];
  if (!coords.length) return { index: 0, distKm: Infinity, point: [lng, lat] };
  if (coords.length === 1) {
    return { index: 0, distKm: distanceKm(lng, lat, coords[0][0], coords[0][1]), point: coords[0].slice() };
  }
  var best = { index: 0, distKm: Infinity, point: coords[0].slice() };
  for (var i = 0; i + 1 < coords.length; i++) {
    var pr = projectOnSegmentKm(lng, lat, coords[i], coords[i + 1]);
    if (pr.distKm < best.distKm) best = { index: i, distKm: pr.distKm, point: pr.point };
  }
  return best;
}

/* Distancia por la ruta desde la proyección hasta un vértice dado
   (para lo que falta: hasta el último vértice; para el giro: hasta
   el vértice de la maniobra). */
function distanceAlongRoute(near, targetIndex) {
  var coords = (currentRouteInfo && currentRouteInfo.geometry && currentRouteInfo.geometry.coordinates) || [];
  if (!coords.length || !near.point) return 0;
  var last = coords.length - 1;
  var target = Math.max(0, Math.min(targetIndex, last));
  if (target <= near.index) {
    return distanceKm(near.point[0], near.point[1], coords[target][0], coords[target][1]);
  }
  var total = distanceKm(near.point[0], near.point[1], coords[near.index + 1][0], coords[near.index + 1][1]);
  for (var i = near.index + 1; i < target; i++) {
    total += distanceKm(coords[i][0], coords[i][1], coords[i + 1][0], coords[i + 1][1]);
  }
  return total;
}

/* Primer paso cuya maniobra está por delante de la posición actual. */
function nextStepFor(segIndex) {
  var steps = (currentRouteInfo && currentRouteInfo.steps) || [];
  for (var i = 0; i < steps.length; i++) {
    if (steps[i].index >= segIndex) return steps[i];
  }
  return null;
}

/* Formato de distancias de la barra (como en las tarjetas: coma
   decimal, "M" por debajo de 1 km). */
function fmtNavDist(km) {
  if (km == null || !isFinite(km)) return '';
  if (km < 1) return String(Math.max(0, Math.round(km * 1000 / 10) * 10)) + ' M';
  return km.toFixed(1).replace('.', ',') + ' KM';
}
function fmtNavMin(mins) {
  mins = Math.max(0, Math.round(mins || 0));
  if (mins < 60) return String(mins) + ' MIN';
  return Math.floor(mins / 60) + ' H ' + String(mins % 60) + ' MIN';
}

/* Actualizar la barra de navegación desde la posición actual: la
   siguiente indicación (con la distancia a ese giro) y lo que falta
   (distancia por la ruta y tiempo proporcional a la duración total). */
function updateNavBar(lng, lat) {
  if (!navActive || !currentRouteInfo) return;
  var coords = (currentRouteInfo.geometry && currentRouteInfo.geometry.coordinates) || [];
  if (!coords.length) return;
  var near = nearestOnRoute(lng, lat);
  var remainKm = distanceAlongRoute(near, coords.length - 1);
  var totalKm = (currentRouteInfo.distance || 0) / 1000;
  var totalMin = (currentRouteInfo.duration || 0) / 60;
  var remainMin = totalKm > 0 ? remainKm / totalKm * totalMin : 0;
  var step = nextStepFor(near.index);
  var mEl = $('nav-maneuver'), dEl = $('nav-maneuver-dist'), rEl = $('nav-remaining');
  if (!mEl || !dEl || !rEl) return;
  if (step) {
    var stepKm = distanceAlongRoute(near, step.index);
    /* A menos de 15 m del giro, mostrar el siguiente (la maniobra ya
       está encima y la indicación siguiente es la útil). */
    if (stepKm < 0.015) {
      var steps = currentRouteInfo.steps;
      var idx = steps.indexOf(step);
      if (idx >= 0 && idx + 1 < steps.length) {
        step = steps[idx + 1];
        stepKm = distanceAlongRoute(near, step.index);
      }
    }
    mEl.textContent = step.instruction || 'SIGUE LA RUTA';
    dEl.textContent = stepKm > 0 ? 'EN ' + fmtNavDist(stepKm) : '';
  } else {
    mEl.textContent = 'SIGUE LA RUTA';
    dEl.textContent = '';
  }
  rEl.textContent = 'QUEDAN ' + fmtNavDist(remainKm) + ' · ~' + fmtNavMin(remainMin);
}

/* Entrar al modo navegación: exige ruta trazada y ubicación. Sin
   ubicación guardada se pide una posición nueva; si no llega (sin
   permiso o sin señal) se avisa y NO se entra al modo. */
function startNavigation() {
  if (navActive) return;
  if (!currentRouteInfo || !currentRouteGeometry || !navDest) {
    noteMap('PRIMERO TRAZA UNA RUTA CON CÓMO LLEGAR.', false);
    return;
  }
  var begin = function () {
    if (!userLocation) {
      noteMap('SIN UBICACIÓN GPS: NO SE PUEDE NAVEGAR. ACTIVA LA UBICACIÓN Y REINTENTA.', false);
      return;
    }
    navActive = true;
    var wrap = $('map-wrap');
    if (wrap) wrap.classList.add('navigating');
    /* 0.15.2: la clase también va en #app (esconde el post-it de reabrir
       mientras se navega: la barra ocupa esa esquina). */
    var appEl = $('app');
    if (appEl) appEl.classList.add('navigating');
    var bar = $('nav-bar');
    if (bar) bar.hidden = false;
    if (map) {
      /* 0.15.2: al iniciar, zoom más cercano (17) e inclinación 55°,
         como en Google Maps. */
      try { map.jumpTo({ center: userLocation, zoom: Math.max(map.getZoom(), 17), pitch: 55 }); } catch (e) { /* Sin mapa: seguir. */ }
    }
    updateNavBar(userLocation[0], userLocation[1]);
    try {
      navWatchId = navigator.geolocation.watchPosition(function (pos) {
        if (pos && pos.coords) onNavPosition(pos);
      }, function () {
        /* El GPS falló en marcha: salir del modo sin borrar la ruta. */
        if (navActive) {
          noteMap('SE PERDIÓ LA UBICACIÓN GPS: NAVEGACIÓN DETENIDA.', false);
          stopNavigation();
        }
      }, { enableHighAccuracy: true, maximumAge: 1000, timeout: 15000 });
    } catch (e) {
      navActive = false;
      if (wrap) wrap.classList.remove('navigating');
      if (appEl) appEl.classList.remove('navigating');
      if (bar) bar.hidden = true;
      noteMap('SIN UBICACIÓN GPS: NO SE PUEDE NAVEGAR.', false);
      return;
    }

  };
  if (userLocation) { begin(); return; }
  if (!('geolocation' in navigator)) {
    noteMap('ESTE NAVEGADOR NO DA UBICACIÓN GPS: NO SE PUEDE NAVEGAR.', false);
    return;
  }
  try {
    navigator.geolocation.getCurrentPosition(function (pos) {
      if (pos && pos.coords) {
        /* Misma regla que onUserLocation: precisión mayor a 1000 m no
           es posición real y no sirve para navegar. */
        if (pos.coords.accuracy && pos.coords.accuracy > 1000) {
          noteMap('TU UBICACIÓN ES APROXIMADA: NO SE PUEDE NAVEGAR SIN UBICACIÓN PRECISA.', false);
          return;
        }
        userLocation = [pos.coords.longitude, pos.coords.latitude];
        begin();
      } else {
        noteMap('SIN UBICACIÓN GPS: NO SE PUEDE NAVEGAR. ACTIVA LA UBICACIÓN Y REINTENTA.', false);
      }
    }, function () {
      noteMap('SIN UBICACIÓN GPS: NO SE PUEDE NAVEGAR. ACTIVA LA UBICACIÓN Y REINTENTA.', false);
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  } catch (e) {
    noteMap('SIN UBICACIÓN GPS: NO SE PUEDE NAVEGAR.', false);
  }
}

/* Cada posición del seguimiento: centrar el mapa, actualizar la
   barra, detectar la llegada (~30 m) y el desvío (> 50 m). */
function onNavPosition(pos) {
  if (!navActive || !currentRouteInfo || !navDest) return;
  var c = pos.coords;
  /* Ubicación aproximada (> 1000 m): no sirve para seguir la ruta. */
  if (c.accuracy && c.accuracy > 1000) return;
  var lng = c.longitude, lat = c.latitude;
  userLocation = [lng, lat];
  lastGpsAccuracy = (c.accuracy != null ? c.accuracy : null);
  if (map) {
    /* 0.15.2: el seguimiento mantiene el zoom cercano (17) y la
       inclinación 55° de Google Maps. */
    try { map.jumpTo({ center: userLocation, zoom: Math.max(map.getZoom(), 17), pitch: 55 }); } catch (e) { /* Sin mapa: seguir. */ }
  }
  /* Llegada: a ~30 m del destino en línea recta. */
  if (distanceKm(lng, lat, navDest.lng, navDest.lat) <= 0.03) {
    var mEl = $('nav-maneuver'), dEl = $('nav-maneuver-dist'), rEl = $('nav-remaining');
    if (mEl) mEl.textContent = 'LLEGASTE';
    if (dEl) dEl.textContent = '';
    if (rEl) rEl.textContent = 'A TU DESTINO' + (navDest.title ? ' · ' + navDest.title : '');

    stopNavigation({ arrived: true });
    return;
  }
  var near = nearestOnRoute(lng, lat);
  /* Desvío: más de 50 m de la ruta → re-ruta desde aquí, con una sola
     petición en vuelo y pausa mínima de 10 s entre re-rutas. */
  if (near.distKm > 0.05) {
    var now = Date.now();
    if (!navRerouting && now - navLastRerouteAt >= 10000) {
      navRerouting = true;
      navLastRerouteAt = now;
      requestRoute(navDest, function () {
        navRerouting = false;
        if (navActive && userLocation) updateNavBar(userLocation[0], userLocation[1]);
      }, function (msg) {
        navRerouting = false;
        if (msg) noteMap(msg, false);
      });
    }
  }
  updateNavBar(lng, lat);
}

/* Salir del modo navegación (SALIR, llegada o CANCELAR RUTA): limpia
   el seguimiento y esconde la barra. La ruta SE QUEDA dibujada hasta
   que el usuario la quite con CANCELAR RUTA; el botón "NAVEGAR EN LA
   APP" de la sección de ruta sigue disponible para retomarla. */
function stopNavigation(opts) {
  opts = opts || {};
  if (navWatchId != null) {
    try { navigator.geolocation.clearWatch(navWatchId); } catch (e) { /* Sin GPS: seguir. */ }
    navWatchId = null;
  }
  navActive = false;
  navRerouting = false;
  var wrap = $('map-wrap');
  if (wrap) wrap.classList.remove('navigating');
  var appEl = $('app');
  if (appEl) appEl.classList.remove('navigating');
  var bar = $('nav-bar');
  if (bar) bar.hidden = true;
  /* 0.15.2: al salir se vuelve a la vista plana (pitch 0). */
  if (map) {
    try { map.jumpTo({ pitch: 0 }); } catch (e) { /* Sin mapa: seguir. */ }
  }

}

function openMapApps(m) {
  var box = $('map-apps');
  if (m.lat == null || m.lng == null) {
    if (m.place) {
      var q = encodeURIComponent(m.place);
      $('link-gmaps').href = 'https://www.google.com/maps/dir/?api=1&destination=' + q;
      $('link-amaps').href = 'https://maps.apple.com/?daddr=' + q;
      $('link-waze').href = 'https://waze.com/ul?q=' + q;
      box.hidden = false;
      return;
    }
    noteInline('note-panel', 'ESTA MISIÓN NO TIENE LUGAR: ASÍGNALE UNO PARA ABRIR LA RUTA EN OTRA APP.');
    return;
  }
  var dest = m.lat + ',' + m.lng;
  $('link-gmaps').href = 'https://www.google.com/maps/dir/?api=1&destination=' + dest;
  $('link-amaps').href = 'https://maps.apple.com/?daddr=' + dest;
  $('link-waze').href = 'https://waze.com/ul?ll=' + dest + '&navigate=yes';
  box.hidden = false;
}

/* ---------------- Formulario de misión ---------------- */
/* Opciones del selector de categoría del formulario, desde las
   categorías del usuario (0.1.0): las fijas ya no van en el HTML. */
/* ---------------- XP del sistema (0.15.1) ----------------
 * El usuario nunca escribe el XP: lo calcula el sistema. Base por tipo
 * (Casa 10, Compras 15, resto 50) + distancia (+5 XP/km, tope +50) +
 * novedad (primera vez en ese lugar x2; repetir, la mitad cada vez,
 * mínimo 10% según las completadas en localStorage). El XP completo
 * solo se cobra con foto o ubicación verificada al completar; sin
 * verificar, solo la base mínima. Doble XP solo en eventos del sistema
 * (catalogRef kind 'event'). Los encargos (50–150), misiones bonus
 * (100–300) y eventos (50–100) llevan su XP determinista de sistema
 * al aceptarse, nunca escrito por el usuario.
 * Pendiente de backend (documentado, no fingido): historial entre
 * dispositivos, anti-farming en servidor, almacenamiento y verificación
 * de fotos, eventos del sistema servidos por servidor. */
var XP_BASE_CASA = 10;
var XP_BASE_COMPRAS = 15;
var XP_BASE_GENERICA = 50;
var XP_DIST_PER_KM = 5;
var XP_DIST_CAP = 50;

function xpBaseForType(type) {
  if (type === 'casa') return XP_BASE_CASA;
  if (type === 'lista-de-compras') return XP_BASE_COMPRAS;
  return XP_BASE_GENERICA; /* Principales, secundarias (encargos) y resto. */
}
function placeKeyForXp(lat, lng, place) {
  if (lat != null && lng != null) return 'geo:' + lat.toFixed(3) + ',' + lng.toFixed(3);
  if (place) return 'nombre:' + String(place).trim().toLowerCase();
  return '';
}
function xpNoveltyMultiplier(lat, lng, place, excludeId) {
  var key = placeKeyForXp(lat, lng, place);
  if (!key) return 1;
  var n = 0;
  missions.forEach(function (m) {
    if (!m.completed || (excludeId && m.id === excludeId)) return;
    if (placeKeyForXp(m.lat, m.lng, m.place) === key) n++;
  });
  if (n === 0) return 2;
  return Math.max(0.1, Math.pow(0.5, n));
}
function xpDistanceBonus(lat, lng) {
  if (lat == null || lng == null || !userLocation) return 0;
  var km = distanceKm(userLocation[0], userLocation[1], lng, lat);
  return Math.min(XP_DIST_CAP, Math.round(km * XP_DIST_PER_KM));
}
/* XP asignado por el sistema a una misión (potencial, antes de completar). */
function calcMissionXp(type, lat, lng, place, opts) {
  opts = opts || {};
  var base = xpBaseForType(type);
  var dist = xpDistanceBonus(lat, lng);
  var mult = xpNoveltyMultiplier(lat, lng, place, opts.excludeId);
  return { total: Math.round((base + dist) * mult), base: base, dist: dist, mult: mult };
}
/* Encargo 50–150 XP, determinista por lugar + plantilla. */
function errandXpFor(place, template) {
  return 50 + (hashStr(place.id + ':' + template.id) % 101);
}
/* XP que cuenta una misión: si ya se completó, lo cobrado al completarla
   (con verificación); si no, su XP asignado por el sistema. */
function displayXp(m) {
  if (!m) return XP_PER_MISSION;
  if (m.completed && m.xpAwarded != null) return m.xpAwarded;
  return m.xp || XP_PER_MISSION;
}
/* Verificación en demo (0.15.1): foto adjunta a la misión, o GPS a
   1 km o menos del lugar al completar. Sin lugar ni foto, la app no
   puede verificarlo: se cobra la base mínima. */
function missionVerifiedAtCompletion(m) {
  if (getMissionPhoto(m)) return true;
  if (m.lat != null && m.lng != null && userLocation) {
    if (distanceKm(userLocation[0], userLocation[1], m.lng, m.lat) <= 1) return true;
  }
  return false;
}
/* Cobra el XP al completar: verificado cobra el XP asignado (doble si
   es evento del sistema); sin verificar, solo la base mínima del tipo. */
function awardCompletionXp(m) {
  var verified = missionVerifiedAtCompletion(m);
  m.verified = verified;
  if (!verified) { m.xpAwarded = xpBaseForType(m.type); return m.xpAwarded; }
  var awarded = m.xp || XP_PER_MISSION;
  if (m.catalogRef && m.catalogRef.kind === 'event') awarded *= 2;
  m.xpAwarded = awarded;
  return awarded;
}

/* ---------------- Editor de lista de compras del formulario (0.15.1) ----------------
 * Al elegir Lista de Compras, la descripción se sustituye por este
 * editor: casillas marcables por artículo, barra de progreso y añadir
 * artículos al Botín. Los artículos se conservan si se cambia de tipo
 * y se vuelve en la misma sesión de edición. */
var formLootItems = []; /* [{ name, done }] de la sesión del formulario. */

function renderFormLoot() {
  var doneCount = formLootItems.filter(function (it) { return it.done; }).length;
  $('form-loot-count').textContent = 'BOTÍN ' + doneCount + '/' + formLootItems.length;
  $('form-loot-fill').style.width = (formLootItems.length ? (doneCount / formLootItems.length * 100) : 0) + '%';
  var ul = $('form-loot-list');
  ul.innerHTML = '';
  formLootItems.forEach(function (item, idx) {
    var li = document.createElement('li');
    li.className = 'loot-item' + (item.done ? ' checked' : '');
    var cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = !!item.done;
    cb.setAttribute('aria-label', item.name);
    cb.addEventListener('change', function () { item.done = cb.checked; renderFormLoot(); });
    var span = document.createElement('span');
    span.textContent = item.name;
    var del = document.createElement('button');
    del.type = 'button';
    del.className = 'loot-del';
    del.textContent = '✕';
    del.setAttribute('aria-label', 'Quitar ' + item.name);
    del.addEventListener('click', function () { formLootItems.splice(idx, 1); renderFormLoot(); });
    li.appendChild(cb);
    li.appendChild(span);
    li.appendChild(del);
    ul.appendChild(li);
  });
}
function addFormLootItem() {
  var input = $('form-loot-new');
  var name = (input.value || '').trim();
  if (!name) return;
  formLootItems.push({ name: name, done: false });
  input.value = '';
  renderFormLoot();
  updateFormXp();
}
function updateFormLootVisibility() {
  var isShopping = $('form-type').value === 'lista-de-compras';
  $('form-loot').hidden = !isShopping;
  $('form-desc-label').hidden = isShopping;
  if (isShopping) renderFormLoot();
}
/* XP calculado que muestra el formulario (no editable). */
function updateFormXp() {
  var v = $('form-xp-value');
  var d = $('form-xp-detail');
  if (!v) return 0;
  var lat = null, lng = null;
  if (placePick && placePick.lat != null) { lat = placePick.lat; lng = placePick.lng; }
  var id = $('form-id').value || null;
  var calc = calcMissionXp($('form-type').value, lat, lng, $('form-place').value.trim(), { excludeId: id });
  v.textContent = '+' + calc.total + ' XP';
  if (d) {
    var parts = ['BASE ' + calc.base];
    if (calc.dist) parts.push('DISTANCIA +' + calc.dist);
    if (calc.mult === 2) parts.push('PRIMERA VEZ ×2');
    else if (calc.mult < 1) parts.push('REPETIDO ×' + calc.mult);
    parts.push('EL XP COMPLETO SE COBRA CON FOTO O UBICACIÓN VERIFICADA AL COMPLETAR');
    d.textContent = parts.join(' · ');
  }
  return calc.total;
}

function renderFormTypeOptions() {
  var sel = $('form-type');
  sel.innerHTML = '';
  categories.forEach(function (c) {
    /* 0.5.0: las categorías ocultas no aparecen en el selector del formulario. */
    if (c.hidden) return;
    var opt = document.createElement('option');
    opt.value = c.id;
    opt.textContent = c.name.toUpperCase();
    sel.appendChild(opt);
  });
}

function openForm(m, presetType) {
  /* 0.14.0: la hoja normal nunca es flotante (la flotante solo se abre
     desde el mapa o la lupa, con openFormWithPlace + punto). */
  clearFloatingForm();
  placePick = null;
  $('place-suggestions').innerHTML = '';
  noteInline('note-form', '');
  renderFormTypeOptions();
  if (m) {
    $('form-title').textContent = 'EDITAR MISIÓN';
    $('form-id').value = m.id;
    $('form-title-input').value = m.title;
    $('form-type').value = m.type;
    $('form-due').value = m.due || '';
    $('form-due-time').value = m.dueTime || ''; /* 0.10.0: hora de la misión programada. */
    $('form-desc').value = m.desc || '';
    $('form-place').value = m.place || '';
    /* 0.15.1: el Botín de una misión de compras se edita aquí mismo. */
    formLootItems = (m.items || []).map(function (it) { return { name: it.name, done: !!it.done }; });
    if (m.lat != null && m.lng != null) {
      placePick = { name: m.place || '', lat: m.lat, lng: m.lng };
    }
  } else {
    $('form-title').textContent = 'NUEVA MISIÓN';
    $('form-id').value = '';
    $('form-title-input').value = '';
    /* 0.15.1: presetType preselecciona el tipo (la tarjeta de Casa abre
       el formulario con Casa). Por defecto, Misiones Principales (0.1.0). */
    $('form-type').value = presetType || 'misiones-principales';
    formLootItems = [];
    $('form-due').value = '';
    $('form-due-time').value = ''; /* 0.10.0 */
    $('form-desc').value = '';
    $('form-place').value = '';
  }
  updateFormLootVisibility();
  updateFormXp();
  $('mission-form-wrap').hidden = false;
  refreshOverlayState();
  /* 0.2.0: el formulario es una hoja fija; no hay scroll de página. */
}

function closeForm() {
  pendingPinForm = null; /* 0.15.11: ya no hay formulario al que aplicar una inversa tardía. */
  clearFloatingForm();
  $('mission-form-wrap').hidden = true;
  $('place-suggestions').innerHTML = '';
  refreshOverlayState();
}

/* Tarjeta flotante (0.14.0): la misma hoja del formulario, anclada
   sobre el punto tocado en el mapa. Arriba del punto si cabe; si no,
   debajo; siempre dentro del viewport (con 12 px de margen). En móvil
   la tarjeta mide como mucho 360 px de ancho y su alto se limita con
   scroll vertical interno, sin scroll horizontal. Los estilos en línea
   mandan sobre las reglas de .sheet (también sobre la centrada de
   escritorio); closeForm/openForm los limpian al salir del modo. */
function showFormFloating(anchor) {
  var sheet = $('mission-form-wrap');
  if (!sheet || !anchor) return;
  var vw = window.innerWidth || 390;
  var vh = window.innerHeight || 844;
  /* 0.15.9: el ancho/alto VISIBLES (visualViewport) mandan sobre
     innerWidth/innerHeight: en iOS Safari el viewport de layout puede
     ensancharse por el cajón del menú fuera de pantalla y la hoja
     flotante quedaba corrida a la derecha; y su fondo bajaba detrás
     de la píldora inferior (el botón GUARDAR quedaba tapado). */
  var vv = window.visualViewport || null;
  var vwVis = (vv && vv.width) || vw;
  var vhVis = (vv && vv.height) || vh;
  var w = Math.min(360, vwVis - 24);
  sheet.classList.add('form-floating');
  sheet.style.width = w + 'px';
  sheet.style.maxWidth = 'none';
  var left = anchor.x - w / 2;
  if (left < 12) left = 12;
  if (left > vwVis - w - 12) left = vwVis - w - 12;
  sheet.style.left = left + 'px';
  sheet.style.right = 'auto';
  sheet.style.bottom = 'auto';
  sheet.style.transform = 'none';
  sheet.style.margin = '0';
  /* 0.15.9: el fondo de la hoja no baja de bottomLimit: en teléfono
     la píldora inferior ocupa 12 px + ~68 px (su borde superior está
     a ~80 px del fondo); 84 px deja la hoja entera por encima de
     ella, con el botón GUARDAR alcanzable. En ancho (rail vertical,
     sin píldora abajo) el límite es 12 px. */
  var bottomLimit = vwVis < 768 ? vhVis - 84 : vhVis - 12;
  var r = sheet.getBoundingClientRect();
  var h = (r && r.height) || 0;
  var top = anchor.y - h - 14;
  if (top < 12) top = anchor.y + 14;
  if (top < 12) top = 12;
  if (h > 0 && top + h > bottomLimit) top = Math.max(12, bottomLimit - h);
  /* La hoja mide al menos 200 px: si el punto está tan abajo que ni
     200 px caben sobre la píldora, la hoja sube. */
  if (top + 200 > bottomLimit) top = Math.max(12, bottomLimit - 200);
  sheet.style.top = top + 'px';
  sheet.style.maxHeight = Math.max(200, Math.min(vhVis - 24, 640, bottomLimit - top)) + 'px';
}
function clearFloatingForm() {
  var sheet = $('mission-form-wrap');
  if (!sheet) return;
  sheet.classList.remove('form-floating');
  sheet.style.width = '';
  sheet.style.maxWidth = '';
  sheet.style.left = '';
  sheet.style.right = '';
  sheet.style.top = '';
  sheet.style.bottom = '';
  sheet.style.transform = '';
  sheet.style.margin = '';
  sheet.style.maxHeight = '';
}

function saveForm(e) {
  e.preventDefault();
  var id = $('form-id').value;
  var title = $('form-title-input').value.trim();
  var type = $('form-type').value;
  var due = $('form-due').value || '';
  /* 0.10.0: hora opcional de la misión programada (input nativo
     type="time"); sin fecha, la hora no se guarda: no significa nada sola. */
  var dueTime = $('form-due-time').value || '';
  if (!due) dueTime = '';
  var desc = $('form-desc').value.trim();
  var placeName = $('form-place').value.trim();
  var m = id ? getMission(id) : null;

  /* 0.15.10: finish guarda texto Y coordenadas juntos (invariante: el
     texto del lugar y las coordenadas siempre coinciden) y el aviso de
     aproximado queda guardado en la misión (m.approx) para mostrarse en
     el panel, la lista y la tarjeta del mapa. placeText/approx solo se
     apartan de placeName/false cuando hay que conservar el lugar viejo. */
  var finish = function (lat, lng, placeText, approx) {
    if (placeText == null) placeText = placeName;
    /* 0.15.1: el XP lo calcula el sistema al guardar (base por tipo +
       distancia + novedad, con las coordenadas finales); el formulario
       no lleva campo de XP. Una completada que se edita conserva su XP
       ya cobrado. */
    var xp = (m && m.completed) ? (m.xp || XP_PER_MISSION)
      : calcMissionXp(type, lat, lng, placeText, { excludeId: id || null }).total;
    var lootCopy = function () { return formLootItems.map(function (it) { return { name: it.name, done: !!it.done }; }); };
    if (m) {
      m.title = title; m.type = type; m.xp = xp; m.due = due; m.dueTime = dueTime; m.desc = desc;
      m.place = placeText; m.lat = lat; m.lng = lng; m.approx = !!approx;
      if (type === 'lista-de-compras') m.items = lootCopy();
    } else {
      m = {
        id: uid(), title: title, type: type, xp: xp, place: placeText,
        lat: lat, lng: lng, approx: !!approx, due: due, dueTime: dueTime, desc: desc, completed: false,
        hidden: false, /* 0.4.0: las nuevas nacen visibles. */
        createdAt: Date.now(),
        items: type === 'lista-de-compras' ? lootCopy()
          : (title.toLowerCase() === SUPER_TITLE.toLowerCase() ? [] : null)
      };
      missions.push(m);
    }
    saveMissions();
    closeForm();
    renderAll();
    selectMission(m.id, true, true);
  };

  if (!placeName) { finish(null, null, '', false); return; }
  /* 0.15.8: si hay un pick con coordenadas se usa SIEMPRE. El pick solo
     existe si el campo no se editó desde que se eligió (al teclear se
     invalida, F2; y al elegir, el campo se pone al nombre del retrieve,
     F1): ya no hace falta la comparación exacta de texto, que era la
     que fallaba cuando suggest y retrieve daban nombres distintos y
     hacía caer a v5 (la misión quedaba en el centro de la calle).
     Solo sin pick se resuelve el texto, con Search Box primero y v5
     después; un pick bueno nunca se re-geocodifica con v5. */
  if (placePick && placePick.lat != null && placePick.lng != null) {
    finish(placePick.lat, placePick.lng, placeName, !!placePick.approx);
    return;
  }
  /* Resolver el lugar escrito: solo coordenadas reales de la API. */
  resolvePlaceByText(placeName, function (res) {
    if (!res) {
      /* 0.15.10: al EDITAR, si el texto nuevo no se ubica, NO se guarda
         el texto nuevo con el pin viejo (eso dejaba texto y coordenadas
         desacoplados: el mapa mostraba un lugar y el cuadro otro, y la
         navegación iba al pin viejo). Se conserva el LUGAR VIEJO
         completo (texto + coordenadas) y se avisa en el panel; los
         demás campos editados sí se guardan. Solo una misión nueva (o
         sin pin previo) se guarda sin coordenadas. */
      if (m && m.lat != null && m.lng != null) {
        finish(m.lat, m.lng, m.place, !!m.approx);
        /* La misión ya se guardó y su panel está abierto: el aviso va ahí. */
        noteInline('note-panel', 'NO SE PUDO UBICAR "' + placeName + '". EL LUGAR QUEDÓ COMO ESTABA ("' + (m.place || 'SIN LUGAR') + '").' + (mapboxErrorText() ? ' ' + mapboxErrorText() + '.' : ''));
        return;
      }
      var geoMsg = !getMapboxKey()
        ? 'SIN TU LLAVE DE MAPBOX NO SE PUEDE GEOCODIFICAR "' + placeName + '". AGRÉGALA EN API KEY; LA MISIÓN SE GUARDA SIN COORDENADAS.'
        : (mapboxErrorText()
          ? mapboxErrorText() + '. LA MISIÓN SE GUARDA SIN COORDENADAS; REVISA TU LLAVE O EL PLAN DE MAPBOX.'
          : 'NO SE ENCONTRÓ EL LUGAR "' + placeName + '" EN MAPBOX. LA MISIÓN SE GUARDA SIN COORDENADAS; ELIGE UNA SUGERENCIA O PRUEBA OTRO NOMBRE.');
      finish(null, null, placeName, false);
      /* La misión ya se guardó y su panel está abierto: el aviso va ahí. */
      noteInline('note-panel', geoMsg);
      return;
    }
    if (res.approx) {
      /* 0.15.10: se guarda el NOMBRE resuelto (canónico), no el texto
         crudo tecleado: texto y coordenadas siempre coinciden. */
      finish(res.lat, res.lng, res.name || placeName, true);
      /* La misión ya se guardó y su panel está abierto: el aviso va ahí. */
      noteInline('note-panel', 'UBICACIÓN APROXIMADA (CENTRO DE CALLE O LOCALIDAD): REVISA EL PIN EN EL MAPA ANTES DE GUARDAR.');
      return;
    }
    finish(res.lat, res.lng, res.name || placeName, false);
  });
}

/* Búsqueda de lugar en vivo mientras se escribe (negocios reales de la zona). */
/* Hace visible la lista de sugerencias dentro de la hoja (0.2.1,
   reporte de Alex: la lista "se va por debajo de los menús"): la hoja
   del formulario tiene max-height + overflow-y:auto y el campo de lugar
   está cerca del fondo del formulario, así que al llenarse la lista
   sus últimos elementos quedaban por debajo del área visible de la
   hoja, en la zona de la barra inferior (medido: con 3 sugerencias, la
   tercera caía fuera de la hoja y el hit-test daba la barra inferior,
   no el elemento). scrollIntoView desplaza SOLO la hoja (su ancestro
   con scroll); la página no tiene scroll en la 0.2.0, así que no mueve
   nada más. Junto con la hoja a z-index 960 (ver .sheet), la lista
   queda por encima de todos los menús y tocable. */
function revealPlaceSuggestions() {
  var ul = $('place-suggestions');
  if (!ul || !ul.children.length) return;
  try { ul.scrollIntoView({ block: 'nearest' }); } catch (e) { /* Sin scroll si el navegador no lo soporta. */ }
}
var placeDebounce = null;
function onPlaceInput() {
  var q = $('form-place').value.trim();
  var ul = $('place-suggestions');
  clearTimeout(placeDebounce);
  /* 0.15.8: al teclear, el pick anterior ya no corresponde al texto:
     se invalida para que un pick viejo no sobreviva a un texto nuevo
     (antes el pick sobrevivía y el guardado lo ignoraba por desajuste
     de nombre y re-geocodificaba con v5). */
  placePick = null;
  if (q.length < 3) { ul.innerHTML = ''; return; }
  placeDebounce = setTimeout(function () {
    searchPlaces(q, function (results) {
      ul.innerHTML = '';
      if (!results.length) {
        /* Sin negocios: probar el geocodificador (direcciones de la zona). */
        geocode(q, function (geoResults) {
          ul.innerHTML = '';
          if (!geoResults.length) {
            /* 0.15.8: si Mapbox falló (límite de cuenta, sin acceso), se
               dice claro en vez de un "sin resultados" que esconde la
               causa. */
            var mbErr = mapboxErrorText();
            ul.innerHTML = '<li>' + (mbErr ? esc(mbErr) + '. ' : '') + 'Sin resultados reales a menos de 30 km para "' + esc(q) + '".</li>';
            revealPlaceSuggestions();
            return;
          }
          geoResults.forEach(function (r) {
            /* 0.15.2: dirección completa + distancia + marca de
               aproximado, igual que en la lupa. */
            var approx = isApproxGeocodeResult(r);
            var dist = searchDistanceText(r.lat, r.lng);
            var sub = r.name + (dist ? ' · ' + dist : '') + (approx ? ' · UBICACIÓN APROXIMADA' : '');
            var li = document.createElement('li');
            li.innerHTML = esc(r.short) + '<small>' + esc(sub) + '</small>';
            li.addEventListener('click', function () {
              $('form-place').value = r.name;
              placePick = { name: r.name, lat: r.lat, lng: r.lng, approx: approx };
              ul.innerHTML = '';
              if (approx) {
                noteInline('note-form', 'UBICACIÓN APROXIMADA (CENTRO DE CALLE O LOCALIDAD): REVISA EL PIN EN EL MAPA ANTES DE GUARDAR.');
              } else {
                noteInline('note-form', '');
              }
              updateFormXp();
            });
            ul.appendChild(li);
          });
          revealPlaceSuggestions();
        });
        return;
      }
      results.forEach(function (r) {
        /* 0.15.2: dirección completa + distancia (la de Search Box). */
        var sub = r.address;
        var dist = searchDistanceTextM(r.distanceM);
        if (dist) sub += ' · ' + dist;
        var li = document.createElement('li');
        li.innerHTML = esc(r.name) + '<small>' + esc(sub) + '</small>';
        li.addEventListener('click', function () {
          $('form-place').value = r.name + ', ' + r.address;
          ul.innerHTML = '<li>Ubicando "' + esc(r.name) + '"…</li>';
          retrievePlace(r.mapbox_id, function (place) {
            if (place) {
              placePick = { name: place.name + ', ' + place.address, lat: place.lat, lng: place.lng, approx: false };
              /* 0.15.8: el campo se pone al nombre del RETRIEVE (el mismo
                 que placePick.name). Antes quedaba con el nombre del
                 SUGGEST y al guardar el desajuste hacía caer a v5: la
                 misión quedaba en el centro de la calle. */
              $('form-place').value = placePick.name;
              noteInline('note-form', '');
            } else {
              placePick = null;
              noteInline('note-form', 'NO SE PUDO UBICAR "' + r.name + '". ELIGE OTRO LUGAR.' + (mapboxErrorText() ? ' ' + mapboxErrorText() + '.' : ''));
            }
            ul.innerHTML = '';
          });
        });
        ul.appendChild(li);
      });
      revealPlaceSuggestions();
    });
  }, 350);
}

/* ---------------- Login Google: UNA sola autorización, persistente ----
 * (8 dic 2026) Antes había TRES inicios de sesión: el botón de Google
 * (identidad), otro consentimiento para el calendario y otro para Tasks;
 * y el token de calendario/Tasks vivía solo en memoria, así que cada
 * vez que se reabría la app había que volver a autorizar. Ahora es UNA
 * sola autorización con todos los permisos a la vez (openid, email,
 * perfil, calendar.readonly, tasks.readonly) y el token se guarda con
 * su expiración en este navegador: al recargar o reabrir, la sesión
 * sigue; si el token caducó, se renueva en silencio sin pedir nada,
 * salvo que Google haya revocado el permiso. El perfil se lee con el
 * mismo token (userinfo), sin un segundo login. */

var GOOGLE_SCOPES = 'openid email profile https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/tasks.readonly';
var GOOGLE_TOKEN_STORAGE = 'misiones:gtoken';

/* Guarda el token con su expiración (1 min de margen). */
function saveGoogleToken(resp) {
  if (!resp || !resp.access_token) return;
  calAccessToken = resp.access_token;
  var expiresIn = (resp.expires_in || 3600) * 1000;
  try {
    localStorage.setItem(GOOGLE_TOKEN_STORAGE, JSON.stringify({
      access_token: resp.access_token,
      expires_at: Date.now() + expiresIn - 60000
    }));
  } catch (e) { /* Token solo en memoria si no se puede guardar. */ }
}

function loadGoogleToken() {
  try {
    var raw = localStorage.getItem(GOOGLE_TOKEN_STORAGE);
    if (!raw) return null;
    var t = JSON.parse(raw);
    if (!t || !t.access_token || !t.expires_at) return null;
    return t;
  } catch (e) { return null; }
}

/* ¿Hay token vigente? Si sí, lo deja en calAccessToken para usarlo. */
function googleTokenValid() {
  var t = loadGoogleToken();
  if (!t) return false;
  if (Date.now() >= t.expires_at) return false;
  calAccessToken = t.access_token;
  return true;
}

function clearGoogleToken() {
  calAccessToken = null;
  try { localStorage.removeItem(GOOGLE_TOKEN_STORAGE); } catch (e) { /* Ignorar. */ }
}

/* Lee el perfil con el mismo token (sin otro login). */
function fetchGoogleProfile(done) {
  if (!calAccessToken) { if (done) done(); return; }
  fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: 'Bearer ' + calAccessToken }
  })
    .then(function (r) { return r.json(); })
    .then(function (data) {
      if (data && data.sub) {
        profile = {
          sub: data.sub,
          name: data.name || data.email || 'Usuario',
          email: data.email || '',
          picture: data.picture || ''
        };
        userId = data.sub;
        try { localStorage.setItem('misiones:profile', JSON.stringify(profile)); } catch (e) { /* Ignorar. */ }
        loadMissions();
        loadDismissedTitles(); /* 0.4.0: descartados del usuario que entra. */
        loadErrandState(); /* 0.12.0: ofertas y rechazos de encargos del usuario que entra. */
        loadReportedPlaces(); /* 0.14.0: lugares reportados del usuario que entra. */
        loadHome(); /* 0.5.0: casa del usuario que entra. */
        renderUserBox();
        renderAll();
        preloadSuggestions(); /* 0.2.0: insignias de importar con el conteo real. */

      }
      if (done) done();
    })
    .catch(function () { if (done) done(); });
}

/* Vuelve a estado sin sesión (misiones locales por usuario intactas en
   su clave; al volver a entrar se ven otra vez). */
function setLoggedOut(msg) {
  profile = null;
  userId = 'invitado';
  try { localStorage.removeItem('misiones:profile'); } catch (e) { /* Ignorar. */ }
  loadMissions();
  loadDismissedTitles(); /* 0.4.0: descartados del invitado. */
  loadErrandState(); /* 0.12.0: ofertas y rechazos de encargos del invitado. */
  loadReportedPlaces(); /* 0.14.0: lugares reportados del invitado. */
  loadHome(); /* 0.5.0: casa del invitado. */
  renderUserBox();
  renderAll();
  $('mission-panel').hidden = true;
  selectedId = null;
  if (msg) noteInline('note-google', msg);
}

function renderUserBox() {
  var up = $('user-profile');
  if (up) up.hidden = !profile;
  var un = $('user-name');
  if (un && profile) un.textContent = profile.name;
  var uph = $('user-photo');
  var fb = $('perfil-avatar-fallback');
  if (uph) {
    if (profile && profile.picture) {
      uph.src = profile.picture;
      uph.hidden = false;
      if (fb) fb.hidden = true;
    } else {
      uph.hidden = true;
      if (fb) fb.hidden = false;
    }
  }
  /* Avatar de la barra superior (0.2.0): foto si hay sesión, icono de
     persona si no. */
  var ap = $('avatar-photo');
  var ai = $('avatar-icon');
  if (ap) {
    if (profile && profile.picture) {
      ap.src = profile.picture;
      ap.hidden = false;
      if (ai) ai.hidden = true;
    } else {
      ap.hidden = true;
      if (ai) ai.hidden = false;
    }
  }
  /* La opción de conectar Google se ve cuando NO hay token vigente: sin
     sesión, o con la sesión caducada (para volver a autorizar sin
     pelear). 0.6.0: ya no es un botón rosa grande, es un enlace discreto
     en PERFIL; el id google-btn se conserva. */
  var gb = $('google-btn');
  if (gb) gb.hidden = googleTokenValid();
}

/* ---------------- Login Google (GIS): carga robusta ----------------
 * (8 dic 2026) El aviso anterior decía "(SIN CONEXIÓN)" aunque hubiera
 * red: solo comprobaba si `google` existía en DOMContentLoaded y en
 * window load, y nunca volvía a inyectar el script. En Safari de iPhone
 * el script puede fallar por un bloqueador de contenido (AdGuard,
 * 1Blocker) o un DNS con bloqueo de anuncios que bloquea
 * accounts.google.com, o por un fallo transitorio de red. Por eso ahora:
 * se reinyecta el script hasta 3 veces con espera creciente, se
 * distingue "sin internet" de "Google bloqueado", y hay botón de
 * reintento. El service worker NO intercepta peticiones cross-origin
 * (las deja pasar a red), así que no es la causa. */

var GIS_URL = 'https://accounts.google.com/gsi/client';
var GIS_MAX_ATTEMPTS = 3;
var gisState = 'idle'; /* idle | loading | ready | failed */
var gisAttempts = 0;

function gisReady() {
  return (typeof google !== 'undefined' && google.accounts && google.accounts.oauth2);
}

function hideNotice() {
  /* 0.15.1: sin aviso flotante que esconder; la nota inline de Google
     se limpia al reintentar desde PERFIL. */
  noteInline('note-google', '');
}

/* Visibilidad del botón de reintento: UNA sola fuente de verdad. El
   botón solo se ve cuando el inicio de sesión realmente falló
   (gisState === 'failed'). En cuanto GIS carga o el usuario ya inició
   sesión, se oculta. Antes cada función lo tocaba por su lado y el
   botón quedaba visible sin error; además la regla .btn con
   display:inline-block anulaba el atributo hidden (eso se arregló en
   styles.css con [hidden] { display: none !important; }). */
function renderGisRetry() {
  $('btn-gis-retry').hidden = (gisState !== 'failed');
}

/* Mensaje honesto: sin internet de verdad vs. script de Google bloqueado. */
function showGisFailed() {
  if (!navigator.onLine) {
    noteInline('note-google', 'SIN CONEXIÓN A INTERNET: EL INICIO DE SESIÓN CON GOOGLE NECESITA RED. REVISA TU CONEXIÓN Y TOCA REINTENTAR.');
  } else {
    noteInline('note-google', 'GOOGLE NO PUDO CARGAR EL INICIO DE SESIÓN EN ESTE NAVEGADOR. SUELE SER UN BLOQUEADOR DE CONTENIDO DE SAFARI (AJUSTES → SAFARI → EXTENSIONES) O UN DNS CON BLOQUEO DE ANUNCIOS QUE BLOQUEA ACCOUNTS.GOOGLE.COM. DESACTÍVALO PARA ESTE SITIO O TOCA REINTENTAR. EL RESTO DE LA APP SIGUE FUNCIONANDO.');
  }
  renderGisRetry();
}

/* Inyecta el script de GIS y avisa si quedó disponible. */
function loadGisScript(onDone) {
  if (gisReady()) { onDone(true); return; }
  var s = document.createElement('script');
  s.src = GIS_URL;
  s.async = true;
  var done = false;
  function finish(ok) {
    if (done) return;
    done = true;
    s.onload = s.onerror = null;
    onDone(ok);
  }
  s.onload = function () {
    /* El script cargó: esperar un instante a que defina google.accounts. */
    setTimeout(function () { finish(gisReady()); }, 150);
  };
  s.onerror = function () { finish(false); };
  document.head.appendChild(s);
  /* Respaldo por si onload/onerror no disparan (Safari): re-checar a los 8 s. */
  setTimeout(function () { if (!done && gisReady()) finish(true); }, 8000);
}

function finishGisInit() {
  gisState = 'ready';
  hideNotice();
  renderGisRetry();
  try {
    initGoogleAuth();
  } catch (e) {
    gisState = 'failed';
    noteInline('note-google', 'GOOGLE RECHAZÓ EL INICIO DE SESIÓN EN ESTE NAVEGADOR (RASTREO ENTRE SITIOS BLOQUEADO). REVISA AJUSTES → SAFARI → "PREVENIR EL RASTREO ENTRE SITIOS" O EL BLOQUEADOR DE CONTENIDO. EL RESTO DE LA APP SIGUE FUNCIONANDO.');
    renderGisRetry();
    return;
  }
  /* Si había sesión guardada con el token caducado, renovarla en
     silencio ahora que el cliente existe. */
  maybeRenewGoogleToken();
}

function initGoogleSignIn() {
  if (!GOOGLE_CLIENT_ID) {
    noteInline('note-google', 'FALTA EL CLIENT ID DE GOOGLE: EL INICIO DE SESIÓN NO ESTÁ DISPONIBLE.');
    return;
  }
  if (gisState === 'ready' || gisState === 'loading') return;
  if (gisReady()) { finishGisInit(); return; }
  if (gisAttempts >= GIS_MAX_ATTEMPTS) {
    gisState = 'failed';
    showGisFailed();
    return;
  }
  gisAttempts++;
  gisState = 'loading';
  loadGisScript(function (ok) {
    if (ok && gisReady()) { finishGisInit(); return; }
    gisState = 'idle';
    if (gisAttempts < GIS_MAX_ATTEMPTS) {
      /* Reintento con espera creciente (1.5 s, 3 s). */
      setTimeout(initGoogleSignIn, gisAttempts * 1500);
    } else {
      gisState = 'failed';
      showGisFailed();
    }
  });
}

function retryGoogleSignIn() {
  gisAttempts = 0;
  gisState = 'idle';
  hideNotice();
  renderGisRetry();
  initGoogleSignIn();
}

function logout() {
  var token = calAccessToken;
  clearGoogleToken();
  if (token) {
    /* Revocar el permiso en Google para que no quede autorizado. */
    fetch('https://oauth2.googleapis.com/revoke?token=' + encodeURIComponent(token), { method: 'POST' }).catch(function () { /* No crítico. */ });
  }
  setLoggedOut(null);
}

function restoreSession() {
  try {
    var raw = localStorage.getItem('misiones:profile');
    if (raw) {
      var p = JSON.parse(raw);
      if (p && p.sub) {
        profile = p;
        userId = p.sub;
      }
    }
  } catch (e) { /* Sin sesión guardada. */ }
  /* El token guardado se usa tal cual si sigue vigente; si caducó, se
     renueva en silencio cuando el cliente de Google esté listo. */
  googleTokenValid();
}

/* ---------------- Calendario y Google Tasks (solo lectura) ---------------- */
/* Un solo cliente de token OAuth con TODOS los permisos a la vez:
   identidad (openid, email, profile) + lectura de calendario y Tasks.
   Mismo client ID, sin llaves nuevas. Una sola autorización: el usuario
   ve todos los permisos juntos en un solo consentimiento de Google. */
function initGoogleAuth() {
  if (!GOOGLE_CLIENT_ID) return;
  if (typeof google === 'undefined' || !google.accounts || !google.accounts.oauth2) return;
  if (googleAuthClient) return;
  googleAuthClient = google.accounts.oauth2.initTokenClient({
    client_id: GOOGLE_CLIENT_ID,
    scope: GOOGLE_SCOPES,
    callback: function (resp) {
      if (resp.error) {
        /* Autorización fallida o cancelada (también la renovación
           silenciosa cuando Google ya no la concede): no hay token.
           El perfil local se conserva; el botón de login vuelve a
           aparecer (renderUserBox) para volver a autorizar. */
        pendingGoogleAction = null;
        clearGoogleToken();
        renderUserBox();
        /* 0.6.0: el botón grande ya no existe en PERFIL; la re-autorización
           se ofrece desde PERFIL (opción discreta) o al importar. */
        noteInline('note-google', 'NO SE PUDO AUTORIZAR GOOGLE (CALENDARIO Y TASKS). VUELVE A INTENTARLO DESDE PERFIL O AL IMPORTAR.');
        return;
      }
      saveGoogleToken(resp);
      var action = pendingGoogleAction;
      pendingGoogleAction = null;
      if (!profile) {
        fetchGoogleProfile(function () { runPendingGoogleAction(action); });
      } else {
        runPendingGoogleAction(action);
      }
    }
  });
}

function runPendingGoogleAction(action) {
  if (action === 'calendar') fetchCalendarEvents();
  else if (action === 'tasks') fetchTaskLists();
}

/* Pide el token: con prompt 'consent' para el primer login (el usuario
   ve todos los permisos juntos); con prompt '' para renovaciones en
   silencio (sin molestar). */
function requestGoogleAccess(opts, pendingAction) {
  if (!googleAuthClient) {
    noteInline(pendingAction === 'tasks' ? 'note-tasks' : (pendingAction === 'calendar' ? 'note-cal' : 'note-google'), 'EL CLIENTE DE GOOGLE NO ESTÁ LISTO (REVISA LA CONEXIÓN).');
    return;
  }
  pendingGoogleAction = pendingAction || null;
  googleAuthClient.requestAccessToken(opts || {});
}

/* Si hay sesión guardada pero el token caducó, renovarlo en silencio. */
function maybeRenewGoogleToken() {
  if (!profile) return;
  if (googleTokenValid()) return; /* Token vigente: nada que hacer. */
  if (!googleAuthClient) return;
  pendingGoogleAction = '__silent';
  googleAuthClient.requestAccessToken({ prompt: '' });
}

function importFromCalendar() {
  /* 0.6.0 (modo invitado): sin sesión no hay aviso seco; el panel
     explica y ofrece el inicio de sesión en el propio panel. */
  if (!profile) { showImportAuthGate('cal'); return; }
  /* Con la sesión persistente, esto ya no pide nada: el token guardado
     sigue vigente y se importa directo. */
  if (googleTokenValid()) { fetchCalendarEvents(); return; }
  if (!googleAuthClient) {
    noteInline('note-cal', 'EL CLIENTE DE GOOGLE NO ESTÁ LISTO (REVISA LA CONEXIÓN).');
    return;
  }
  /* Token caducado: renovar en silencio y luego importar. */
  requestGoogleAccess({ prompt: '' }, 'calendar');
}

/* Lee TODOS los calendarios del usuario (endpoint calendarList) y
   trae los eventos de cada uno, no solo del primario: Alex organiza
   su día en varios calendarios (Social, Novia, Familia, Trabajo…).
   Mismo scope calendar.readonly ya autorizado en el login único: no
   se pide otro permiso ni otro consentimiento. Si un calendario no
   se puede leer, se sigue con los demás y se avisa cuáles fallaron. */
function fetchCalendarEvents(silent) {
  var now = new Date();
  var max = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  var headers = { Authorization: 'Bearer ' + calAccessToken };
  fetch('https://www.googleapis.com/calendar/v3/users/me/calendarList?maxResults=250', { headers: headers })
    .then(function (r) {
      if (r.status === 401) { googleTokenRevoked(); throw new Error('token revoked'); }
      return r.json();
    })
    .then(function (data) {
      var calendars = data.items || [];
      if (!calendars.length) { renderCalendarSuggestions([], [], silent); return; }
      var pending = calendars.length;
      var revoked = false;
      var allEvents = [];
      var failed = [];
      calendars.forEach(function (cal) {
        var calName = cal.summary || 'Calendario sin nombre';
        /* 0.5.0: si la categoría del calendario fue eliminada, NO se
           recrea al leer calendarios (sus eventos van a Principales). */
        if (!isCategoryDeleted(slugifyCategory(calName))) ensureCategory(calName); /* 0.1.0: el calendario crea su categoría si falta. */
        var url = 'https://www.googleapis.com/calendar/v3/calendars/' + encodeURIComponent(cal.id) + '/events' +
          '?timeMin=' + encodeURIComponent(now.toISOString()) +
          '&timeMax=' + encodeURIComponent(max.toISOString()) +
          '&maxResults=25&singleEvents=true&orderBy=startTime';
        fetch(url, { headers: headers })
          .then(function (r) {
            if (r.status === 401) { googleTokenRevoked(); revoked = true; throw new Error('token revoked'); }
            if (!r.ok) throw new Error('calendar read failed');
            return r.json();
          })
          .then(function (evData) {
            (evData.items || []).forEach(function (ev) {
              /* Etiqueta de origen: cada evento sabe de qué calendario viene. */
              ev.calendarName = calName;
              ev.calendarId = cal.id;
              allEvents.push(ev);
            });
          })
          .catch(function (e) {
            if (e && e.message === 'token revoked') return;
            failed.push(calName);
          })
          .then(function () {
            pending--;
            if (pending === 0 && !revoked) {
              allEvents.sort(function (a, b) {
                var sa = (a.start && (a.start.dateTime || a.start.date)) || '';
                var sb = (b.start && (b.start.dateTime || b.start.date)) || '';
                return sa < sb ? -1 : (sa > sb ? 1 : 0);
              });
              renderCalendarSuggestions(allEvents, failed, silent);
            }
          });
      });
    })
    .catch(function (e) {
      if (e && e.message === 'token revoked') return;
      noteInline('note-cal', 'NO SE PUDIERON LEER TUS CALENDARIOS (SIN CONEXIÓN O PERMISO DENEGADO).');
    });
}

/* 0.1.1: sugerencias que quedan por importar en cada panel (para
   AGREGAR TODAS / AGREGAR SELECCIÓN y quitar las ya importadas). */
var calSuggestions = [];
var taskSuggestions = [];

function renderCalendarSuggestions(events, failedCalendars, silent) {
  hideImportAuthGate('cal'); /* 0.6.0: llegaron datos reales. */
  var box = $('cal-suggestions');
  var ul = $('cal-list');
  ul.innerHTML = '';
  if (!events.length) {
    ul.innerHTML = '<li>No hay eventos en los próximos 30 días.</li>';
  }
  calSuggestions = events.slice();
  events.forEach(function (ev, i) {
    var li = document.createElement('li');
    var start = ev.start && (ev.start.dateTime || ev.start.date);
    /* 0.10.0: la sugerencia muestra fecha y hora si el evento la tiene. */
    var when = start ? start.slice(0, 10) + (ev.start && ev.start.dateTime ? ' ' + ev.start.dateTime.slice(11, 16) : '') : 'Sin fecha';
    var span = document.createElement('span');
    span.textContent = (ev.summary || 'Evento sin título') + ' · ' + when +
      (ev.location ? ' · ' + ev.location : '') +
      (ev.calendarName ? ' · ' + ev.calendarName : '');
    /* 0.1.1: casilla para AGREGAR SELECCIÓN (desmarcada por defecto;
       desactivada si el evento ya es misión, que no se puede duplicar).
       0.4.0: un título descartado al borrar se muestra como
       "VOLVER A AGREGAR" (botón activo): tocarlo lo quita de
       descartados y lo importa de nuevo. */
    var calTitle = ev.summary || 'Evento sin título';
    var already = missionTitleActive(calTitle);
    var dismissed = !already && isTitleDismissed(calTitle);
    var cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.className = 'sug-check';
    cb.setAttribute('data-idx', String(i));
    cb.disabled = already || dismissed;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn';
    btn.textContent = already ? 'YA ESTÁ' : (dismissed ? 'VOLVER A AGREGAR' : 'AGREGAR');
    btn.disabled = already;
    btn.addEventListener('click', function () {
      if (dismissed) undismissTitle(calTitle);
      addMissionFromEvent(ev);
      btn.disabled = true;
      btn.textContent = 'AGREGADA';
      cb.disabled = true;
    });
    li.appendChild(cb);
    li.appendChild(span);
    li.appendChild(btn);
    ul.appendChild(li);
  });
  /* 0.2.0: en precarga silenciosa no se muestra el panel (solo se
     actualiza la insignia de pendientes). Sin scroll: el panel es
     una hoja fija. */
  if (!silent) box.hidden = false;
  if (failedCalendars && failedCalendars.length) {
    noteInline('note-cal', 'NO SE PUDIERON LEER ESTOS CALENDARIOS: ' + failedCalendars.join(', ') + '. LOS DEMÁS SÍ SE LEYERON.');
  }
  updateSuggestionBadges();
}

function addMissionFromEvent(ev) {
  /* 0.1.1: sin duplicados (también en la importación masiva): si el
     título ya es una misión activa, no se importa. Devuelve true solo
     si se agregó. */
  if (missionWithTitleExists(ev.summary || 'Evento sin título')) return false;
  var start = ev.start && (ev.start.dateTime || ev.start.date);
  /* 0.10.0: la hora del evento (dateTime) se guarda en dueTime; los
     eventos de día completo (date) quedan sin hora, como las tareas. */
  var startTime = ev.start && ev.start.dateTime ? ev.start.dateTime.slice(11, 16) : '';
  var m = {
    id: uid(),
    title: ev.summary || 'Evento sin título',
    /* 0.1.0: cada evento toma el tipo del nombre de su calendario
       (decidido 8 dic 2026); el calendario crea su categoría si falta.
       Sin nombre de calendario, a Misiones Secundarias. 0.5.0: si esa
       categoría fue eliminada, el evento va a Misiones Principales. */
    type: categoryIdForImport(ev.calendarName || 'Misiones Secundarias'),
    xp: XP_PER_MISSION,
    place: ev.location || '',
    lat: null,
    lng: null,
    due: start ? start.slice(0, 10) : '',
    dueTime: startTime, /* 0.10.0: hora del evento de calendario, si la tiene. */
    desc: ev.description || '',
    completed: false,
    hidden: false, /* 0.4.0: las importadas nacen visibles. */
    createdAt: Date.now(),
    items: null,
    sourceCalendar: ev.calendarName || ''
  };
  missions.push(m);
  saveMissions();
  renderAll();
  if (m.place) geocodeAndAttach(m); /* Coordenadas reales de la API, nunca inventadas. */

  return true;
}

/* ---------------- Google Tasks (solo lectura) ---------------- */
function importFromTasks() {
  /* 0.6.0 (modo invitado): igual que el calendario, la puerta de
     autorización vive en el propio panel. */
  if (!profile) { showImportAuthGate('tasks'); return; }
  if (googleTokenValid()) { fetchTaskLists(); return; }
  if (!googleAuthClient) {
    noteInline('note-tasks', 'EL CLIENTE DE GOOGLE NO ESTÁ LISTO (REVISA LA CONEXIÓN).');
    return;
  }
  requestGoogleAccess({ prompt: '' }, 'tasks');
}

function tasksApiDisabledNotice() {
  noteInline('note-tasks', 'GOOGLE TASKS API NO ESTÁ HABILITADA O EL PERMISO FUE DENEGADO. PÍDELE AL DUEÑO DEL PROYECTO DE GOOGLE CLOUD: APIS Y SERVICIOS → BIBLIOTECA → BUSCAR "GOOGLE TASKS API" → HABILITAR. DESPUÉS VUELVE A INICIAR SESIÓN. EL CALENDARIO Y EL RESTO SIGUEN FUNCIONANDO.');
}

/* El token guardado fue revocado en Google (o caducó del lado del
   servidor): borrarlo y avisar para volver a autorizar. El perfil
   local se conserva, así que el botón de login vuelve a aparecer. */
function googleTokenRevoked() {
  clearGoogleToken();
  renderUserBox();
  /* 0.6.0: el botón grande ya no existe en PERFIL; la re-autorización
     se ofrece desde PERFIL (opción discreta) o al importar. */
  noteInline('note-google', 'TU AUTORIZACIÓN DE GOOGLE CADUCÓ O FUE REVOCADA: VUELVE A CONECTAR GOOGLE DESDE PERFIL O AL IMPORTAR. TUS MISIONES GUARDADAS SIGUEN EN ESTE DISPOSITIVO.');
}

function fetchTaskLists(silent) {
  fetch('https://tasks.googleapis.com/tasks/v1/users/@me/lists', {
    headers: { Authorization: 'Bearer ' + calAccessToken }
  })
    .then(function (r) {
      if (r.status === 401) { googleTokenRevoked(); throw new Error('token revoked'); }
      if (r.status === 403) { tasksApiDisabledNotice(); throw new Error('tasks api disabled'); }
      return r.json();
    })
    .then(function (data) {
      var lists = data.items || [];
      /* 0.1.0: las listas se añaden como categorías extra (sin tocar
         las 4 base). Las de compras/súper no crean categoría aparte:
         sus tareas van al botín de "Hacer el súper". */
      lists.forEach(function (l) {
        /* 0.5.0: si la categoría de la lista fue eliminada, NO se recrea
           al leer listas (sus tareas van a Principales). */
        if (!isShoppingList(l.title || '') && !isCategoryDeleted(slugifyCategory(l.title || 'Lista sin nombre'))) ensureCategory(l.title || 'Lista sin nombre');
      });
      renderFilters();
      if (!lists.length) {
        renderTasksSuggestions([], silent);
        return;
      }
      var pending = lists.length;
      var out = [];
      lists.forEach(function (list) {
        fetch('https://tasks.googleapis.com/tasks/v1/lists/' + encodeURIComponent(list.id) + '/tasks?showCompleted=false&maxResults=50', {
          headers: { Authorization: 'Bearer ' + calAccessToken }
        })
          .then(function (r) {
            if (r.status === 403) { tasksApiDisabledNotice(); return { items: [] }; }
            return r.json();
          })
          .then(function (tdata) {
            out.push({ list: list, tasks: tdata.items || [] });
          })
          .catch(function () {
            out.push({ list: list, tasks: [] });
          })
          .then(function () {
            pending--;
            if (pending === 0) renderTasksSuggestions(out, silent);
          });
      });
    })
    .catch(function (e) {
      if (e && (e.message === 'tasks api disabled' || e.message === 'token revoked')) return;
      noteInline('note-tasks', 'NO SE PUDIERON LEER TUS LISTAS DE GOOGLE TASKS (SIN CONEXIÓN O PERMISO DENEGADO).');
    });
}

function isShoppingList(title) {
  return /compr|s[uú]per|mercado/i.test(title || '');
}

/* ¿El título ya es una misión activa? (sin contar completadas: una
   completada no bloquea re-importar su título, como antes). */
function missionTitleActive(title) {
  var t = normTitle(title);
  if (!t) return false;
  for (var i = 0; i < missions.length; i++) {
    if (missions[i].title.trim().toLowerCase() === t && !missions[i].completed) return true;
  }
  return false;
}

function missionWithTitleExists(title) {
  /* 0.4.0: también cuenta los títulos descartados al borrar y las
     misiones ocultas (no están completadas, así que ya contaban): la
     importación no re-ofrece ni unas ni otros. */
  if (isTitleDismissed(title)) return true;
  return missionTitleActive(title);
}

function getOrCreateSuperMission() {
  for (var i = 0; i < missions.length; i++) {
    if (missions[i].title.toLowerCase() === SUPER_TITLE.toLowerCase() && missions[i].items) return missions[i];
  }
  var m = {
    id: uid(), title: SUPER_TITLE, type: 'lista-de-compras', xp: XP_PER_MISSION,
    place: '', lat: null, lng: null, due: '', completed: false, hidden: false, items: [],
    createdAt: Date.now()
  };
  missions.push(m);
  return m;
}

function addTaskAsMission(task, listTitle) {
  /* 0.1.1: devuelve true solo si se importó (misión nueva o artículo
     al súper); false si ya estaba o no tenía título. */
  var title = (task.title || '').trim();
  if (!title) return false;
  /* Tareas de una lista de compras/súper: van al botín, no como misión suelta. */
  if (isShoppingList(listTitle)) {
    var sup = getOrCreateSuperMission();
    var exists = sup.items.some(function (it) { return it.name.trim().toLowerCase() === title.toLowerCase(); });
    if (exists) return false;
    sup.items.push({ name: title, done: false });
    if (sup.completed) sup.completed = false; /* Reabre la recolección si se agregan artículos. */
    saveMissions();
    renderAll();

    return true;
  }
  if (missionWithTitleExists(title)) return false;
  var m = {
    id: uid(),
    title: title,
    /* 0.1.0: cada tarea va al tipo de su lista (la lista crea su
       categoría si falta). Las de compras ya se fueron al súper.
       0.5.0: si esa categoría fue eliminada, la tarea va a Principales. */
    type: categoryIdForImport(listTitle),
    xp: XP_PER_MISSION,
    place: '',
    lat: null,
    lng: null,
    due: task.due ? task.due.slice(0, 10) : '',
    dueTime: '', /* 0.10.0: Google Tasks solo trae fecha, sin hora. */
    desc: task.notes || '',
    completed: false,
    hidden: false, /* 0.4.0: las importadas nacen visibles. */
    createdAt: Date.now(),
    items: null
  };
  missions.push(m);
  saveMissions();
  renderAll();

  return true;
}

function renderTasksSuggestions(listsWithTasks, silent) {
  hideImportAuthGate('tasks'); /* 0.6.0: llegaron datos reales. */
  var box = $('tasks-suggestions');
  var ul = $('tasks-list');
  ul.innerHTML = '';
  taskSuggestions = listsWithTasks;
  var total = 0;
  listsWithTasks.forEach(function (entry) { total += entry.tasks.length; });
  if (!total) {
    ul.innerHTML = '<li>No hay tareas pendientes en Google Tasks.</li>';
  }
  listsWithTasks.forEach(function (entry, ei) {
    var listTitle = entry.list.title || 'Lista sin nombre';
    entry.tasks.forEach(function (task, ti) {
      var title = (task.title || '').trim();
      if (!title) return;
      var li = document.createElement('li');
      var span = document.createElement('span');
      span.textContent = title + ' · ' + listTitle +
        (task.due ? ' · LÍMITE ' + task.due.slice(0, 10) : '');
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn';
      var shopping = isShoppingList(listTitle);
      /* 0.4.0: un título descartado al borrar se muestra como
         "VOLVER A AGREGAR" (botón activo): tocarlo lo quita de
         descartados y lo importa de nuevo. */
      var taskDismissed = false;
      if (shopping) {
        /* Solo consulta: no crear la misión del súper solo por mostrar la lista. */
        var sup = null;
        for (var i = 0; i < missions.length; i++) {
          if (missions[i].title.toLowerCase() === SUPER_TITLE.toLowerCase() && missions[i].items) { sup = missions[i]; break; }
        }
        var inLoot = !!sup && sup.items.some(function (it) { return it.name.trim().toLowerCase() === title.toLowerCase(); });
        btn.textContent = inLoot ? 'YA ESTÁ EN EL SÚPER' : 'AGREGAR AL SÚPER';
        btn.disabled = inLoot;
      } else {
        var taskActive = missionTitleActive(title);
        taskDismissed = !taskActive && isTitleDismissed(title);
        btn.textContent = taskActive ? 'YA ESTÁ' : (taskDismissed ? 'VOLVER A AGREGAR' : 'AGREGAR');
        btn.disabled = taskActive;
      }
      btn.addEventListener('click', function () {
        if (!shopping && taskDismissed) undismissTitle(title);
        addTaskAsMission(task, listTitle);
        btn.disabled = true;
        btn.textContent = shopping ? 'AGREGADO AL SÚPER' : 'AGREGADA';
        cb.disabled = true;
      });
      /* 0.1.1: casilla para AGREGAR SELECCIÓN (desmarcada por defecto;
         desactivada si la tarea ya está importada). */
      var cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.className = 'sug-check';
      cb.setAttribute('data-entry', String(ei));
      cb.setAttribute('data-idx', String(ti));
      cb.disabled = btn.disabled;
      li.appendChild(cb);
      li.appendChild(span);
      li.appendChild(btn);
      ul.appendChild(li);
    });
  });
  /* 0.2.0: en precarga silenciosa no se muestra el panel (solo se
     actualiza la insignia de pendientes). Sin scroll: el panel es
     una hoja fija. */
  if (!silent) box.hidden = false;
  updateSuggestionBadges();
}

/* ---------------- Importación masiva (0.1.1, aprobado por Alex) ----------------
   AGREGAR TODAS importa todas las sugerencias del panel; AGREGAR
   SELECCIÓN solo las marcadas. Sin duplicados (addMissionFromEvent y
   addTaskAsMission devuelven false si el título ya existe). Las de
   compras siguen yendo al botín del súper. Las importadas salen del
   panel; si queda vacío, se muestra su estado vacío normal. */
function bulkAddCalendar(all) {
  var targets = [];
  if (all) {
    targets = calSuggestions.slice();
  } else {
    var checks = document.querySelectorAll('#cal-list .sug-check:checked');
    for (var i = 0; i < checks.length; i++) {
      var idx = parseInt(checks[i].getAttribute('data-idx'), 10);
      if (!isNaN(idx) && calSuggestions[idx]) targets.push(calSuggestions[idx]);
    }
    if (!targets.length) { noteInline('note-cal', 'MARCA AL MENOS UNA SUGERENCIA PARA AGREGAR LA SELECCIÓN.'); return; }
  }
  var added = 0;
  targets.forEach(function (ev) { if (addMissionFromEvent(ev)) added++; });
  /* Del panel salen las que ya son misión (importadas ahora o antes). */
  calSuggestions = calSuggestions.filter(function (ev) {
    return !missionWithTitleExists(ev.summary || 'Evento sin título');
  });
  renderCalendarSuggestions(calSuggestions, []);

  if (!added) noteInline('note-cal', 'NINGUNA SUGERENCIA NUEVA: TODAS YA ERAN MISIONES.');
}

function bulkAddTasks(all) {
  var targets = [];
  if (all) {
    taskSuggestions.forEach(function (entry) {
      var listTitle = entry.list.title || 'Lista sin nombre';
      entry.tasks.forEach(function (task) { targets.push({ task: task, listTitle: listTitle }); });
    });
  } else {
    var checks = document.querySelectorAll('#tasks-list .sug-check:checked');
    for (var i = 0; i < checks.length; i++) {
      var ei = parseInt(checks[i].getAttribute('data-entry'), 10);
      var ti = parseInt(checks[i].getAttribute('data-idx'), 10);
      if (isNaN(ei) || isNaN(ti)) continue;
      var entry = taskSuggestions[ei];
      if (!entry || !entry.tasks[ti]) continue;
      targets.push({ task: entry.tasks[ti], listTitle: entry.list.title || 'Lista sin nombre' });
    }
    if (!targets.length) { noteInline('note-tasks', 'MARCA AL MENOS UNA SUGERENCIA PARA AGREGAR LA SELECCIÓN.'); return; }
  }
  var added = 0;
  targets.forEach(function (t) { if (addTaskAsMission(t.task, t.listTitle)) added++; });
  /* Del panel salen las que ya son misión (o ya están en el súper). */
  taskSuggestions.forEach(function (entry) {
    var listTitle = entry.list.title || 'Lista sin nombre';
    entry.tasks = entry.tasks.filter(function (task) {
      var title = (task.title || '').trim();
      if (!title) return false;
      if (isShoppingList(listTitle)) {
        var sup = null;
        for (var i = 0; i < missions.length; i++) {
          if (missions[i].title.toLowerCase() === SUPER_TITLE.toLowerCase() && missions[i].items) { sup = missions[i]; break; }
        }
        return !(sup && sup.items.some(function (it) { return it.name.trim().toLowerCase() === title.toLowerCase(); }));
      }
      return !missionWithTitleExists(title);
    });
  });
  renderTasksSuggestions(taskSuggestions);

  if (!added) noteInline('note-tasks', 'NINGUNA SUGERENCIA NUEVA: TODAS YA ERAN MISIONES.');
}

/* ---------------- Render general ---------------- */
function renderAll() {
  renderHUD();
  renderFilters();
  renderList();
  renderMarkers();
  updateHomeButton(); /* 0.15.4: insignia del botón de casa. */
  updateSuggestionBadges(); /* 0.2.0: borrar/completar una misión puede volver a dejar su sugerencia pendiente. */
}

/* ---------------- Arranque ---------------- */
function init() {
  /* Guarda anti-doble-inicio (0.2.0): si DOMContentLoaded se dispara
     dos veces (o el script se carga dos veces), no se crean dos mapas
     ni se duplican los listeners — con dos listeners, un interruptor
     como el menú de capas se togglearía dos veces y no haría nada. */
  if (init._done) return;
  init._done = true;
  /* Sin zoom de página (0.15.15, reporte de Alex 14 dic: pellizcar
     sobre una tarjeta hacía zoom a la página completa de Safari en
     vez del mapa). iOS Safari ignora user-scalable=no desde iOS 10,
     así que el viewport no basta: gesturestart/gesturechange son el
     gesto propietario de Safari para el pinch de página y
     preventDefault lo cancela en cualquier superficie (mapa,
     tarjetas, hojas). No afecta el zoom de foco de inputs (ya
     corregido con 16 px) ni los gestos del mapa (Mapbox escucha
     touch, no gesture). El touch-action en CSS cubre doble-toque y
     Android. */
  ['gesturestart', 'gesturechange'].forEach(function (ev) {
    document.addEventListener(ev, function (e) { e.preventDefault(); }, { passive: false });
  });
  if (!GOOGLE_CLIENT_ID) {
    noteInline('note-google', 'FALTA EL CLIENT ID DE GOOGLE: EL LOGIN NO FUNCIONARÁ.');
  }
  loadMapboxKey();
  renderKeyState();
  if (!getMapboxKey()) {
    showKeyPrompt(); /* Primer uso sin llave: pedirla, sin bloquear el resto. */
  }
  if (!navigator.onLine) {
    $('map-offline').hidden = false;
    noteMap('SIN CONEXIÓN: SE MUESTRAN TUS MISIONES GUARDADAS EN ESTE DISPOSITIVO. EL MAPA NO CARGA SIN RED.', false);
  }
  window.addEventListener('offline', function () {
    $('map-offline').hidden = false;
    noteMap('SE PERDIÓ LA CONEXIÓN: SIGUES VIENDO TUS MISIONES GUARDADAS.', false);
  });
  window.addEventListener('online', function () {
    $('map-offline').hidden = true;
    if (!map) initMap();
    /* Si el login de Google había fallado, reintentar al volver la red. */
    if (gisState === 'failed' && !profile) retryGoogleSignIn();
  });
  /* 0.10.0: al volver a la app se re-evalúan los estados por fecha de
     las misiones programadas (p. ej. si cambió el día y una misión pasó
     de "a 2 días" a "hoy", su pin aparece a color). Sin temporizador en
     vivo: basta con re-renderizar al volver. */
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) renderAll();
  });

  restoreSession();
  loadCategories(); /* 0.1.0: antes de las misiones, para migrar sus tipos. */
  loadDeletedCategories(); /* 0.5.0: antes de las misiones, para no recrear categorías eliminadas al migrar. */
  renderCategorySettings(); /* 0.4.0 (bug 0.3.0): la lista de categorías del cajón se dibuja desde el arranque; antes solo se llamaba desde openSettings(), sin llamadores, y nacía vacía. */
  loadMissions();
  loadDismissedTitles(); /* 0.4.0: títulos descartados al borrar, por usuario. */
  loadErrandState(); /* 0.12.0: ofertas y rechazos de encargos, por usuario. */
  loadReportedPlaces(); /* 0.14.0: lugares reportados, por usuario. */
  loadDemoMode(); /* 0.13.0: modo demo + interruptores por pieza de economía. */
  loadEconomy(); /* 0.13.0: dinero, tienda, racha y logros, por usuario. */
  loadTeams(); /* 0.13.0: equipos de prueba, por usuario. */
  loadRejectedEvents(); /* 0.13.0: eventos descubiertos rechazados, por usuario. */
  loadHome(); /* 0.5.0: casa del usuario que entra (invitado o sesión). */
  loadHomeBadge(); /* 0.15.4: insignia del botón de casa. */
  /* Misiones con lugar pero sin coordenadas (creadas antes del
     geocodificado, o con geocodificado fallido): ubicarlas en
     secuencia para que tengan pin y tarjeta en el mapa. */
  regeocodeMissingCoords();
  loadPoiEnabled();
  renderPoiToggles();
  loadPlaces(); /* 0.11.0: catálogo local, sin llave ni red externa. */
  loadEvents(); /* 0.13.0: eventos de ejemplo (JSON local, sin IA). */
  if (demoModeOn) seedDemoTeams(); /* 0.13.0: equipos de prueba al arrancar con demo. */
  renderUserBox();
  renderAll();
  initMap();
  requestUserLocation(); /* Pedir el GPS sin depender del 'load' del mapa (0.0.18). */
  initGoogleSignIn();
  initGoogleAuth();
  /* GIS carga con async/defer y puede llegar después de DOMContentLoaded:
     reintentar al terminar la carga de la ventana si aún no está listo. */
  window.addEventListener('load', function () {
    if (gisState !== 'ready') initGoogleSignIn();
    if (!googleAuthClient) initGoogleAuth();
  });

  /* Reintento manual del login de Google (si GIS no cargó). */
  $('btn-gis-retry').addEventListener('click', retryGoogleSignIn);

  /* Botón propio para centrar en mi ubicación (0.0.21, pedido de Alex):
     el GeolocateControl de Mapbox es un interruptor de seguimiento, no
     un botón de centrar; este botón es solo de la app y siempre centra,
     sin depender del estado interno del control. */
  var centerBtn = $('btn-center-gps');
  if (centerBtn) {
    centerBtn.addEventListener('click', function () {

      centerOnUser();
    });
  }
  /* Reintento manual del estilo del mapa tras un 429 (0.0.21). */
  var retryStyleBtn = $('btn-retry-style');
  if (retryStyleBtn) retryStyleBtn.addEventListener('click', function () { retryStyleNow(); });

  /* Lupa de búsqueda (0.5.0): botón en el mapa que abre la barra de
     búsqueda de lugares; al elegir un resultado el mapa vuela hasta él
     y abre el formulario con el lugar. */
  var searchBtn = $('btn-search-place');
  if (searchBtn) searchBtn.addEventListener('click', openPlaceSearch);
  var searchCloseBtn = $('btn-place-search-close');
  if (searchCloseBtn) searchCloseBtn.addEventListener('click', closePlaceSearch);
  var searchInput = $('place-search-input');
  if (searchInput) searchInput.addEventListener('input', onPlaceSearchInput);
  /* Botón de casa (0.15.4): vuela a la casa y abre su tarjeta (o va
     a la pantalla de misiones si no hay casa). */
  var homeBtn = $('btn-home');
  if (homeBtn) homeBtn.addEventListener('click', goHome);
  var homeBadgeRadios = document.querySelectorAll('input[name="home-badge"]');
  for (var i = 0; i < homeBadgeRadios.length; i++) {
    homeBadgeRadios[i].addEventListener('change', function () {
      var v = document.querySelector('input[name="home-badge"]:checked');
      if (v) { homeBadge = v.value; saveHomeBadge(); updateHomeButton(); }
    });
  }
  renderHomeBadgeSetting();
  /* Selector de estilo del mapa (oscuro / calles / satélite): el estilo
     elegido se guarda y se recuerda al reabrir. El botón de capas
     abre/cierra el menú; al elegir un estilo el menú se cierra. */
  (function () {
    var btns = document.querySelectorAll('#map-style .map-style-btn');
    for (var i = 0; i < btns.length; i++) {
      btns[i].addEventListener('click', function () {
        setMapStyle(this.getAttribute('data-style'));
        var menu = $('map-style-menu');
        if (menu) menu.hidden = true;
      });
    }
    renderMapStyleButtons();
  })();
  var layersBtn = $('btn-map-style');
  if (layersBtn) {
    layersBtn.addEventListener('click', function () {
      var menu = $('map-style-menu');
      if (menu) menu.hidden = !menu.hidden;
    });
  }

  /* Vista inicial (0.2.0): mapa, como el render. Precarga silenciosa
     de sugerencias para las insignias de importar. */
  setView('mapa');
  preloadSuggestions();

  /* Si el script de Google (etiqueta estática) termina de cargar tarde,
     reintentar el login aunque ya se hubiera declarado fallido. */
  var gisTag = document.getElementById('gis-script');
  if (gisTag) {
    gisTag.addEventListener('load', function () {
      if (gisState !== 'ready') initGoogleSignIn();
    });
  }

  /* Inicio de sesión con Google: UNA sola autorización con todos los
     permisos a la vez (el consentimiento muestra todo junto). */
  $('btn-google-login').addEventListener('click', function () {
    requestGoogleAccess({ prompt: 'consent' }, null);
  });

  /* Puertas de autorización en los paneles de importar (0.6.0, modo
     invitado): mismo flujo de autorización, con la importación
     pendiente para que al autorizar se lea esa fuente. */
  $('btn-cal-auth').addEventListener('click', function () {
    requestGoogleAccess({ prompt: 'consent' }, 'calendar');
  });
  $('btn-tasks-auth').addEventListener('click', function () {
    requestGoogleAccess({ prompt: 'consent' }, 'tasks');
  });

  /* Editor de categoría (0.6.0): nombre y color; el icono se cambia con
     el selector que ya existe. Un solo botón EDITAR (sin lápiz por fila)
     pone la lista en modo edición. */
  $('btn-cat-edit-mode').addEventListener('click', toggleCategoryEditMode);
  $('btn-cat-edit-icon').addEventListener('click', function () { if (catEditorId) openIconPicker(catEditorId); });
  $('btn-cat-edit-save').addEventListener('click', saveCategoryName);
  $('btn-cat-edit-close').addEventListener('click', closeCategoryEditor);

  /* Llave de Mapbox (0.2.1: la llave vive en la sección API KEY del cajón). */
  $('btn-nokey-add').addEventListener('click', showKeyPrompt);
  $('btn-key-save').addEventListener('click', function () { saveKeyFrom($('key-input'), $('key-error')); });
  $('btn-key-later').addEventListener('click', function () { $('key-prompt').hidden = true; });
  $('btn-settings-save').addEventListener('click', function () { saveKeyFrom($('settings-key-input'), $('settings-key-error')); });
  $('btn-settings-delete').addEventListener('click', function () {
    if (!window.confirm('¿Borrar tu llave de Mapbox de este navegador? El mapa dejará de cargar hasta que agregues otra.')) return;
    clearMapboxKey();
  });
  $('btn-settings-close').addEventListener('click', function () { setLegendOpen(false); });

  /* Modo demo + interruptores por pieza (0.13.0): el interruptor del
     menú y los cuatro de economía (curva, dinero, tienda, élite). */
  var demoToggle = $('demo-toggle');
  if (demoToggle) demoToggle.addEventListener('change', function () { setDemoMode(demoToggle.checked); });
  ['xpCurve', 'money', 'shop', 'eliteErrands'].forEach(function (key) {
    var el = $('cfg-' + key);
    if (el) el.addEventListener('change', function () { setEconomyPiece(key, el.checked); });
  });
  /* Tienda (0.13.0): delegación en la lista (se re-dibuja en cada render). */
  var shopList = $('shop-list');
  if (shopList) shopList.addEventListener('click', function (ev) {
    var btn = ev.target && ev.target.closest ? ev.target.closest('[data-shop-item]') : null;
    if (!btn || btn.disabled) return;
    var act = btn.getAttribute('data-shop-act');
    var id = btn.getAttribute('data-shop-item');
    if (act === 'buy') buyShopItem(id);
    else if (act === 'equip') equipShopItem(id);
  });
  /* Equipos (0.13.0): crear con nombre libre o sugerencia, y asignar
     misiones desde cada tarjeta (delegación: la lista se re-dibuja). */
  var teamAddBtn = $('btn-team-add');
  if (teamAddBtn) teamAddBtn.addEventListener('click', function () {
    var input = $('team-new-name');
    var t = createTeam(input ? input.value : '');
    if (t && input) input.value = '';
    else if (!t) noteInline('note-team', 'ESCRIBE UN NOMBRE PARA EL EQUIPO.');
  });
  var teamSugg = $('team-suggestions');
  if (teamSugg) teamSugg.addEventListener('click', function (ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest('[data-suggest]') : null;
    if (!b) return;
    var input = $('team-new-name');
    if (input) { input.value = b.getAttribute('data-suggest'); input.focus(); }
  });
  var teamsList = $('teams-list');
  if (teamsList) teamsList.addEventListener('click', function (ev) {
    var btn = ev.target && ev.target.closest ? ev.target.closest('[data-assign-team]') : null;
    if (!btn) return;
    var teamId = btn.getAttribute('data-assign-team');
    var card = btn.parentElement;
    var sel = card ? card.querySelector('.team-assign-select') : null;
    if (sel && sel.value) assignMissionToTeam(sel.value, teamId);
  });

  /* Menú (0.15.0): tarjeta flotante sin velo. La abre el M rosa del
     rail (≥ 768 px) o el ☰ flotante (teléfono); la cierra su ✕. La
     #btn-menu de la topbar queda oculta (la topbar ya no se muestra),
     pero su listener se conserva por si vuelve a verse. */
  var menuTop = $('btn-menu');
  if (menuTop) menuTop.addEventListener('click', function () { toggleLegend(); });
  /* 0.15.3: el botón M rosa del rail es toggle: abre y contrae el menú. */
  var menuRailM = $('btn-menu-rail-m');
  if (menuRailM) menuRailM.addEventListener('click', function () { toggleLegend(); });
  /* 0.15.3: el ☰ flotante del teléfono también es toggle. */
  var menuPhone = $('btn-menu-phone');
  if (menuPhone) menuPhone.addEventListener('click', function () { toggleLegend(); });
  $('btn-legend-close').addEventListener('click', function () { setLegendOpen(false); });
  /* 0.15.3: en teléfono, un toque afuera del menú lo contrae. En ancho
     no aplica (el menú se cierra con la M o la ✕). El listener es de
     captura y solo actúa con el menú abierto; los toques dentro del menú
     o en los botones que lo abren no lo cierran (el toggle ya se encarga
     de esos). */
  document.addEventListener('click', function (e) {
    var legend = $('legend');
    if (!legend || !legend.classList.contains('open')) return;
    if (isWideLayout()) return;
    var t = e.target;
    if (!t || !t.closest) return;
    if (t.closest('#legend')) return;
    if (t.closest('#btn-menu-phone') || t.closest('#btn-menu-rail-m') || t.closest('#btn-menu')) return;
    setLegendOpen(false);
  }, true);
  /* 0.15.3 (acordeón): cada encabezado de sección contrae/despliega
     su contenido. */
  Array.prototype.forEach.call(document.querySelectorAll('[data-legend-toggle]'), function (head) {
    head.addEventListener('click', function () { toggleLegendSection(head.getAttribute('data-legend-toggle')); });
  });
  /* 0.15.3: CONFIGURACIÓN > EQUIPOS abre la sección EQUIPOS del menú
     (la expande y baja hasta ella). La vista es la actual, sin rediseño;
     el rediseño total es 0.15.5. */
  var cfgTeams = $('btn-config-teams');
  if (cfgTeams) cfgTeams.addEventListener('click', function () {
    setLegendSection('equipos', true);
    var sec = document.querySelector('[data-legend-section="equipos"]');
    if (sec && sec.scrollIntoView) { try { sec.scrollIntoView({ block: 'start' }); } catch (e) { /* Seguir. */ } }
  });
  /* Panel derecho flotante (0.15.0, ≥ 768 px): contraer y reabrir. */
  ['misiones', 'rangos', 'perfil'].forEach(function (v) {
    var b = $('btn-collapse-' + v);
    if (b) b.addEventListener('click', function () { setPanelCollapsed(true); });
  });
  var reopenBtn = $('btn-reopen-panel');
  if (reopenBtn) reopenBtn.addEventListener('click', function () {
    /* 0.15.0: reabrir con el menú abierto no lo cierra (el menú va a
       la izquierda y el `>` a la derecha: no se tapan y pueden
       convivir; setView cierra el menú por defecto). */
    var menuWasOpen = $('legend') && $('legend').classList.contains('open');
    setPanelCollapsed(false);
    if (menuWasOpen) setLegendOpen(true);
  });
  /* Importar (0.2.0): UNA entrada por fuente, en el menú (las filas
     prominentes de arriba). La segunda copia que vivía en la sección
     de la leyenda se quitó en la 0.2.1 (reporte de Alex: "solo se
     ocupa uno"); cada una abre su propio panel. */
  $('btn-import-cal-top').addEventListener('click', openCalendarImport);
  $('btn-import-tasks-top').addEventListener('click', openTasksImport);

  /* Categorías (0.1.0): agregar manual y selector de icono. Los
     filtros son delegados (ver renderFilters), no se enganchan aquí. */
  $('btn-cat-add').addEventListener('click', addCategoryFromInput);
  $('cat-new-name').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); addCategoryFromInput(); }
  });
  $('btn-icon-close').addEventListener('click', function () { $('icon-picker').hidden = true; });
  /* Botones de REORGANIZAR y del aviso de eliminar (0.15.3). */
  $('btn-cat-hide-sel').addEventListener('click', hideSelectedCategories);
  $('btn-cat-del-sel').addEventListener('click', function () { askDeleteCategories(catSelectedIds()); });
  $('btn-cat-del-cancel').addEventListener('click', closeCatDelConfirm);
  $('btn-cat-del-accept').addEventListener('click', confirmDeleteCategories);

  /* Modo Editar en la vista MISIÓNES (0.4.0): selección múltiple para
     OCULTAR o ELIMINAR en lote. */
  $('btn-edit-mode').addEventListener('click', function () { setEditMode(!editMode); });
  $('btn-edit-hide').addEventListener('click', hideSelectedMissions);
  $('btn-edit-delete').addEventListener('click', deleteSelectedMissions);

  /* Barra inferior (0.2.0, render): Mapa, MisióNES, Recompensas y Perfil
     cambian de vista; el botón rosa + NUEVA MISIÓN es la vía de
     crear; el avatar abre el Perfil. */
  $('btn-nav-map').addEventListener('click', function () { setView('mapa'); });
  /* 0.15.0: tocar MISIONES / RECOMPENSAS / PERFIL con el panel contraído lo
     reabre en esa vista (el mapa queda detrás, como siempre). */
  $('btn-nav-missions').addEventListener('click', function () { if (panelCollapsed) setPanelCollapsed(false); setView('misiones'); });
  $('btn-nav-rangos').addEventListener('click', function () { if (panelCollapsed) setPanelCollapsed(false); setView('rangos'); });
  $('btn-nav-perfil').addEventListener('click', function () { if (panelCollapsed) setPanelCollapsed(false); setView('perfil'); });
  $('btn-new-mission').addEventListener('click', function () { openForm(null); });
  $('btn-avatar').addEventListener('click', function () { setView('perfil'); });
  $('btn-cancel-form').addEventListener('click', closeForm);
  /* 0.14.0: la ✕ del formulario cierra igual que CANCELAR (la tarjeta
     flotante se puede cerrar con ✕ o con CANCELAR). */
  var closeFormBtn = $('btn-close-form');
  if (closeFormBtn) closeFormBtn.addEventListener('click', closeForm);
  /* 0.14.0: al cruzar el punto de corte (768 px) se re-aplica la vista
     actual, para que el mapa no quede escondido al girar una tablet o
     al ensanchar la ventana (en ancho el mapa siempre está visible). */
  try {
    var wideMq = window.matchMedia && window.matchMedia('(min-width: 768px)');
    if (wideMq) {
      var onWideChange = function () { setView(currentView); };
      if (wideMq.addEventListener) wideMq.addEventListener('change', onWideChange);
      else if (wideMq.addListener) wideMq.addListener(onWideChange);
    }
  } catch (e) { /* Sin matchMedia: siempre móvil. */ }
  $('mission-form').addEventListener('submit', saveForm);
  $('form-place').addEventListener('input', onPlaceInput);
  /* 0.15.1: cambiar el tipo cambia el editor (compras) y el XP
     calculado; elegir lugar también recalcula el XP por distancia. */
  $('form-type').addEventListener('change', function () { updateFormLootVisibility(); updateFormXp(); });
  $('form-place').addEventListener('change', function () { updateFormXp(); });
  /* 0.15.1: al escribir el lugar el XP se recalcula en vivo (no solo al salir del campo). */
  $('form-place').addEventListener('input', updateFormXp);
  var lootAddBtn = $('btn-form-loot-add');
  if (lootAddBtn) lootAddBtn.addEventListener('click', addFormLootItem);
  var lootNewInput = $('form-loot-new');
  if (lootNewInput) lootNewInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); addFormLootItem(); }
  });
  $('btn-logout').addEventListener('click', logout);
  /* 0.1.1: importar ya no tiene botones a la vista: todo vive detrás
     de la entrada SUGERENCIAS de la leyenda (openSuggestions), que
     abre los dos paneles (calendario y Tasks). */
  /* Al cerrar las sugerencias tras importar, reintentar en secuencia
     las misiones que quedaron sin coordenadas (p. ej. por haber tocado
     AGREGAR varias seguidas y saturar la API). */
  $('btn-close-cal').addEventListener('click', function () { $('cal-suggestions').hidden = true; regeocodeMissingCoords(); });
  $('btn-close-tasks').addEventListener('click', function () { $('tasks-suggestions').hidden = true; regeocodeMissingCoords(); });
  /* 0.1.1: importación masiva (aprobada por Alex). */
  $('btn-cal-all').addEventListener('click', function () { bulkAddCalendar(true); });
  $('btn-cal-selected').addEventListener('click', function () { bulkAddCalendar(false); });
  $('btn-tasks-all').addEventListener('click', function () { bulkAddTasks(true); });
  $('btn-tasks-selected').addEventListener('click', function () { bulkAddTasks(false); });
  $('btn-close-panel').addEventListener('click', function () {
    $('mission-panel').hidden = true;
    selectedId = null;
    renderList();
    refreshOverlayState();
  });
  $('btn-complete').addEventListener('click', function () {
    var m = getMission(selectedId);
    if (!m) return;
    if (m.completed) reopenMission(m); else completeMission(m);
  });
  $('btn-edit').addEventListener('click', function () {
    var m = getMission(selectedId);
    if (m) openForm(m);
  });
  $('btn-delete').addEventListener('click', function () {
    var m = getMission(selectedId);
    if (m) deleteMission(m);
  });
  $('btn-route').addEventListener('click', function () {
    var m = getMission(selectedId);
    if (!m) return;
    requestRoute(m, null, function (msg) { noteInline('note-panel', msg); });
    openMapApps(m);
  });
  /* Cancelar ruta (0.2.1): borra la línea del mapa y esconde el botón. */
  $('btn-cancel-route').addEventListener('click', function () { clearRoute(); });
  /* Navegar en la app (0.15.2): el botón grande de la sección de ruta
     entra al modo navegación con la ruta trazada (sustituye a la
     píldora flotante NAVEGAR eliminada). */
  $('btn-navigate-in-app').addEventListener('click', function () { startNavigation(); });
  /* Cancelar ruta desde la tarjeta (0.15.2): borra la ruta y esconde
     la sección de ruta del panel. */
  $('btn-cancel-route-panel').addEventListener('click', function () {
    clearRoute();
    var box = $('map-apps');
    if (box) box.hidden = true;
  });
  /* SALIR de la navegación (0.3.0): termina el seguimiento, la ruta queda dibujada. */
  $('btn-nav-exit').addEventListener('click', function () { stopNavigation(); });
  $('btn-loot-add').addEventListener('click', function () {
    var m = getMission(selectedId);
    if (!m || !m.items) return;
    addLootItem(m, $('loot-new').value);
    $('loot-new').value = '';
  });
  $('loot-new').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      $('btn-loot-add').click();
    }
  });

  /* Encargos por cercanía (0.12.0, píldora en la 0.14.0): una sola píldora
     con el conteo de encargos cercanos; al tocarla se abre la lista. */
  var btnErrandPill = $('btn-errand-pill');
  if (btnErrandPill) btnErrandPill.addEventListener('click', function () { openErrandList(); });
  var btnErrandPillClose = $('btn-errand-pill-close');
  if (btnErrandPillClose) btnErrandPillClose.addEventListener('click', function (e) {
    e.stopPropagation();
    hideErrandPill();
  });
  attachErrandPillDismiss(); /* 0.14.0: ✕ y deslizar para descartar la píldora. */
  var btnCloseErrands = $('btn-close-errands');
  if (btnCloseErrands) btnCloseErrands.addEventListener('click', function () { closeErrandList(); });
  /* Foto de la actividad (0.12.0): input con captura de cámara en el
     detalle de la misión de encargo/reto completada. */
  var photoInput = $('panel-photo-input');
  if (photoInput) photoInput.addEventListener('change', function () {
    var m = getMission(selectedId);
    var file = photoInput.files && photoInput.files[0];
    if (!m || !file) return;
    downscalePhotoFile(file, function (dataUrl) {
      if (!dataUrl) { noteInline('note-panel', 'NO SE PUDO LEER ESA FOTO.'); return; }
      if (attachMissionPhoto(m, dataUrl)) {
        renderPhotoSection(m);

      }
    });
  });
  var photoRemove = $('btn-photo-remove');
  if (photoRemove) photoRemove.addEventListener('click', function () {
    var m = getMission(selectedId);
    if (!m) return;
    removeMissionPhoto(m);
    renderPhotoSection(m);

  });

  /* Service worker (PWA): solo si hay soporte y no es file:// */
  if ('serviceWorker' in navigator && window.location.protocol.indexOf('http') === 0) {
    navigator.serviceWorker.register('sw.js').then(function (reg) {
      /* Pedir la versión nueva en cuanto exista: en iPhone el SW viejo
         puede seguir controlando la app instalada aunque ya haya una
         versión nueva publicada. */
      if (reg && reg.update) reg.update();
    }).catch(function () {
      /* Sin service worker: la app sigue funcionando online. */
    });
    /* Cuando el SW nuevo toma el control, recargar para usar el código
       nuevo en vez de seguir con el viejo cacheado. */
    var swReloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (swReloaded) return;
      swReloaded = true;
      window.location.reload();
    });
  }
}

document.addEventListener('DOMContentLoaded', init);
