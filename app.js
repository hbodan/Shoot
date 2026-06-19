// ==========================================
// CONSTANTES FÍSICAS Y DE ESCALA
// ==========================================

// Relación de escala en píxeles por metro (1 metro = 10 píxeles).
const SCALE = 10;

// Aceleración de la gravedad constante en metros por segundo al cuadrado (g = 9.8 m/s²).
const G_PHYSICS = 9.8;

// Aceleración de la gravedad convertida a la escala del lienzo del canvas (píxeles/s²).
const G_CANVAS = G_PHYSICS * SCALE;

// Coordenada horizontal en píxeles donde está estacionado el Rover lanzador en tierra.
const ROVER_X = 60;

// Coordenada vertical en píxeles que define el nivel del suelo donde opera el Rover.
const GROUND_Y = 550;

// Radio de colisión en píxeles para decretar que la cápsula atrapó la carga médica (20px = 2 metros).
const COLLISION_RADIUS = 20;

// Desfase vertical de suspensión en píxeles: indica qué tan abajo cuelga el paquete con respecto al centro del dron (18px = 1.8 metros).
const PACKAGE_HANG_OFFSET = 18;

// ==========================================
// VARIABLES DE ESTADO DE LA SIMULACIÓN
// ==========================================

// Elemento HTML Canvas donde se renderiza la física interactiva.
const canvas = document.getElementById('physics-canvas');

// Contexto de renderizado bidimensional del Canvas para dibujar formas geométricas.
const ctx = canvas.getContext('2d');

// Estado de la simulación: 'idle' (en espera), 'running' (activo), 'paused' (pausado), 'success' (éxito), 'failed' (fallo).
let simState = 'idle';

// Tiempo transcurrido de la simulación física expresado en segundos.
let simTime = 0;

// Almacenará la marca de tiempo exacta del frame anterior (en milisegundos) para calcular el paso de tiempo variable.
let lastTime = 0;

// ==========================================
// OBJETOS Y VECTORES DE LA ESCENA
// ==========================================

// Objeto que representa el Dron que sobrevuela la zona aérea.
const drone = {
    // Distancia física horizontal desde el rover de referencia (en metros).
    x0: 60,
    // Altura física inicial vertical sobre el nivel del suelo (en metros).
    y0: 35,
    // Coordenada x del dron en coordenadas de píxeles del lienzo.
    canvasX: 0,
    // Coordenada y del dron en coordenadas de píxeles del lienzo.
    canvasY: 0
};

// Objeto que representa el Paquete Médico (Dropping Monkey).
const medicalPackage = {
    // Coordenada x actual del paquete en píxeles.
    x: 0,
    // Coordenada y actual del paquete en píxeles.
    y: 0,
    // Estado de si la carga se ha liberado (se libera en t = 0 cuando se dispara la cápsula).
    active: false
};

// Objeto que representa la Cápsula Interceptora (Hunter's Projectile).
const capsule = {
    // Coordenada x actual de la cápsula en píxeles en el lienzo.
    x: 0,
    // Coordenada y actual de la cápsula en píxeles en el lienzo.
    y: 0,
    // Velocidad inicial de lanzamiento (m/s) configurada mediante el control deslizante.
    v0: 45,
    // Ángulo inicial de lanzamiento en radianes derivado del control deslizante de grados.
    angleRad: 0,
    // Componente horizontal de la velocidad inicial en píxeles por segundo.
    vx0: 0,
    // Componente vertical de la velocidad inicial en píxeles por segundo (dirección hacia arriba es negativa en el lienzo).
    vy0: 0,
    // Bandera indicadora de si el proyectil se encuentra volando activamente.
    active: false,
    // Arreglo de coordenadas previas para renderizar una estela difuminada de movimiento.
    trail: []
};

// Arreglo de partículas para el sistema de explosión de neón y destellos del escape.
let particles = [];

// ==========================================
// REFERENCIAS A CONTROLES E INPUTS DE LA INTERFAZ
// ==========================================
const inputX0 = document.getElementById('input-x0');
const inputY0 = document.getElementById('input-y0');
const inputV0 = document.getElementById('input-v0');
const inputAngle = document.getElementById('input-angle');
const checkVectors = document.getElementById('check-vectors');
const checkChallenge = document.getElementById('check-challenge');

const valX0 = document.getElementById('val-x0');
const valY0 = document.getElementById('val-y0');
const valV0 = document.getElementById('val-v0');
const valAngle = document.getElementById('val-angle');

const readoutAimAngle = document.getElementById('readout-aim-angle');
const readoutDeviation = document.getElementById('readout-deviation');
const readoutStatusBox = document.getElementById('readout-status-box');

const btnFire = document.getElementById('btn-fire');
const btnPause = document.getElementById('btn-pause');
const btnReset = document.getElementById('btn-reset');
const btnAutoAim = document.getElementById('btn-auto-aim');

const hudTimer = document.getElementById('hud-timer');
const hudStatus = document.getElementById('hud-status');

const resultModal = document.getElementById('result-modal');
const resultTitle = document.getElementById('result-title');
const resultDescription = document.getElementById('result-description');
const btnResultClose = document.getElementById('btn-result-close');

const statTime = document.getElementById('stat-time');
const statAltitude = document.getElementById('stat-altitude');
const statDistance = document.getElementById('stat-distance');
const statSpeed = document.getElementById('stat-speed');

// ==========================================
// FUNCIONES DE CÁLCULO Y SINCRONIZACIÓN DE PARÁMETROS
// ==========================================

// Función que lee los valores de los controles deslizantes y sincroniza el modelo físico y la visualización de la UI.
function syncParameters() {
    // Si la simulación está activa o pausada, bloqueamos la modificación de los parámetros espaciales.
    if (simState === 'running' || simState === 'paused') return;

    // Lee la posición horizontal del dron (metros) desde el slider.
    drone.x0 = parseFloat(inputX0.value);
    // Actualiza la visualización de texto de la distancia horizontal en el panel.
    valX0.textContent = drone.x0;

    // Lee la altura inicial del dron (metros) desde el slider.
    drone.y0 = parseFloat(inputY0.value);
    // Actualiza la visualización de texto de la altura inicial en el panel.
    valY0.textContent = drone.y0;

    // Lee la velocidad de salida de la cápsula (m/s) desde el slider.
    capsule.v0 = parseFloat(inputV0.value);
    // Actualiza la visualización de texto de la velocidad en el panel.
    valV0.textContent = capsule.v0;

    // Lee el ángulo de inclinación del lanzador (grados) con precisión de dos decimales.
    const degAngle = parseFloat(inputAngle.value);
    // Actualiza la visualización de texto del ángulo de lanzamiento con dos decimales de precisión.
    valAngle.textContent = degAngle.toFixed(2);
    // Convierte el ángulo a radianes para los cálculos trigonométricos de Javascript.
    capsule.angleRad = degAngle * Math.PI / 180;

    // Calcula las posiciones iniciales en píxeles del dron en el lienzo.
    // Posición X del dron: Suma el desfase de la posición del rover más la distancia multiplicada por el factor de escala.
    drone.canvasX = ROVER_X + drone.x0 * SCALE;
    // Posición Y del dron: Resta de la coordenada del suelo la altura multiplicada por el factor de escala (el lienzo crece hacia abajo).
    drone.canvasY = GROUND_Y - drone.y0 * SCALE;

    // Iguala las posiciones iniciales de la carga médica a la posición del dron agregando el desfase de suspensión vertical.
    // Esto previene que el paquete se mueva físicamente en el aire antes del disparo.
    medicalPackage.x = drone.canvasX;
    medicalPackage.y = drone.canvasY + PACKAGE_HANG_OFFSET;

    // Inicializa la posición de la cápsula dentro de la boca del cañón del Rover táctico.
    capsule.x = ROVER_X;
    capsule.y = GROUND_Y;

    // Calcula la altura física neta del paquete médico por encima del rover (dron.y0 menos el desfase convertido a metros).
    const pkgHeightMeters = drone.y0 - (PACKAGE_HANG_OFFSET / SCALE);

    // Calcula el ángulo matemático óptimo de colisión directa apuntando exactamente al paquete: tan(θ) = AlturaPaquete / Distancia.
    const targetAimRad = Math.atan2(pkgHeightMeters, drone.x0);
    // Convierte el ángulo óptimo calculado de radianes a grados.
    const targetAimDeg = targetAimRad * 180 / Math.PI;
    // Muestra en el panel de telemetría el ángulo óptimo con dos decimales.
    readoutAimAngle.textContent = targetAimDeg.toFixed(2) + '°';

    // Determina la diferencia o desviación entre el ángulo ajustado por el usuario y el óptimo.
    const deviation = degAngle - targetAimDeg;
    // Escribe la desviación en la interfaz anteponiendo un signo positivo si es mayor o igual a cero.
    readoutDeviation.textContent = (deviation >= 0 ? '+' : '') + deviation.toFixed(2) + '°';

    // Calcula la velocidad mínima necesaria para alcanzar horizontalmente la posición de la carga antes de tocar el suelo.
    // Usamos la fórmula física t_limite = sqrt(2 * h_paquete / g). El proyectil debe cruzar la distancia en t_cruzar <= t_limite.
    // Esto se traduce en: v_cruce_minima = drone.x0 / (cos(theta) * t_limite).
    const tLimit = Math.sqrt((2 * pkgHeightMeters) / G_PHYSICS);
    // Velocidad horizontal instantánea requerida.
    const vxRequired = drone.x0 / tLimit;
    // Velocidad nominal mínima requerida (v_min = vx_min / cos(theta)).
    const vMinRequired = vxRequired / Math.cos(capsule.angleRad);

    // Si la desviación es inferior a 0.2 grados y la velocidad de lanzamiento es suficiente para completar la intercepción en el aire
    if (Math.abs(deviation) < 0.2 && capsule.v0 >= vMinRequired) {
        // Modifica la caja de estado del panel para anunciar una alineación correcta en verde.
        readoutStatusBox.textContent = "AIM SECURED // ALINEADO";
        // Cambia la clase CSS de la caja táctica a modo alineado (neon verde).
        readoutStatusBox.className = "telemetry-status-box status-aligned";
    } else if (Math.abs(deviation) < 0.2 && capsule.v0 < vMinRequired) {
        // Si el ángulo es correcto pero la velocidad es baja, informamos de impacto en el suelo (fallo).
        readoutStatusBox.textContent = "VELOCIDAD INSUFICIENTE";
        // Cambia la clase CSS a modo desalineado (neon magenta).
        readoutStatusBox.className = "telemetry-status-box status-misaligned";
    } else {
        // Si la desviación es mayor, informa de una trayectoria no sincronizada en color magenta.
        readoutStatusBox.textContent = "WARNING // DESALINEADO";
        // Cambia la clase CSS de la caja de estado a modo desalineado (neon magenta).
        readoutStatusBox.className = "telemetry-status-box status-misaligned";
    }

    // Recupera la referencia del panel de telemetría para controlar su visibilidad
    // Recupera la referencia del panel de telemetría para controlar su visibilidad
const telemetryBoard = document.querySelector('.telemetry-board');
// Si el Modo Desafío está activo, ocultamos las asistencias visuales e indicativas del panel
if (checkChallenge.checked) {
    // Oculta el panel de telemetría de apuntado
    telemetryBoard.classList.add('hidden');
    // Oculta el botón de auto-apuntado asistido
    btnAutoAim.classList.add('hidden');
    // En modo desafío, forzamos la visualización de los vectores
    checkVectors.checked = true;
} else {
    // Muestra el panel de telemetría de apuntado si se desactiva el Modo Desafío
    telemetryBoard.classList.remove('hidden');
    // Muestra el botón de auto-apuntado asistido
    btnAutoAim.classList.remove('hidden');
}
    // Si el Modo Desafío está activo, ocultamos las asistencias visuales e indicativas del panel
    if (checkChallenge.checked) {
        // Oculta el panel de telemetría de apuntado
        telemetryBoard.classList.add('hidden');
        // Oculta el botón de auto-apuntado asistido
        btnAutoAim.classList.add('hidden');
    } else {
        // Muestra el panel de telemetría de apuntado si se desactiva el Modo Desafío
        telemetryBoard.classList.remove('hidden');
        // Muestra el botón de auto-apuntado asistido
        btnAutoAim.classList.remove('hidden');
    }

    // Calcula las componentes vectoriales iniciales de velocidad en píxeles/segundo.
    // vx0 = v0 * cos(θ) * SCALE (conversión de m/s a px/s).
    capsule.vx0 = capsule.v0 * Math.cos(capsule.angleRad) * SCALE;
    // vy0 = -v0 * sin(θ) * SCALE (negativo porque el movimiento hacia arriba disminuye la coordenada y del canvas).
    capsule.vy0 = -capsule.v0 * Math.sin(capsule.angleRad) * SCALE;

    // Vacía el historial de la estela de la cápsula para que esté limpio al disparar.
    capsule.trail = [];
}

// Función que automatiza la alineación angular óptima hacia la posición de la Carga Médica.
function setOptimalAim() {
    // Altura física del paquete médico suspendido bajo el dron (y0 - 1.8 metros).
    const pkgHeightMeters = drone.y0 - (PACKAGE_HANG_OFFSET / SCALE);
    // Calcula el ángulo trigonométrico directo en radianes entre el Rover y el centro del paquete.
    const targetAimRad = Math.atan2(pkgHeightMeters, drone.x0);
    // Pasa el ángulo a grados sexagesimales.
    const targetAimDeg = targetAimRad * 180 / Math.PI;
    // Asigna el valor calculado con alta precisión al control deslizante del ángulo en la UI.
    inputAngle.value = targetAimDeg.toFixed(2);
    // Fuerza la actualización general de los parámetros para redibujar la escena.
    syncParameters();
}

// ==========================================
// SISTEMA DE PARTÍCULAS
// ==========================================

// Función constructora para instanciar partículas con movimiento independiente y desvanecimiento progresivo.
function createParticle(x, y, color, speedScale = 1, sizeScale = 1) {
    // Genera un ángulo aleatorio en el espectro completo de 360 grados.
    const angle = Math.random() * Math.PI * 2;
    // Modula la magnitud de la velocidad de dispersión aleatoriamente.
    const speed = (Math.random() * 5 + 2) * speedScale;
    // Agrega el nuevo objeto de partícula al arreglo global.
    particles.push({
        // Posición X actual de la partícula en píxeles.
        x: x,
        // Posición Y actual de la partícula en píxeles.
        y: y,
        // Componente horizontal del vector velocidad de la partícula.
        vx: Math.cos(angle) * speed,
        // Componente vertical del vector velocidad de la partícula.
        vy: Math.sin(angle) * speed,
        // Radio inicial de la forma circular de la partícula.
        radius: (Math.random() * 3 + 2) * sizeScale,
        // Opacidad inicial o tiempo de vida de la partícula.
        alpha: 1,
        // Velocidad de desvanecimiento por frame.
        decay: Math.random() * 0.025 + 0.01,
        // Color hexadecimal o rgb asignado a la partícula.
        color: color
    });
}

// Actualiza el movimiento y la opacidad de todas las partículas activas, eliminando las desgastadas.
function updateParticles() {
    // Recorre el arreglo de partículas desde el final hacia el principio para evitar fallos de índice al borrar elementos.
    for (let i = particles.length - 1; i >= 0; i--) {
        // Obtiene la referencia de la partícula actual.
        const p = particles[i];
        // Desplaza la partícula horizontalmente sumando su velocidad.
        p.x += p.vx;
        // Desplaza la partícula verticalmente sumando su velocidad.
        p.y += p.vy;
        // Reduce el canal alfa de visibilidad de la partícula según su tasa de decaimiento.
        p.alpha -= p.decay;
        // Si la opacidad de la partícula desciende a cero o menos, la eliminamos del arreglo.
        if (p.alpha <= 0) {
            // Remueve una posición en el índice actual.
            particles.splice(i, 1);
        }
    }
}

// Dibuja el conjunto de partículas remanentes sobre el canvas aplicando composición cromática aditiva.
function drawParticles() {
    // Itera todas las partículas vivas.
    particles.forEach(p => {
        // Guarda el estado gráfico actual.
        ctx.save();
        // Establece la propiedad global de opacidad en el canvas.
        ctx.globalAlpha = p.alpha;
        // Habilita el modo de fusión de colores de neón con brillo acumulado.
        ctx.globalCompositeOperation = 'screen';
        // Inicia la ruta de dibujo.
        ctx.beginPath();
        // Dibuja un arco de círculo cerrado con las coordenadas y el radio de la partícula.
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        // Define el color de relleno.
        ctx.fillStyle = p.color;
        // Aplica una sombra luminosa difusa a la partícula para asemejar un brillo de neón.
        ctx.shadowBlur = 8;
        // Asigna el color del resplandor de la sombra coincidiendo con el color de la partícula.
        ctx.shadowColor = p.color;
        // Rellena la figura circular en el canvas.
        ctx.fill();
        // Restaura el estado de dibujo anterior para no interferir con otros renderizados.
        ctx.restore();
    });
}

// ==========================================
// LÓGICA DE DIBUJO Y REPRESENTACIÓN DEL LIENZO
// ==========================================

// Renderiza el fondo del cielo estrellado, la rejilla táctica y la línea del horizonte tecnológico.
function drawBackground() {
    // Limpia por completo los píxeles del lienzo antes del nuevo dibujado.
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Rellena el fondo con un color gris azulado muy oscuro para no depender del CSS y garantizar contraste en descargas de imagen.
    ctx.fillStyle = '#030611';
    // Pinta el rectángulo completo de fondo.
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Dibuja líneas verticales y horizontales de la grilla táctica del HUD espacial.
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.04)';
    // Define el grosor del pincel de la rejilla.
    ctx.lineWidth = 1;
    // Dibuja las líneas verticales espaciadas cada 40 píxeles (4 metros).
    for (let x = 0; x < canvas.width; x += 40) {
        // Inicia la ruta para la línea vertical.
        ctx.beginPath();
        // Desplaza el cursor al borde superior en x.
        ctx.moveTo(x, 0);
        // Traza la línea hacia el borde inferior en x.
        ctx.lineTo(x, canvas.height);
        // Plasma la línea en el lienzo.
        ctx.stroke();
    }
    // Dibuja las líneas horizontales espaciadas cada 40 píxeles.
    for (let y = 0; y < canvas.height; y += 40) {
        // Inicia la ruta para la línea horizontal.
        ctx.beginPath();
        // Desplaza el cursor al extremo izquierdo en y.
        ctx.moveTo(0, y);
        // Traza la línea hacia el extremo derecho en y.
        ctx.lineTo(canvas.width, y);
        // Plasma la línea.
        ctx.stroke();
    }

    // Dibuja el límite físico del suelo (línea de horizonte cibernético).
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.3)';
    // Ajusta el grosor a 2 píxeles para destacar el terreno.
    ctx.lineWidth = 2;
    // Inicia la ruta de la línea de tierra.
    ctx.beginPath();
    // Desplaza la pluma al extremo izquierdo de la línea del suelo.
    ctx.moveTo(0, GROUND_Y);
    // Traza la línea hasta el extremo derecho.
    ctx.lineTo(canvas.width, GROUND_Y);
    // Aplica el delineado en el canvas.
    ctx.stroke();

    // Pinta un gradiente sutil y tecnológico en el suelo simulando una zona de aterrizaje táctica.
    const groundGrad = ctx.createLinearGradient(0, GROUND_Y, 0, canvas.height);
    // Define el color de inicio del gradiente del suelo (cyan translúcido).
    groundGrad.addColorStop(0, 'rgba(0, 240, 255, 0.05)');
    // Define el color final del gradiente en el borde inferior.
    groundGrad.addColorStop(1, 'rgba(0, 240, 255, 0.0)');
    // Asigna el gradiente como estilo de relleno.
    ctx.fillStyle = groundGrad;
    // Pinta el bloque de tierra inferior debajo del nivel del suelo.
    ctx.fillRect(0, GROUND_Y, canvas.width, canvas.height - GROUND_Y);
}

// Renderiza el Rover de Rescate en tierra, rotando su torreta según el ángulo seleccionado.
function drawRover() {
    // Guarda el estado actual de la matriz de transformación del canvas.
    ctx.save();
    // Desplaza el origen de coordenadas al centro de giro del cañón del Rover.
    ctx.translate(ROVER_X, GROUND_Y);

    // Dibuja el chasis principal del vehículo en tierra.
    ctx.fillStyle = '#1e293b';
    // Traza un rectángulo redondeado simulando el chasis blindado del Rover.
    ctx.beginPath();
    // Dibuja la geometría del cuerpo del rover.
    ctx.rect(-35, -18, 65, 18);
    // Rellena el chasis.
    ctx.fill();
    // Dibuja una línea decorativa de neón cyan en el lateral del rover.
    ctx.strokeStyle = varColor('--cyan-neon');
    // Grosor de la línea decorativa.
    ctx.lineWidth = 1.5;
    // Aplica el trazo a la forma exterior.
    ctx.stroke();

    // Dibuja las ruedas de oruga tácticas del Rover de rescate.
    ctx.fillStyle = '#0f172a';
    // Rueda trasera izquierda.
    ctx.beginPath(); ctx.arc(-25, 0, 8, 0, Math.PI * 2); ctx.fill();
    // Rueda central.
    ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.fill();
    // Rueda delantera derecha.
    ctx.beginPath(); ctx.arc(20, 0, 8, 0, Math.PI * 2); ctx.fill();

    // Dibuja el núcleo luminoso de energía del motor del Rover (luz verde esmeralda).
    ctx.fillStyle = varColor('--green-neon');
    // Dibuja el punto luminoso del generador.
    ctx.beginPath();
    // Genera el círculo pequeño indicador.
    ctx.arc(-10, -9, 3, 0, Math.PI * 2);
    // Rellena la luz indicadora del Rover.
    ctx.fill();

    // Rotación e inclinación del cañón electromagnético del Rover.
    // Rotamos la matriz de dibujo en sentido horario. El ángulo de la física θ va hacia arriba, por lo que rotamos por -capsule.angleRad.
    ctx.rotate(-capsule.angleRad);

    // Dibuja el cañón de riel (Railgun) cilíndrico del Rover.
    ctx.fillStyle = '#475569';
    // Inicia la forma del cañón de disparo.
    ctx.beginPath();
    // Rectángulo del barril de salida del proyectil.
    ctx.rect(-5, -6, 45, 6);
    // Rellena el cañón.
    ctx.fill();

    // Dibuja el anillo acelerador magnético en la punta del cañón (color magenta de alta energía).
    ctx.fillStyle = varColor('--magenta-neon');
    // Inicia el dibujo del anillo del cañón.
    ctx.beginPath();
    // Rectángulo en el extremo del cañón de disparo.
    ctx.rect(32, -7, 6, 8);
    // Rellena la bobina aceleradora.
    ctx.fill();

    // Restaura la matriz de transformación para que el resto de los dibujos no se vean afectados por el ángulo y la traslación del Rover.
    ctx.restore();
}

// Renderiza el Dron de recarga médica flotando en el espacio aéreo.
function drawDrone() {
    // Guarda el contexto gráfico.
    ctx.save();
    
    // Calculamos el balanceo continuo basado en el tiempo para que flote a 60fps constantes.
    // La fórmula sinusoidal produce un movimiento suave oscilatorio de flotación vertical.
    const hoverOffset = Math.sin(Date.now() * 0.003) * 6;

    // Desplaza las coordenadas del canvas a la posición del Dron afectada por el balanceo vertical.
    ctx.translate(drone.canvasX, drone.canvasY + hoverOffset);

    // Dibuja el chasis central del fuselaje del Dron Quadcopter.
    ctx.fillStyle = '#0f172a';
    // Traza la forma de la cabina central.
    ctx.beginPath();
    // Dibuja un arco para la parte superior redondeada del fuselaje.
    ctx.arc(0, -6, 12, 0, Math.PI * 2);
    // Pinta la forma interior.
    ctx.fill();
    // Bordea el fuselaje con neón cyan.
    ctx.strokeStyle = varColor('--cyan-neon');
    // Ajusta el grosor.
    ctx.lineWidth = 2;
    // Plasma el trazo de borde del fuselaje.
    ctx.stroke();

    // Dibuja los brazos izquierdo y derecho estabilizadores de los motores.
    ctx.strokeStyle = '#334155';
    // Aumenta el grosor para simular vigas de soporte de fibra de carbono.
    ctx.lineWidth = 4;
    // Inicia la estructura de los brazos del dron.
    ctx.beginPath();
    // Brazo izquierdo.
    ctx.moveTo(-10, -6); ctx.lineTo(-28, -12);
    // Brazo derecho.
    ctx.moveTo(10, -6); ctx.lineTo(28, -12);
    // Pinta los brazos metálicos.
    ctx.stroke();

    // Dibuja los dos motores protectores de las hélices en los extremos.
    ctx.fillStyle = '#1e293b';
    // Motor izquierdo.
    ctx.beginPath(); ctx.rect(-34, -16, 12, 6); ctx.fill();
    // Motor derecho.
    ctx.beginPath(); ctx.rect(22, -16, 12, 6); ctx.fill();

    // Hélices giratorias (efecto visual de velocidad angular mediante arcos delgados).
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
    // Ajusta el grosor del hilo de la hélice.
    ctx.lineWidth = 1.5;
    // Modulador de rotación en base al tiempo actual del reloj del procesador.
    const propAngle = (Date.now() * 0.06) % (Math.PI * 2);

    // Renderizado de hélice izquierda.
    ctx.save();
    // Traslada el cursor al centro del motor izquierdo.
    ctx.translate(-28, -13);
    // Rota según el temporizador rápido.
    ctx.rotate(propAngle);
    // Inicia ruta de las palas de la hélice izquierda.
    ctx.beginPath(); ctx.moveTo(-16, 0); ctx.lineTo(16, 0); ctx.stroke();
    // Restaura para la siguiente hélice.
    ctx.restore();

    // Renderizado de hélice derecha.
    ctx.save();
    // Traslada el cursor al centro del motor derecho.
    ctx.translate(28, -13);
    // Rota en la dirección contraria para mayor realismo físico de torque.
    ctx.rotate(-propAngle);
    // Inicia ruta de las palas de la hélice derecha.
    ctx.beginPath(); ctx.moveTo(-16, 0); ctx.lineTo(16, 0); ctx.stroke();
    // Restaura.
    ctx.restore();

    // Dibuja luces indicadoras de posición intermitentes en color magenta.
    // Parpadea de forma intermitente cada segundo dividiendo la marca temporal.
    if (Math.floor(Date.now() / 500) % 2 === 0) {
        // Selecciona el color magenta brillante de alerta.
        ctx.fillStyle = varColor('--magenta-neon');
        // Baliza izquierda.
        ctx.beginPath(); ctx.arc(-28, -8, 2, 0, Math.PI * 2); ctx.fill();
        // Baliza derecha.
        ctx.beginPath(); ctx.arc(28, -8, 2, 0, Math.PI * 2); ctx.fill();
    }

    // Restaura el lienzo.
    ctx.restore();
}

// Renderiza el Paquete Médico que cae libremente desde la posición del Dron.
function drawMedicalPackage() {
    // Guarda el contexto gráfico.
    ctx.save();
    // Desplaza el origen a las coordenadas actuales del paquete de rescate (el cual permanece estático en idle).
    ctx.translate(medicalPackage.x, medicalPackage.y);

    // Si el paquete ya se ha soltado del Dron (active === true), dibuja líneas de suspensión del paracaídas/thruster.
    if (medicalPackage.active) {
        // Configura una línea discontinua de color cyan para simular cuerdas electromagnéticas de desaceleración.
        ctx.strokeStyle = 'rgba(0, 240, 255, 0.4)';
        // Grosor fino.
        ctx.lineWidth = 1;
        // Inicia el trazado de cuerdas estabilizadoras.
        ctx.beginPath();
        // Línea izquierda del paracaídas virtual.
        ctx.moveTo(-10, -10); ctx.lineTo(-25, -25);
        // Línea derecha del paracaídas virtual.
        ctx.moveTo(10, -10); ctx.lineTo(25, -25);
        // Dibuja la línea en el lienzo.
        ctx.stroke();

        // Dibuja un domo luminoso representando el escudo electromagnético del paracaídas energético.
        ctx.strokeStyle = varColor('--cyan-neon');
        // Grosor intermedio.
        ctx.lineWidth = 2;
        // Inicia arco.
        ctx.beginPath();
        // Traza un arco semicircular por encima del contenedor.
        ctx.arc(0, -28, 25, Math.PI, 0);
        // Pinta el contorno del escudo electromagnético.
        ctx.stroke();
    } else {
        // Si la simulación está en reposo (idle), dibujamos un cable electromagnético que va
        // desde el dron en movimiento oscilatorio hasta la carga que está perfectamente inmóvil.
        // Esto le da un aspecto dinámico excelente sin alterar las coordenadas físicas de colisión.
        ctx.strokeStyle = '#64748b';
        // Grosor fino del gancho de sujeción.
        ctx.lineWidth = 2;
        // Inicia la ruta de sujeción.
        ctx.beginPath();
        // Calcula el desfase instantáneo en Y del dron.
        const hoverOffset = Math.sin(Date.now() * 0.003) * 6;
        // Traza el cable conectando la base del dron oscilatorio con el paquete estático (en Y = 0 local).
        ctx.moveTo(0, -PACKAGE_HANG_OFFSET + hoverOffset); 
        ctx.lineTo(0, 0);
        // Plasma la sujeción.
        ctx.stroke();
    }

    // Dibuja la estructura cuadrada contenedora del paquete médico de rescate.
    ctx.fillStyle = '#0f172a';
    // Traza la ruta rectangular.
    ctx.beginPath();
    // Dibuja un cuadrado de 20x20 píxeles centrado en su eje (2 metros de lado físico).
    ctx.rect(-10, -10, 20, 20);
    // Rellena el módulo de carga.
    ctx.fill();

    // Bordea el paquete con color esmeralda (indicador de carga médica lista).
    ctx.strokeStyle = varColor('--green-neon');
    // Grosor del contorno del contenedor.
    ctx.lineWidth = 2;
    // Dibuja los bordes verdes.
    ctx.stroke();

    // Dibuja el símbolo de la cruz médica de emergencia en el centro del contenedor.
    ctx.fillStyle = varColor('--green-neon');
    // Barra vertical de la cruz.
    ctx.fillRect(-2, -7, 4, 14);
    // Barra horizontal de la cruz.
    ctx.fillRect(-7, -2, 14, 4);

    // Restaura el lienzo.
    ctx.restore();
}

// Renderiza la cápsula electromagnética de intercepción disparada por el Rover.
function drawCapsule() {
    // Si la cápsula no ha sido disparada o no está activa en la física, no la dibujamos.
    if (!capsule.active) return;

    // Dibuja la estela luminosa o rastro histórico de la trayectoria de la cápsula.
    // Guarda contexto.
    ctx.save();
    // Ajusta el grosor de la estela a 3 píxeles.
    ctx.lineWidth = 3;
    // Itera a través del historial de coordenadas previas del proyectil.
    for (let i = 1; i < capsule.trail.length; i++) {
        // Obtiene la posición inicial de la línea.
        const p1 = capsule.trail[i - 1];
        // Obtiene la posición final de la línea.
        const p2 = capsule.trail[i];
        // Calcula el factor de atenuación de opacidad según la antigüedad del punto.
        const alpha = i / capsule.trail.length;
        // Asigna un gradiente de color que se apaga y pasa de magenta a translúcido.
        ctx.strokeStyle = `rgba(255, 0, 85, ${alpha * 0.5})`;
        // Inicia ruta de dibujo.
        ctx.beginPath();
        // Mueve la pluma al punto inicial anterior.
        ctx.moveTo(p1.x, p1.y);
        // Traza línea al punto actual.
        ctx.lineTo(p2.x, p2.y);
        // Ejecuta la impresión de la estela.
        ctx.stroke();
    }
    // Restaura.
    ctx.restore();

    // Guarda el contexto para dibujar el cuerpo de la cápsula interceptora.
    ctx.save();
    // Traslada el origen al punto del centro de gravedad de la cápsula.
    ctx.translate(capsule.x, capsule.y);

    // Calcula el ángulo de inclinación del vector de velocidad instantáneo para alinear el morro del misil con su trayectoria.
    const instVx = capsule.vx0;
    // Calcula la velocidad vertical instantánea afectada por la aceleración de la gravedad.
    const instVy = capsule.vy0 + G_CANVAS * simTime;
    // Calcula el ángulo instantáneo con arcotangente del vector velocidad actual.
    const instAngle = Math.atan2(instVy, instVx);
    // Rota la cápsula para encarar la dirección física del avance parabólico.
    ctx.rotate(instAngle);

    // Dibuja el cuerpo balístico de la cápsula.
    ctx.fillStyle = '#e2e8f0';
    // Inicia.
    ctx.beginPath();
    // Morro.
    ctx.moveTo(15, 0);
    // Lateral trasero superior.
    ctx.lineTo(-10, -5);
    // Lateral trasero inferior.
    ctx.lineTo(-10, 5);
    // Cierra.
    ctx.closePath();
    // Rellena.
    ctx.fill();

    // Agrega cubierta protectora magenta en el frente.
    ctx.fillStyle = varColor('--magenta-neon');
    // Inicia.
    ctx.beginPath();
    // Punta.
    ctx.moveTo(15, 0);
    // Costado superior.
    ctx.lineTo(5, -3);
    // Costado inferior.
    ctx.lineTo(5, 3);
    // Cierra.
    ctx.closePath();
    // Rellena.
    ctx.fill();

    // Tobera propulsora de plasma.
    ctx.fillStyle = varColor('--cyan-neon');
    // Rectángulo de expulsión.
    ctx.fillRect(-14, -3, 4, 6);

    // Restaura.
    ctx.restore();

    // Genera de forma continua pequeñas chispas de plasma detrás de la tobera.
    if (simState === 'running') {
        // Cola en base al ángulo instantáneo.
        const tailX = capsule.x - Math.cos(instAngle) * 15;
        // Altura vertical de la cola.
        const tailY = capsule.y - Math.sin(instAngle) * 15;
        // Crea partículas de fuego propulsor.
        createParticle(tailX, tailY, Math.random() > 0.4 ? varColor('--magenta-neon') : varColor('--warning-amber'), 0.5, 0.6);
    }
}

// Dibuja los vectores físicos, trayectorias predichas y líneas de visión si la opción está habilitada.
function drawVectorsAndTraces() {
    // Detiene la función si el usuario desmarcó el checkbox de vectores de la UI.
    if (!checkVectors.checked) return;

    // ==========================================
    // LÍNEA DE VISIÓN DIRECTA (AIM LINE)
    // ==========================================
    // Guarda contexto.
    ctx.save();
    // Ajusta una línea de comandos discontinua para la visualización táctica.
    ctx.setLineDash([5, 5]);
    // Ajusta el color al tono neón cyan de baja intensidad.
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.45)';
    // Grosor de línea fino.
    ctx.lineWidth = 1.5;
    // Inicia trazado de mira directa.
    ctx.beginPath();
    // Origen: Pivote del cañón del Rover táctico.
    ctx.moveTo(ROVER_X, GROUND_Y);
    // Destino: Apunta exactamente al centro físico de la carga médica (medicalPackage.x, medicalPackage.y).
    ctx.lineTo(medicalPackage.x, medicalPackage.y);
    // Dibuja la línea en pantalla.
    ctx.stroke();
    // Restaura.
    ctx.restore();

    // Escribe la etiqueta matemática del ángulo de tiro óptimo al lado de la línea de mira en modo preparación.
    if (simState === 'idle') {
        // Calcula la altura neta de la carga.
        const pkgHeightMeters = drone.y0 - (PACKAGE_HANG_OFFSET / SCALE);
        // Ajusta parámetros tipográficos.
        ctx.fillStyle = 'rgba(0, 240, 255, 0.7)';
        // Tamaño pequeño de la fuente táctica.
        ctx.font = '10px Orbitron';
        // Escribe la etiqueta del vector encima del origen del disparo con 2 decimales.
        ctx.fillText(`VECTOR DE APUNTADO DIRECTO: θ = ${(Math.atan2(pkgHeightMeters, drone.x0) * 180 / Math.PI).toFixed(2)}°`, ROVER_X + 20, GROUND_Y - 25);
    }

    // ==========================================
    // PREDICCIÓN DE TRAYECTORIAS (PRE-FLIGHT PLOT)
    // ==========================================
    if (simState === 'idle') {
        
        // --- Trayectoria de Caída del Paquete Médico ---
        // Guarda contexto.
        ctx.save();
        // Ajusta línea punteada fina de color verde esmeralda.
        ctx.setLineDash([3, 4]);
        // Color verde de seguridad médica.
        ctx.strokeStyle = 'rgba(0, 255, 102, 0.35)';
        // Inicia ruta de caída libre predicha.
        ctx.beginPath();
        // Comienza en la posición del paquete suspendido bajo el dron.
        ctx.moveTo(medicalPackage.x, medicalPackage.y);
        // Traza una recta vertical continua hacia abajo hasta el suelo.
        ctx.lineTo(medicalPackage.x, GROUND_Y);
        // Plasma la trayectoria.
        ctx.stroke();
        // Restaura.
        ctx.restore();

        // --- Trayectoria Parabólica del Interceptor ---
        // Guarda contexto.
        ctx.save();
        // Ajusta línea discontinua magenta de alta velocidad.
        ctx.setLineDash([4, 4]);
        // Color magenta translúcido.
        ctx.strokeStyle = 'rgba(255, 0, 85, 0.4)';
        // Inicia trazado parabólico.
        ctx.beginPath();
        // Comienza en la boca del cañón del Rover.
        ctx.moveTo(ROVER_X, GROUND_Y);

        // Grafica la parábola analítica mediante pequeños intervalos de tiempo simulado (de t = 0 a t = 3 segundos).
        for (let t_sim = 0; t_sim <= 3.0; t_sim += 0.05) {
            // Ecuación de posición horizontal teórica: x = x_rover + (v0 * cos(θ) * SCALE) * t.
            const testX = ROVER_X + (capsule.v0 * Math.cos(capsule.angleRad) * SCALE) * t_sim;
            // Ecuación de posición vertical teórica: y = y_rover - (v0 * sin(θ) * SCALE) * t + 0.5 * g_canvas * t².
            const testY = GROUND_Y - (capsule.v0 * Math.sin(capsule.angleRad) * SCALE) * t_sim + 0.5 * G_CANVAS * t_sim * t_sim;
            
            // Si el punto calculado se sale de los límites laterales del canvas o desciende del suelo, detenemos el trazado.
            if (testX > canvas.width || testY > GROUND_Y) {
                // Traza la línea final hasta el punto de impacto simulado.
                ctx.lineTo(testX, Math.min(testY, GROUND_Y));
                // Interrumpe el bucle de integración.
                break;
            }
            // Extiende la línea al punto calculado intermedio de la parábola.
            ctx.lineTo(testX, testY);
        }
        // Imprime la curva parabólica en la pantalla.
        ctx.stroke();
        // Restaura.
        ctx.restore();
    }

    // ==========================================
    // VECTORES DINÁMICOS DURANTE EL VUELO (FÍSICA ACTIVA)
    // ==========================================
    if ((simState === 'running' || simState === 'paused') && capsule.active) {
        
        // --- Vector de Velocidad de la Cápsula (Flecha Magenta) ---
        // Guarda contexto.
        ctx.save();
        // Origen en el centro de la cápsula.
        ctx.translate(capsule.x, capsule.y);
        // Componentes instantáneas del vector velocidad.
        const instVx = capsule.vx0;
        // vy = vy0 + g*t (en píxeles/segundo).
        const instVy = capsule.vy0 + G_CANVAS * simTime;
        // Calculamos la magnitud de la velocidad en píxeles.
        const velMag = Math.sqrt(instVx * instVx + instVy * instVy);
        // Normalizamos y escalamos el vector gráfico.
        const arrowLength = Math.min(velMag * 0.1, 80);
        // Dirección angular instantánea.
        const instAngle = Math.atan2(instVy, instVx);
        // Rota la flecha.
        ctx.rotate(instAngle);

        // Dibuja el cuerpo de la flecha.
        ctx.strokeStyle = varColor('--magenta-neon');
        // Grosor grueso.
        ctx.lineWidth = 2;
        // Inicia.
        ctx.beginPath();
        // Origen.
        ctx.moveTo(0, 0);
        // Destino.
        ctx.lineTo(arrowLength, 0);
        // Dibuja.
        ctx.stroke();

        // Cabeza de la flecha del vector.
        ctx.fillStyle = varColor('--magenta-neon');
        // Inicia cabeza triangular.
        ctx.beginPath();
        // Punta.
        ctx.moveTo(arrowLength, 0);
        // Costado superior.
        ctx.lineTo(arrowLength - 6, -3);
        // Costado inferior.
        ctx.lineTo(arrowLength - 6, 3);
        // Cierra.
        ctx.closePath();
        // Pinta.
        ctx.fill();

        // Escribe el valor instantáneo de la velocidad encima de la flecha.
        ctx.rotate(-instAngle);
        // Color blanco.
        ctx.fillStyle = '#fff';
        // Tipografía técnica.
        ctx.font = '10px Orbitron';
        // Escribe velocidad en m/s.
        ctx.fillText(`v_inst = ${(velMag / SCALE).toFixed(1)} m/s`, 10, -15);
        // Restaura.
        ctx.restore();

        // --- Vector de Gravedad G en el Paquete Médico (Flecha Amarilla) ---
        if (medicalPackage.active) {
            // Guarda contexto.
            ctx.save();
            // Origen en el centro de la carga médica.
            ctx.translate(medicalPackage.x, medicalPackage.y);
            // Dibuja línea vertical de longitud fija hacia abajo (ej. 30px).
            ctx.strokeStyle = varColor('--warning-amber');
            // Grosor medio.
            ctx.lineWidth = 2;
            // Inicia.
            ctx.beginPath();
            // Origen.
            ctx.moveTo(0, 0);
            // Destino.
            ctx.lineTo(0, 30);
            // Dibuja.
            ctx.stroke();

            // Punta de flecha de la gravedad.
            ctx.fillStyle = varColor('--warning-amber');
            // Inicia.
            ctx.beginPath();
            // Punta hacia abajo.
            ctx.moveTo(0, 30);
            // Esquina izquierda.
            ctx.lineTo(-4, 24);
            // Esquina derecha.
            ctx.lineTo(4, 24);
            // Cierra.
            ctx.closePath();
            // Pinta.
            ctx.fill();

            // Etiqueta el valor de la aceleración.
            ctx.fillStyle = '#fff';
            // Tipografía.
            ctx.font = '10px Orbitron';
            // Escribe aceleración.
            ctx.fillText(`g = 9.8 m/s²`, 8, 25);
            // Restaura.
            ctx.restore();
        }
    }
}

// Función auxiliar para recuperar los valores de las variables CSS personalizadas del tema en la hoja de estilos.
function varColor(name) {
    // Retorna el valor string de la variable CSS del documento raíz.
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

// Dibuja el conjunto completo de componentes de la escena física en el Canvas.
function drawScene() {
    // Dibuja el fondo y la grilla.
    drawBackground();
    // Dibuja los vectores y trayectorias predichas en segundo plano.
    drawVectorsAndTraces();
    // Dibuja el Rover en tierra.
    drawRover();
    // Dibuja el Dron Quadcopter en el aire.
    drawDrone();
    // Dibuja la Carga Médica.
    drawMedicalPackage();
    // Dibuja el proyectil (Cápsula) y su estela de propulsión.
    drawCapsule();
    // Renderiza las partículas activas del sistema de explosión o escape.
    drawParticles();
}

// ==========================================
// DETECCIÓN DE COLISIONES SÓLIDA (CCD + DISCRETA)
// ==========================================

// Evalúa si ha habido colisión física utilizando detección continua de cruce y detección discreta clásica.
function checkCollisions(dt) {
    // 1. DETECCIÓN CONTINUA DE COLISIÓN (Evita el "tunneling" o traspaso de cuadros a alta velocidad)
    // Calculamos el tiempo exacto t_cross en el que la cápsula alcanza la coordenada X de la carga médica.
    // Ecuación: x_capsule(t) = ROVER_X + capsule.vx0 * t = medicalPackage.x
    const tCross = (medicalPackage.x - ROVER_X) / capsule.vx0;

    // Evaluamos si el instante de cruce ocurrió en el lapso temporal de este frame actual (entre simTime - dt y simTime).
    if (tCross >= simTime - dt && tCross <= simTime) {
        // Posición Y de la cápsula al cruzar la coordenada X del paquete.
        const yCapsuleCross = GROUND_Y + (capsule.vy0 * tCross) + (0.5 * G_CANVAS * tCross * tCross);
        // Posición Y del paquete al cruzar la coordenada X del paquete.
        const yPackageCross = (drone.canvasY + PACKAGE_HANG_OFFSET) + (0.5 * G_CANVAS * tCross * tCross);
        // La distancia real de aproximación en el instante de cruce horizontal es la diferencia vertical absoluta.
        const crossDistance = Math.abs(yCapsuleCross - yPackageCross);

        // Si la distancia vertical es inferior al radio combinado de colisión, la intercepción es exitosa.
        if (crossDistance <= COLLISION_RADIUS) {
            // Posicionamos los objetos en su punto exacto calculado de colisión para congelar la escena visualmente perfecta.
            capsule.x = medicalPackage.x;
            capsule.y = yCapsuleCross;
            medicalPackage.y = yPackageCross;
            // Detona el éxito.
            triggerSuccess();
            return;
        }
    }

    // 2. DETECCIÓN DISCRETA CLÁSICA (Respaldo secundario si la trayectoria se solapa en el frame de refresco)
    const dx = capsule.x - medicalPackage.x;
    const dy = capsule.y - medicalPackage.y;
    // Distancia euclidiana actual.
    const distance = Math.sqrt(dx * dx + dy * dy);

    // Si entran en contacto radial, detenemos con éxito.
    if (distance <= COLLISION_RADIUS) {
        // Detona el éxito.
        triggerSuccess();
        return;
    }

    // 3. DETECCIÓN DE IMPACTO CONTRA EL SUELO O FUERA DE LÍMITES
    // Si la cápsula o la carga tocan el suelo (GROUND_Y) o salen del área lateral de visión, es fallo.
    if (capsule.y >= GROUND_Y || medicalPackage.y >= GROUND_Y || capsule.x > canvas.width || capsule.x < 0) {
        // Detona fallo.
        triggerFailure();
    }
}

// Concluye la simulación con éxito total.
function triggerSuccess() {
    // Cambia el estado a éxito.
    simState = 'success';
    // Emite chispas neón.
    triggerNeonExplosion(medicalPackage.x, medicalPackage.y);
    // Muestra modal.
    showResultOverlay(true);
}

// Concluye la simulación con fallo técnico.
function triggerFailure() {
    // Cambia el estado a fallo.
    simState = 'failed';
    // Muestra modal.
    showResultOverlay(false);
}

// ==========================================
// INTEGRACIÓN FÍSICA POR FRAME
// ==========================================

// Actualiza los parámetros de posición física de todos los elementos móviles.
function updatePhysics(timestamp) {
    // Paso de tiempo transcurrido en segundos.
    let dt = (timestamp - lastTime) / 1000;
    // Sincroniza marca.
    lastTime = timestamp;

    // Limita el dt máximo ante pérdidas de foco o cuelgues.
    if (dt > 0.1) {
        dt = 0.0166;
    }

    // Acumula el tiempo de la simulación.
    simTime += dt;

    // --- Física de Caída Libre (Paquete Médico) ---
    // x(t) = constante
    medicalPackage.x = drone.canvasX;
    // y(t) = y0 + 1/2 * g * t^2
    medicalPackage.y = (drone.canvasY + PACKAGE_HANG_OFFSET) + 0.5 * G_CANVAS * simTime * simTime;

    // --- Física de Tiro Parabólico (Cápsula Interceptora) ---
    // x(t) = ROVER_X + vx0 * t
    capsule.x = ROVER_X + capsule.vx0 * simTime;
    // y(t) = GROUND_Y + vy0 * t + 1/2 * g * t^2
    capsule.y = GROUND_Y + capsule.vy0 * simTime + 0.5 * G_CANVAS * simTime * simTime;

    // Registra estela visual.
    capsule.trail.push({ x: capsule.x, y: capsule.y });
    if (capsule.trail.length > 18) {
        capsule.trail.shift();
    }

    // Actualiza el sistema de partículas del motor.
    updateParticles();

    // Ejecuta la detección combinada de colisiones.
    checkCollisions(dt);

    // Actualiza cronómetro digital del HUD.
    hudTimer.textContent = `T + ${simTime.toFixed(3)}s`;
}

// ==========================================
// BUCLE DE ANIMACIÓN CONTINUO (60 FPS)
// ==========================================

// Bucle principal continuo de renderizado en el canvas para mantener una animación ultra fluida de la escena.
function animationLoop(timestamp) {
    // Si la simulación física está activa, integramos sus posiciones en cada frame.
    if (simState === 'running') {
        updatePhysics(timestamp);
    } else {
        // Si no está corriendo (idle, paused, success, failed), seguimos animando las chispas/estelas.
        updateParticles();
    }

    // Dibuja todos los componentes del canvas (fondo, grilla, drone, rover, paquete, cápsula y partículas).
    drawScene();

    // Solicita de forma continua el siguiente cuadro del navegador.
    requestAnimationFrame(animationLoop);
}

// ==========================================
// EMISIÓN DE PARTÍCULAS Y MODALES DE RESULTADO
// ==========================================

// Detona una ráfaga radial de partículas brillantes.
function triggerNeonExplosion(x, y) {
    // Genera 90 partículas.
    for (let i = 0; i < 90; i++) {
        // Probabilidades de color.
        const rand = Math.random();
        // Variable de color.
        let color;
        // Asignación probabilística.
        if (rand < 0.4) {
            color = varColor('--green-neon');
        } else if (rand < 0.8) {
            color = varColor('--cyan-neon');
        } else {
            color = '#ffffff';
        }
        // Crea partícula con velocidad alta y tamaño ampliado.
        createParticle(x, y, color, 3.5, 1.8);
    }
}

// Muestra en la interfaz web el modal translúcido HUD.
function showResultOverlay(isSuccess) {
    // Indicador en canvas.
    const hudStatusLabel = document.getElementById('hud-status');

    if (isSuccess) {
        // Victoria.
        resultTitle.textContent = "¡INTERCEPCIÓN LOGRADA!";
        // Clase verde.
        resultTitle.className = "result-title result-success";
        // Mensaje.
        resultDescription.textContent = "La cápsula médica interceptó la carga con éxito en el aire, garantizando el suministro del paquete médico al rover en campo.";
        
        // HUD superior en verde.
        hudStatusLabel.textContent = "SUCCESS // CAPTURED";
        // Asigna clase CSS.
        hudStatusLabel.className = "hud-card-value state-success";

        // Telemetrías finales.
        statTime.textContent = simTime.toFixed(3) + ' s';
        // Altitud en metros físicos sobre el suelo.
        const altMeters = (GROUND_Y - medicalPackage.y) / SCALE;
        // Escribe.
        statAltitude.textContent = altMeters.toFixed(2) + ' m';
        // Distancia horizontal física.
        const distMeters = (medicalPackage.x - ROVER_X) / SCALE;
        // Escribe.
        statDistance.textContent = distMeters.toFixed(2) + ' m';
        
        // Velocidad lineal.
        const v_c_x = capsule.vx0 / SCALE;
        // Ecuación vertical instantánea.
        const v_c_y = (capsule.vy0 / SCALE) + G_PHYSICS * simTime;
        // Magnitud.
        const v_capsule = Math.sqrt(v_c_x * v_c_x + v_c_y * v_c_y);
        // Escribe velocidad de impacto.
        statSpeed.textContent = v_capsule.toFixed(2) + ' m/s';
    } else {
        // Fallo.
        resultTitle.textContent = "INTERCEPCIÓN FALLIDA";
        // Clase magenta.
        resultTitle.className = "result-title result-failed";
        // Mensaje de colapso.
        resultDescription.textContent = "La cápsula médica o el contenedor impactaron contra el suelo antes de acoplarse. Simulación cancelada por seguridad del protocolo.";
        
        // HUD superior en magenta.
        hudStatusLabel.textContent = "FAILED // GROUND IMPACT";
        // Clase CSS.
        hudStatusLabel.className = "hud-card-value state-failed";

        // Limpia estadísticas.
        statTime.textContent = '---';
        statAltitude.textContent = '0.00 m (Impacto Suelo)';
        statDistance.textContent = '---';
        statSpeed.textContent = '---';
    }

    // Despliega animando el modal.
    resultModal.classList.add('show');
}

// Oculta el modal de resultados.
function hideResultOverlay() {
    // Remueve clase.
    resultModal.classList.remove('show');
}

// ==========================================
// CONTROLADORES DE INICIO Y DETENCIÓN DE LA SIMULACIÓN
// ==========================================

// Dispara el misil del Rover y suelta la carga al mismo tiempo.
function fireInterceptor() {
    // Bloquea disparo simultáneo.
    if (simState === 'running') return;

    // Inicializa tiempo.
    simTime = 0;
    // Activa paquete.
    medicalPackage.active = true;
    // Activa cápsula.
    capsule.active = true;

    // Oculta modal.
    hideResultOverlay();

    // Deshabilita sliders.
    setControlsDisabledState(true);

    // Marca temporal del CPU.
    lastTime = performance.now();
    
    // Cambiamos el estado a running (el loop de animación continuo integrará los datos en el siguiente paso).
    simState = 'running';

    // Activa botón pausa.
    btnPause.disabled = false;
    // HUD superior.
    hudStatus.textContent = "INTERCEPTING...";
    // Clase.
    hudStatus.className = "hud-card-value state-active";
}

// Pausa el cálculo.
function pauseSimulation() {
    // Solo si está corriendo.
    if (simState !== 'running') return;

    // Estado pausado.
    simState = 'paused';

    // Cambia texto de botón.
    btnPause.textContent = "Reanudar";
    // Clase a neon naranja.
    btnPause.className = "btn btn-resume";
    // HUD.
    hudStatus.textContent = "PAUSED";
}

// Reanuda el cálculo.
function resumeSimulation() {
    // Solo si estaba en pausa.
    if (simState !== 'paused') return;

    // Sincroniza reloj.
    lastTime = performance.now();
    // Estado corriendo.
    simState = 'running';

    // Botón original.
    btnPause.textContent = "Pausar";
    // Clase original.
    btnPause.className = "btn btn-pause";
    // HUD.
    hudStatus.textContent = "INTERCEPTING...";
}

// Restablece el simulador completo.
function resetSimulation() {
    // Vuelve a idle.
    simState = 'idle';
    // Limpia tiempo.
    simTime = 0;
    // Limpia chispas.
    particles = [];

    // Desactiva cuerpos.
    medicalPackage.active = false;
    capsule.active = false;

    // Cierra modal.
    hideResultOverlay();

    // Reactiva sliders.
    setControlsDisabledState(false);

    // Calcula posición inicial estática.
    syncParameters();

    // Botón pausa inicial.
    btnPause.textContent = "Pausar";
    // Clase.
    btnPause.className = "btn btn-pause";
    // Desactiva botón de pausa.
    btnPause.disabled = true;

    // Resetea HUD.
    hudTimer.textContent = "T + 0.000s";
    hudStatus.textContent = "STANDBY";
    hudStatus.className = "hud-card-value state-active";
}

// Cambia estado interactivo de los inputs.
function setControlsDisabledState(disabled) {
    // Deshabilita sliders.
    inputX0.disabled = disabled;
    inputY0.disabled = disabled;
    inputV0.disabled = disabled;
    inputAngle.disabled = disabled;
    // Botones auxiliares.
    btnAutoAim.disabled = disabled;
    btnFire.disabled = disabled;
}

// ==========================================
// VINCULACIÓN DE EVETOS DE USUARIO (EVENT LISTENERS)
// ==========================================

// Escuchas de eventos sobre sliders para sincronizar en tiempo real.
inputX0.addEventListener('input', syncParameters);
inputY0.addEventListener('input', syncParameters);
inputV0.addEventListener('input', syncParameters);
inputAngle.addEventListener('input', syncParameters);
// Escucha de guías vectoriales.
checkVectors.addEventListener('change', () => {
    // No hace falta redibujar de forma forzada porque el bucle de animación ya redibuja 60 veces por segundo.
});
// Escucha para activar o desactivar el Modo Desafío de forma inmediata.
checkChallenge.addEventListener('change', () => {
    // Sincroniza parámetros y actualiza la visibilidad de los paneles de asistencia.
    syncParameters();
});

// Botón de disparo.
btnFire.addEventListener('click', fireInterceptor);

// Botón de pausa.
btnPause.addEventListener('click', () => {
    if (simState === 'running') {
        pauseSimulation();
    } else if (simState === 'paused') {
        resumeSimulation();
    }
});

// Botón de reinicio.
btnReset.addEventListener('click', resetSimulation);

// Botón de apuntado asistido automático.
btnAutoAim.addEventListener('click', setOptimalAim);

// Botón de cierre del modal.
btnResultClose.addEventListener('click', resetSimulation);

// ==========================================
// INICIALIZACIÓN DE LA APLICACIÓN AL CARGAR
// ==========================================

// Evento inicial al cargar el DOM.
window.addEventListener('DOMContentLoaded', () => {
    // Sincroniza primera pantalla.
    syncParameters();
    
    // Iniciamos el bucle continuo de animación de la interfaz (60 FPS).
    // Esto asegura que el hover del dron se vea fluido y no haya tirones (jitter) al arrastrar los sliders.
    requestAnimationFrame(animationLoop);

    // Efecto decorativo de glitch estático en título.
    const mainTitle = document.getElementById('main-title');
    // Atributo de texto duplicado.
    mainTitle.setAttribute('data-text', mainTitle.textContent.trim());
    // Aplica estilo.
    mainTitle.classList.add('glitch-text');
});
