// URL de la aplicación web de Google Apps Script
const URL_APPS_SCRIPT = "https://script.google.com/macros/s/AKfycbw4x0yu-YjGCQeu-7qHrgQBJ2QhnCzCBWQ3Mv86Z20Ut5BJqWiF8Ki8Hb6ej1ue6u4W/exec";

// Clave para recordar las participaciones de este navegador
const claveOpiniones = "losOtrosOpiniones";

let contadorCallbacks = 0;


// Leer las participaciones que quedaron guardadas en este navegador
function leerOpiniones() {
    const guardado = localStorage.getItem(claveOpiniones);

    if (guardado === null) {
        return {};
    }

    try {
        return JSON.parse(guardado);
    } catch (error) {
        return {};
    }
}


// Guardar el registro de participación local
function guardarOpiniones(datos) {
    localStorage.setItem(claveOpiniones, JSON.stringify(datos));
}


// Consultar opiniones compartidas de Google Sheets
function consultarOpiniones(persona) {
    return new Promise(function (resolve, reject) {

        const nombreCallback = "respuestaOpiniones" + (++contadorCallbacks) + "_" + Date.now();

        const script = document.createElement("script");

        const url = URL_APPS_SCRIPT
            + "?persona_id=" + encodeURIComponent(persona)
            + "&callback=" + nombreCallback;

        // Crear la función que recibirá los datos
        window[nombreCallback] = function (datos) {
            resolve(datos);

            script.remove();
            delete window[nombreCallback];
        };

        script.src = url;

        script.onerror = function () {
            reject(new Error("No se pudieron cargar las opiniones."));
            script.remove();
            delete window[nombreCallback];
        };

        document.body.appendChild(script);
    });
}


// Mostrar las opiniones recibidas
function mostrarResultados(tarjeta, aportes) {
    const contenedor = tarjeta.querySelector(".resultados-persona");
    const lista = tarjeta.querySelector(".lista-opiniones");

    lista.innerHTML = "";

    // Si no hay opiniones aprobadas, ocultar todo
    if (!aportes || aportes.length === 0) {
        contenedor.hidden = true;
        return;
    }

    // Si hay opiniones aprobadas, mostrar ambas secciones
    contenedor.hidden = false;

    aportes.forEach(function (aporte, indice) {

        const item = document.createElement("article");
        item.classList.add("opinion-publicada");

        const numero = document.createElement("span");
        numero.classList.add("opinion-numero");
        numero.textContent = String(indice + 1).padStart(2, "0");

        const texto = document.createElement("p");

        if (typeof aporte === "object" && aporte !== null) {
            texto.textContent = aporte.opinion;
        } else {
            texto.textContent = aporte;
        }

        item.append(numero, texto);
        lista.appendChild(item);
    });
}

// Cargar las opiniones de una persona
async function cargarResultados(tarjeta, persona, mensaje) {
    try {
        const aportes = await consultarOpiniones(persona);

        mostrarResultados(tarjeta, aportes);

    } catch (error) {
        const lista = tarjeta.querySelector(".lista-opiniones");

        lista.innerHTML = "";

        const aviso = document.createElement("p");
        aviso.classList.add("sin-opiniones");
        aviso.textContent =
            "No pudimos cargar las interpretaciones en este momento. Intentá nuevamente más tarde.";

        lista.appendChild(aviso);
        tarjeta.querySelector(".resultados-persona").hidden = false;

        console.error(error);
    }
}


// Cada formulario corresponde a una persona
document.querySelectorAll(".opinion-form").forEach(function (formulario) {

    const persona = formulario.dataset.persona;
    const tarjeta = formulario.closest(".persona-card");
    const campo = formulario.querySelector("textarea");
    const mensaje = formulario.querySelector(".form-mensaje");
    const boton = formulario.querySelector("button");

    const datosGuardados = leerOpiniones();


    // Cargar siempre las interpretaciones aprobadas de esta persona
cargarResultados(tarjeta, persona, mensaje);

// Si ya participó desde este navegador, impedir otro envío
if (datosGuardados[persona] && datosGuardados[persona].respondio) {

    mensaje.textContent =
        "Ya enviaste una interpretación para esta persona desde este navegador.";

    campo.disabled = true;
    boton.disabled = true;
}

    // Enviar una interpretación
    formulario.addEventListener("submit", async function (evento) {

        evento.preventDefault();

        const opinion = campo.value.trim();
        const palabras = opinion.split(/\s+/).filter(Boolean);
        const contieneLetras = /[a-záéíóúüñ]/i.test(opinion);


        // Validar el contenido
        if (!contieneLetras) {
            mensaje.textContent = "Escribí una opinión antes de enviar.";
             return;
        }


        const datos = leerOpiniones();

        if (!datos[persona]) {
            datos[persona] = {
                respondio: false
            };
        }


        // Evitar enviar más de una vez desde este navegador para esa persona
        if (datos[persona].respondio) {

            mensaje.textContent =
                "Ya enviaste tu interpretación para esta persona desde este navegador.";

            cargarResultados(tarjeta, persona, mensaje);

            return;
        }


        // Evitar múltiples envíos mientras se procesa
        boton.disabled = true;
        mensaje.textContent = "Enviando tu interpretación...";


        try {

            // Preparar los datos para Google Apps Script
            const datosEnvio = new URLSearchParams();

            datosEnvio.append("persona_id", persona);
            datosEnvio.append("opinion", opinion);


            // Enviar la opinión a la planilla
            await fetch(URL_APPS_SCRIPT, {
                method: "POST",
                mode: "no-cors",
                body: datosEnvio
            });


            // Recordar que participó desde este navegador
            datos[persona].respondio = true;
            guardarOpiniones(datos);


            // Desbloquear las interpretaciones de esta persona
            await cargarResultados(tarjeta, persona, mensaje);


            mensaje.textContent =
                "¡Gracias por participar! Tu interpretación fue enviada. Las opiniones aprobadas de esta persona ya están desbloqueadas.";

            campo.disabled = true;


        } catch (error) {

            mensaje.textContent =
                "No pudimos enviar tu interpretación. Intentá nuevamente.";

            boton.disabled = false;

            console.error(error);
        }

    });

});