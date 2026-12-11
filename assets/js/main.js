(function () {
  "use strict";

  var IDIOMAS = ["es", "en"];
  var CLAVE_GUARDADO = "idioma";
  var RUTA_FOTO = "assets/img/portada.jpg";

  // Textos en mono que se "descifran" al cambiar de idioma.
  var SELECTOR_MEZCLA = ".portada__rol, .ceja, .proyecto__etiqueta";
  var SIGNOS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&*+<>/";
  var INCLINACION_MAX = 5; // grados del panel de proyecto al pasar el mouse

  var consultaMovimiento = window.matchMedia("(prefers-reduced-motion: reduce)");
  var consultaMouse = window.matchMedia("(hover: hover) and (pointer: fine)");

  function hayMovimiento() { return !consultaMovimiento.matches; }
  function hayMouse() { return consultaMouse.matches && hayMovimiento(); }

  function escucharCambio(consulta, fn) {
    if (consulta.addEventListener) consulta.addEventListener("change", fn);
    else consulta.addListener(fn);
  }

  function limitar(x) { return Math.max(0, Math.min(1, x)); }

  // Acelera y frena: la transición no se siente mecánica.
  function suave(x) {
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  }

  // Parte rápido y frena al final.
  function frenar(x) { return 1 - Math.pow(1 - x, 3); }

  /* ---------- Texto que se descifra, como en una terminal ---------- */

  var mezclas = new Map();

  function mezclar(el, duracion) {
    if (mezclas.has(el)) cancelAnimationFrame(mezclas.get(el));

    var final = el.textContent;
    // Cada letra se fija en un momento distinto, más o menos de izquierda a derecha.
    var umbrales = [];
    for (var i = 0; i < final.length; i++) {
      umbrales.push(0.15 + (i / final.length) * 0.6 + Math.random() * 0.25);
    }
    var inicio = null;
    var ultimoCambio = -Infinity;

    function paso(ahora) {
      if (inicio === null) inicio = ahora;
      var t = (ahora - inicio) / duracion;
      if (t >= 1) {
        el.textContent = final;
        mezclas.delete(el);
        return;
      }
      if (ahora - ultimoCambio >= 40) { // ~25 cambios por segundo
        ultimoCambio = ahora;
        var texto = "";
        for (var j = 0; j < final.length; j++) {
          var c = final.charAt(j);
          var fija = t >= umbrales[j] || /[\s·—–,.:\-]/.test(c);
          texto += fija ? c : SIGNOS.charAt(Math.floor(Math.random() * SIGNOS.length));
        }
        el.textContent = texto;
      }
      mezclas.set(el, requestAnimationFrame(paso));
    }

    // El primer cuadro va de inmediato: así nunca se alcanza a ver el texto final de golpe.
    paso(performance.now());
  }

  /* ---------- Idioma ---------- */

  var idiomaActual = null;
  // Funciones a llamar cuando cambian los textos (p. ej. para volver a medir tarjetas).
  var alCambiarTextos = [];

  function leerIdiomaGuardado() {
    try {
      return localStorage.getItem(CLAVE_GUARDADO);
    } catch (e) {
      return null;
    }
  }

  function guardarIdioma(idioma) {
    try {
      localStorage.setItem(CLAVE_GUARDADO, idioma);
    } catch (e) {
      /* Sin almacenamiento (modo privado): el idioma vale solo para esta visita. */
    }
  }

  function idiomaInicial() {
    var guardado = leerIdiomaGuardado();
    if (IDIOMAS.indexOf(guardado) !== -1) return guardado;
    var navegador = (navigator.language || "es").toLowerCase();
    return navegador.indexOf("es") === 0 ? "es" : "en";
  }

  function aplicarIdioma(idioma) {
    var textos = window.TEXTOS[idioma];
    idiomaActual = idioma;

    document.documentElement.lang = idioma;
    document.title = textos["meta.titulo"];
    var descripcion = document.querySelector('meta[name="description"]');
    if (descripcion) descripcion.setAttribute("content", textos["meta.descripcion"]);

    document.querySelectorAll("[data-i18n]").forEach(function (el) {
      var texto = textos[el.getAttribute("data-i18n")];
      if (texto !== undefined) el.textContent = texto;
    });

    // data-i18n-attr="atributo:clave; otro:clave2"
    document.querySelectorAll("[data-i18n-attr]").forEach(function (el) {
      el.getAttribute("data-i18n-attr").split(";").forEach(function (par) {
        var partes = par.split(":");
        var atributo = partes[0].trim();
        var valor = textos[(partes[1] || "").trim()];
        if (atributo && valor !== undefined) el.setAttribute(atributo, valor);
      });
    });

    document.querySelectorAll("[data-idioma]").forEach(function (boton) {
      boton.setAttribute("aria-pressed", String(boton.getAttribute("data-idioma") === idioma));
    });
  }

  function cambiarIdioma(idioma) {
    if (idioma === idiomaActual) return;
    guardarIdioma(idioma);

    function actualizar() {
      aplicarIdioma(idioma);
      if (hayMovimiento()) {
        document.querySelectorAll(SELECTOR_MEZCLA).forEach(function (el) { mezclar(el, 700); });
      }
      ubicarIndicador();
      alCambiarTextos.forEach(function (fn) { fn(); });
    }

    // View Transitions: fundido de la página completa. Sin soporte, cambia directo.
    if (document.startViewTransition && hayMovimiento()) document.startViewTransition(actualizar);
    else actualizar();
  }

  document.querySelectorAll("[data-idioma]").forEach(function (boton) {
    boton.addEventListener("click", function () {
      cambiarIdioma(boton.getAttribute("data-idioma"));
    });
  });

  aplicarIdioma(idiomaInicial());

  /* ---------- Barra: fondo, progreso de lectura y sección activa ---------- */

  var barra = document.getElementById("barra");
  var progreso = barra.querySelector(".barra__progreso");
  var nav = barra.querySelector(".barra__nav");
  var indicador = nav.querySelector(".barra__indicador");
  var enlaceActivo = null;

  // Solo los links cuya sección existe en la página.
  var secciones = Array.prototype.slice.call(nav.querySelectorAll('a[href^="#"]'))
    .map(function (a) {
      return { enlace: a, destino: document.getElementById(a.getAttribute("href").slice(1)) };
    })
    .filter(function (s) { return s.destino; });

  function ubicarIndicador() {
    var visible = indicador.classList.contains("barra__indicador--visible");
    if (!enlaceActivo || nav.offsetParent === null) {
      indicador.classList.remove("barra__indicador--visible");
      return;
    }
    // La primera vez aparece en su lugar, sin deslizarse desde la izquierda.
    if (!visible) indicador.style.transitionProperty = "opacity";
    indicador.style.width = enlaceActivo.offsetWidth + "px";
    indicador.style.transform = "translateX(" + enlaceActivo.offsetLeft + "px)";
    if (!visible) {
      void indicador.offsetWidth;
      indicador.style.transitionProperty = "";
    }
    indicador.classList.add("barra__indicador--visible");
  }

  function actualizarBarra() {
    barra.classList.toggle("barra--con-fondo", window.scrollY > 24);

    var recorrido = document.documentElement.scrollHeight - window.innerHeight;
    var avance = recorrido > 0 ? limitar(window.scrollY / recorrido) : 0;
    progreso.style.transform = "scaleX(" + avance.toFixed(4) + ")";

    // Activa la sección que cruza el 40 % superior de la pantalla.
    var linea = window.innerHeight * 0.4;
    var nuevo = null;
    secciones.forEach(function (s) {
      var caja = s.destino.getBoundingClientRect();
      if (caja.top <= linea && caja.bottom > linea) nuevo = s.enlace;
    });
    if (nuevo !== enlaceActivo) {
      if (enlaceActivo) {
        enlaceActivo.classList.remove("es-activo");
        enlaceActivo.removeAttribute("aria-current");
      }
      enlaceActivo = nuevo;
      if (enlaceActivo) {
        enlaceActivo.classList.add("es-activo");
        enlaceActivo.setAttribute("aria-current", "true");
      }
      ubicarIndicador();
    }
  }

  /* ---------- Portada: foto, foco de luz, órbitas y salida ---------- */

  var portada = document.querySelector(".portada");
  var foco = portada.querySelector(".portada__foco");
  var ultimoAvancePortada = -1;

  var foto = new Image();
  foto.onload = function () { portada.classList.add("portada--con-foto"); };
  foto.src = RUTA_FOTO;

  function actualizarPortada() {
    var avance = hayMovimiento() ? limitar(window.scrollY / portada.offsetHeight) : 0;
    if (avance === ultimoAvancePortada) return;
    ultimoAvancePortada = avance;
    portada.style.setProperty("--sp", avance.toFixed(4));
    portada.classList.toggle("portada--saliendo", avance > 0);
  }

  // Valores objetivo (donde está el mouse) y actuales (donde va el foco, con inercia).
  var objetivo = { x: 0, y: 0, mx: 0, my: 0 };
  var actual = { x: 0, y: 0, mx: 0, my: 0 };
  var focoEncendido = false;
  var cuadroPortada = null;

  function pasoPortada() {
    cuadroPortada = null;
    actual.x += (objetivo.x - actual.x) * 0.12;
    actual.y += (objetivo.y - actual.y) * 0.12;
    actual.mx += (objetivo.mx - actual.mx) * 0.06;
    actual.my += (objetivo.my - actual.my) * 0.06;

    foco.style.transform = "translate3d(" + actual.x.toFixed(1) + "px," + actual.y.toFixed(1) + "px,0)";
    portada.style.setProperty("--mx", actual.mx.toFixed(4));
    portada.style.setProperty("--my", actual.my.toFixed(4));

    var falta = Math.abs(objetivo.x - actual.x) + Math.abs(objetivo.y - actual.y) > 0.5 ||
      Math.abs(objetivo.mx - actual.mx) + Math.abs(objetivo.my - actual.my) > 0.001;
    if (falta) animarPortada();
  }

  function animarPortada() {
    if (!cuadroPortada) cuadroPortada = requestAnimationFrame(pasoPortada);
  }

  portada.addEventListener("pointermove", function (e) {
    if (!hayMouse()) return;
    var caja = portada.getBoundingClientRect();
    objetivo.x = e.clientX - caja.left;
    objetivo.y = e.clientY - caja.top;
    objetivo.mx = (e.clientX / window.innerWidth) * 2 - 1;
    objetivo.my = (e.clientY / window.innerHeight) * 2 - 1;
    if (!focoEncendido) {
      // Aparece donde está el mouse, sin cruzar la pantalla para llegar.
      actual.x = objetivo.x;
      actual.y = objetivo.y;
      focoEncendido = true;
      portada.classList.add("portada--foco");
    }
    animarPortada();
  });

  portada.addEventListener("pointerleave", function () {
    focoEncendido = false;
    portada.classList.remove("portada--foco");
    objetivo.mx = 0;
    objetivo.my = 0;
    animarPortada();
  });

  /* ---------- Scroll y cambios de tamaño ---------- */

  var scrollPendiente = false;
  function alDesplazar() {
    if (scrollPendiente) return;
    scrollPendiente = true;
    requestAnimationFrame(function () {
      scrollPendiente = false;
      actualizarBarra();
      actualizarPortada();
    });
  }
  window.addEventListener("scroll", alDesplazar, { passive: true });
  window.addEventListener("resize", function () {
    alDesplazar();
    ubicarIndicador();
  });
  escucharCambio(consultaMovimiento, function () {
    ultimoAvancePortada = -1;
    alDesplazar();
  });
  actualizarBarra();
  actualizarPortada();
  // El ancho de los links cambia cuando llega la fuente Inter.
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(ubicarIndicador);

  if (hayMovimiento()) mezclar(portada.querySelector(".portada__rol"), 1100);

  /* ---------- Botones magnéticos ---------- */

  document.querySelectorAll(".boton").forEach(function (boton) {
    var dx = 0;
    var dy = 0;
    boton.addEventListener("pointermove", function (e) {
      if (!hayMouse()) return;
      var caja = boton.getBoundingClientRect();
      // Se descuenta el desplazamiento actual para medir desde el centro real.
      var cx = caja.left - dx + caja.width / 2;
      var cy = caja.top - dy + caja.height / 2;
      dx = ((e.clientX - cx) / (caja.width / 2)) * 6;
      dy = ((e.clientY - cy) / (caja.height / 2)) * 4;
      boton.style.translate = dx.toFixed(2) + "px " + dy.toFixed(2) + "px";
    });
    boton.addEventListener("pointerleave", function () {
      dx = 0;
      dy = 0;
      boton.style.translate = "";
    });
  });

  /* ---------- Proyectos: ilustraciones animadas ---------- */

  var formatoMonto = new Intl.NumberFormat("es-CL");
  var cuentas = new Map();

  // Sube el monto desde $0 hasta el valor de data-contar.
  function contar(el) {
    var meta = parseInt(el.getAttribute("data-contar"), 10) || 0;
    if (cuentas.has(el)) cancelAnimationFrame(cuentas.get(el));
    var inicio = null;
    function paso(ahora) {
      if (inicio === null) inicio = ahora;
      var x = limitar((ahora - inicio - 300) / 1200);
      el.textContent = "$" + formatoMonto.format(Math.round(meta * frenar(x)));
      if (x < 1) cuentas.set(el, requestAnimationFrame(paso));
      else cuentas.delete(el);
    }
    cuentas.set(el, requestAnimationFrame(paso));
  }

  if (hayMovimiento()) {
    document.querySelectorAll("[data-contar]").forEach(function (el) { el.textContent = "$0"; });
  }

  // .en-escena dispara la secuencia CSS de la ilustración; quitarla la deja lista para repetirse.
  function entrarEnEscena(articulo) {
    if (articulo.classList.contains("en-escena")) return;
    articulo.classList.add("en-escena");
    if (hayMovimiento()) articulo.querySelectorAll("[data-contar]").forEach(contar);
  }

  function salirDeEscena(articulo) {
    articulo.classList.remove("en-escena");
  }

  function enderezar(visual) {
    visual.style.rotate = "";
    visual.classList.remove("inclinado");
  }

  /* ---------- Proyectos: escenario fijo con transición continua ---------- */

  function iniciarEscenario() {
    var escenario = document.getElementById("escenario");
    if (!escenario) return;

    var articulos = Array.prototype.slice.call(escenario.querySelectorAll(".proyecto"));
    var total = articulos.length;
    var rodillo = escenario.querySelector(".escenario__rodillo");
    var giro = escenario.querySelector(".escenario__giro");
    var rellenos = escenario.querySelectorAll(".escenario__progreso i");

    var capas = articulos.map(function (articulo) {
      return {
        articulo: articulo,
        partes: Array.prototype.slice.call(articulo.querySelectorAll("[data-m]")).map(function (el) {
          return { el: el, m: parseFloat(el.getAttribute("data-m")) || 1 };
        }),
        visual: articulo.querySelector(".proyecto__visual"),
        contenido: articulo.querySelector(".proyecto__visual-contenido")
      };
    });

    var consultaAncho = window.matchMedia("(min-width: 900px) and (min-height: 600px)");
    var activo = false;
    var pendiente = false;

    function dibujar() {
      pendiente = false;
      var caja = escenario.getBoundingClientRect();
      var alto = window.innerHeight;
      var recorrido = caja.height - alto;
      var avance = recorrido > 0 ? limitar(-caja.top / recorrido) : 0;
      // La ilustración arranca cuando el escenario ocupa media pantalla, y se reinicia fuera de ella.
      var enVista = caja.top < alto * 0.5 && caja.bottom > alto * 0.5;
      var fuera = caja.top >= alto || caja.bottom <= 0;

      // s va de 0 a (total - 1). Cada proyecto se queda quieto un tramo y luego pasa al siguiente.
      var s = avance * (total - 1);
      var k = Math.min(Math.floor(s), total - 2);
      var d = k + suave(limitar((s - k - 0.2) / 0.6));

      capas.forEach(function (capa, i) {
        var delta = d - i; // < 0: aún no llega · 0: en pantalla · > 0: ya pasó

        capa.partes.forEach(function (parte) {
          var x = delta * parte.m;
          var desenfoque = Math.min(Math.abs(x) * 14, 14);
          parte.el.style.transform = "translate3d(0," + (-x * 70).toFixed(2) + "px,0)";
          parte.el.style.opacity = limitar(1 - Math.abs(x) * 1.8).toFixed(3);
          parte.el.style.filter = desenfoque > 0.05 ? "blur(" + desenfoque.toFixed(2) + "px)" : "none";
        });

        if (delta < 0) {
          // Entra: el panel se revela barriendo de abajo hacia arriba, con un leve parallax.
          var oculto = limitar(-delta) * 100;
          capa.visual.style.clipPath = "inset(" + oculto.toFixed(2) + "% 0 0 0 round 20px)";
          capa.visual.style.transform = "none";
          capa.visual.style.filter = "none";
          capa.contenido.style.transform = "translate3d(0," + (-delta * 80).toFixed(2) + "px,0)";
        } else {
          // Sale: queda detrás, se achica y se oscurece (sin transparentarse, para no
          // dejar ver el panel anterior a través del nuevo).
          var salida = limitar(delta);
          capa.visual.style.clipPath = "inset(0 0 0 0 round 20px)";
          capa.visual.style.transform = "scale(" + (1 - 0.08 * salida).toFixed(4) + ")";
          capa.visual.style.filter = "brightness(" + (1 - 0.7 * salida).toFixed(3) + ")";
          capa.contenido.style.transform = "none";
        }

        var esActual = Math.abs(delta) < 0.5;
        capa.articulo.classList.toggle("es-actual", esActual);
        capa.articulo.inert = !esActual;
        if (!esActual && capa.visual.style.rotate) enderezar(capa.visual);

        // Sale de escena solo cuando ya no se ve (tapado por el siguiente o fuera de pantalla),
        // para que la ilustración no se vacíe mientras todavía está a la vista.
        if (esActual && enVista) entrarEnEscena(capa.articulo);
        else if (Math.abs(delta) >= 1 || fuera) salirDeEscena(capa.articulo);
      });

      rodillo.style.transform = "translate3d(0," + (-d).toFixed(4) + "em,0)";
      // La bola parte arriba del anillo (0°) y baja hasta abajo (180°) a lo largo del recorrido.
      giro.style.transform = "rotate(" + (avance * 180).toFixed(2) + "deg)";

      for (var j = 0; j < rellenos.length; j++) {
        var lleno = j === 0 ? 1 : limitar(d - (j - 1));
        rellenos[j].style.transform = "scaleX(" + lleno.toFixed(3) + ")";
      }
    }

    function pedirDibujo() {
      if (!pendiente) {
        pendiente = true;
        window.requestAnimationFrame(dibujar);
      }
    }

    function limpiar() {
      capas.forEach(function (capa) {
        capa.partes.forEach(function (parte) {
          parte.el.style.transform = "";
          parte.el.style.opacity = "";
          parte.el.style.filter = "";
        });
        capa.visual.style.clipPath = "";
        capa.visual.style.transform = "";
        capa.visual.style.filter = "";
        capa.contenido.style.transform = "";
        enderezar(capa.visual);
        capa.articulo.classList.remove("es-actual");
        capa.articulo.inert = false;
        // En modo apilado, la ilustración se ve si el proyecto ya apareció en pantalla.
        if (capa.articulo.classList.contains("visible")) entrarEnEscena(capa.articulo);
        else salirDeEscena(capa.articulo);
      });
    }

    function elegirModo() {
      var debeActivarse = consultaAncho.matches && !consultaMovimiento.matches;
      if (debeActivarse === activo) return;
      activo = debeActivarse;
      escenario.classList.toggle("escenario--activo", activo);
      if (activo) {
        window.addEventListener("scroll", pedirDibujo, { passive: true });
        window.addEventListener("resize", pedirDibujo);
        dibujar();
      } else {
        window.removeEventListener("scroll", pedirDibujo);
        window.removeEventListener("resize", pedirDibujo);
        limpiar();
      }
    }

    [consultaAncho, consultaMovimiento].forEach(function (consulta) {
      escucharCambio(consulta, elegirModo);
    });
    elegirModo();

    // Inclinación 3D del panel actual siguiendo al mouse, con un reflejo bajo el cursor.
    capas.forEach(function (capa) {
      var visual = capa.visual;
      visual.addEventListener("pointermove", function (e) {
        if (!activo || !hayMouse() || !capa.articulo.classList.contains("es-actual")) return;
        var caja = visual.getBoundingClientRect();
        var nx = Math.max(-1, Math.min(1, ((e.clientX - caja.left) / caja.width) * 2 - 1));
        var ny = Math.max(-1, Math.min(1, ((e.clientY - caja.top) / caja.height) * 2 - 1));
        var fuerza = Math.min(1, Math.sqrt(nx * nx + ny * ny));
        // Eje perpendicular a la dirección del cursor: el borde más cercano se hunde.
        visual.style.rotate = fuerza < 0.01 ? "none" :
          (-ny).toFixed(3) + " " + nx.toFixed(3) + " 0 " + (fuerza * INCLINACION_MAX).toFixed(2) + "deg";
        visual.style.setProperty("--gx", ((nx + 1) * 50).toFixed(1) + "%");
        visual.style.setProperty("--gy", ((ny + 1) * 50).toFixed(1) + "%");
        visual.classList.add("inclinado");
      });
      visual.addEventListener("pointerleave", function () { enderezar(visual); });
    });

    // Modo apilado (celular o movimiento reducido): cada proyecto aparece al entrar en pantalla.
    if ("IntersectionObserver" in window) {
      var observador = new IntersectionObserver(function (entradas) {
        entradas.forEach(function (entrada) {
          if (entrada.isIntersecting) {
            entrada.target.classList.add("visible");
            if (!activo) entrarEnEscena(entrada.target);
            observador.unobserve(entrada.target);
          }
        });
      }, { threshold: 0.15 });
      articulos.forEach(function (a) { observador.observe(a); });
    } else {
      articulos.forEach(function (a) {
        a.classList.add("visible");
        entrarEnEscena(a);
      });
    }
  }

  iniciarEscenario();

  /* ---------- Experiencia: galería fija con línea de tiempo ---------- */

  function iniciarGaleria() {
    var galeria = document.getElementById("galeria");
    if (!galeria) return;

    var pista = galeria.querySelector(".galeria__pista");
    var hitos = Array.prototype.slice.call(pista.querySelectorAll(".hito"));
    var total = hitos.length;
    var rodillo = galeria.querySelector(".galeria__rodillo");
    var relleno = galeria.querySelector(".linea-tiempo__relleno");
    var marcas = Array.prototype.slice.call(galeria.querySelectorAll(".linea-tiempo__hito"));
    var anterior = galeria.querySelector('[data-paso="-1"]');
    var siguiente = galeria.querySelector('[data-paso="1"]');

    var consultaPantalla = window.matchMedia("(min-width: 900px) and (min-height: 600px)");
    var activo = false;
    var pendiente = false;
    var actual = 0;
    var ajustes = hitos.map(function () { return 1; });

    // En pantallas bajas, una tarjeta más alta que el espacio disponible se achica hasta caber entera.
    function medir() {
      var alto = pista.clientHeight;
      ajustes = hitos.map(function (hito) {
        var natural = hito.offsetHeight;
        return natural > alto && alto > 0 ? alto / natural : 1;
      });
    }

    function dibujar() {
      pendiente = false;
      var caja = galeria.getBoundingClientRect();
      var recorrido = caja.height - window.innerHeight;
      var avance = recorrido > 0 ? limitar(-caja.top / recorrido) : 0;

      // p va de 0 a (total - 1). Cada hito se queda quieto un tramo y luego se desliza al siguiente.
      var s = avance * (total - 1);
      var k = Math.min(Math.floor(s), total - 2);
      var p = k + suave(limitar((s - k - 0.3) / 0.55));
      actual = Math.round(p);

      hitos.forEach(function (hito, i) {
        var d = i - p; // < 0: ya pasó · 0: en pantalla · > 0: aún no llega
        var a = Math.min(Math.abs(d), 1);
        // Galería de fotos: el que sale se desliza a un lado, se achica y gira; el siguiente entra por el otro.
        hito.style.transform =
          "translate3d(" + (d * 120).toFixed(2) + "%,0,0) " +
          "scale(" + (ajustes[i] * (1 - 0.16 * a)).toFixed(4) + ") " +
          "rotate(" + (d * 5).toFixed(2) + "deg)";
        hito.style.opacity = (1 - 0.8 * a).toFixed(3);
        hito.style.visibility = Math.abs(d) >= 1 ? "hidden" : "";
        hito.style.zIndex = String(10 - Math.round(a * 5));
        hito.inert = i !== actual;
      });

      rodillo.style.transform = "translate3d(0," + (-p * 1.2).toFixed(4) + "em,0)";
      relleno.style.transform = "scaleX(" + (p / (total - 1)).toFixed(4) + ")";
      marcas.forEach(function (marca, i) {
        marca.classList.toggle("linea-tiempo__hito--pasado", p >= i - 0.02);
        marca.classList.toggle("linea-tiempo__hito--actual", i === actual);
        if (i === actual) marca.setAttribute("aria-current", "step");
        else marca.removeAttribute("aria-current");
      });
      anterior.disabled = actual === 0;
      siguiente.disabled = actual === total - 1;
    }

    function pedirDibujo() {
      if (!pendiente) {
        pendiente = true;
        window.requestAnimationFrame(dibujar);
      }
    }

    function remedir() {
      if (!activo) return;
      medir();
      pedirDibujo();
    }

    // Lleva el scroll al punto donde el hito n queda quieto en pantalla.
    function irA(n) {
      if (!activo) return;
      n = Math.max(0, Math.min(total - 1, n));
      var inicio = galeria.getBoundingClientRect().top + window.scrollY;
      var recorrido = galeria.offsetHeight - window.innerHeight;
      window.scrollTo({ top: inicio + (recorrido * n) / (total - 1), behavior: "smooth" });
    }

    anterior.addEventListener("click", function () { irA(actual - 1); });
    siguiente.addEventListener("click", function () { irA(actual + 1); });
    marcas.forEach(function (marca, i) {
      marca.addEventListener("click", function () { irA(i); });
    });

    function limpiar() {
      hitos.forEach(function (hito) {
        hito.style.transform = "";
        hito.style.opacity = "";
        hito.style.visibility = "";
        hito.style.zIndex = "";
        hito.inert = false;
      });
    }

    function elegirModo() {
      var debeActivarse = consultaPantalla.matches && !consultaMovimiento.matches;
      if (debeActivarse === activo) return;
      activo = debeActivarse;
      galeria.classList.toggle("galeria--activo", activo);
      if (activo) {
        window.addEventListener("scroll", pedirDibujo, { passive: true });
        window.addEventListener("resize", remedir);
        medir();
        dibujar();
      } else {
        window.removeEventListener("scroll", pedirDibujo);
        window.removeEventListener("resize", remedir);
        limpiar();
      }
    }

    [consultaPantalla, consultaMovimiento].forEach(function (consulta) {
      escucharCambio(consulta, elegirModo);
    });
    elegirModo();

    // Las medidas cambian al llegar la fuente Inter y al cambiar de idioma.
    alCambiarTextos.push(remedir);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(remedir);

    // Modo apilado (celular o movimiento reducido): cada hito aparece al entrar en pantalla.
    if ("IntersectionObserver" in window) {
      var observador = new IntersectionObserver(function (entradas) {
        entradas.forEach(function (entrada) {
          if (entrada.isIntersecting) {
            entrada.target.classList.add("visible");
            observador.unobserve(entrada.target);
          }
        });
      }, { threshold: 0.15 });
      hitos.forEach(function (h) { observador.observe(h); });
    } else {
      hitos.forEach(function (h) { h.classList.add("visible"); });
    }
  }

  iniciarGaleria();

  /* ---------- Stack: órbitas con filtro por categoría ---------- */

  function iniciarStack() {
    var stack = document.getElementById("stack");
    if (!stack) return;

    var etiquetas = Array.prototype.slice.call(stack.querySelectorAll(".astro__etiqueta"));
    var botones = Array.prototype.slice.call(stack.querySelectorAll("[data-filtro]"));
    var descripcion = stack.querySelector(".stack__desc");
    var sistema = stack.querySelector(".orbitas__sistema");
    var pausa = stack.querySelector(".orbitas__pausa");
    var textoPausa = pausa.querySelector("[data-i18n]");

    // Cuántas tecnologías hay en cada categoría (se cuentan del HTML).
    botones.forEach(function (boton) {
      var cat = boton.getAttribute("data-filtro");
      var cuenta = cat === "todo" ? etiquetas.length : etiquetas.filter(function (e) {
        return e.getAttribute("data-cat") === cat;
      }).length;
      boton.querySelector(".filtro__cuenta").textContent = cuenta;
    });

    // Cambia la clave de traducción y el texto; así el idioma se mantiene al alternar.
    function ponerTexto(el, clave) {
      el.setAttribute("data-i18n", clave);
      el.textContent = window.TEXTOS[idiomaActual][clave];
    }

    function filtrar(cat) {
      botones.forEach(function (boton) {
        boton.setAttribute("aria-pressed", String(boton.getAttribute("data-filtro") === cat));
      });
      etiquetas.forEach(function (e) {
        var coincide = e.getAttribute("data-cat") === cat;
        e.classList.toggle("es-resaltada", cat !== "todo" && coincide);
        e.classList.toggle("es-apagada", cat !== "todo" && !coincide);
      });
      ponerTexto(descripcion, "stack.d." + cat);
    }

    botones.forEach(function (boton) {
      boton.addEventListener("click", function () { filtrar(boton.getAttribute("data-filtro")); });
    });

    pausa.addEventListener("click", function () {
      var pausado = pausa.getAttribute("aria-pressed") !== "true";
      pausa.setAttribute("aria-pressed", String(pausado));
      sistema.classList.toggle("orbitas--pausadas", pausado);
      ponerTexto(textoPausa, pausado ? "stack.reanudar" : "stack.pausar");
    });

    // Fuera de pantalla las órbitas se detienen: no gastan batería girando sin que nadie las vea.
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entradas) {
        entradas.forEach(function (entrada) {
          sistema.classList.toggle("orbitas--fuera", !entrada.isIntersecting);
        });
      }).observe(sistema);
    }
  }

  iniciarStack();

  /* ---------- Contacto: copiar el correo y entrada al aparecer ---------- */

  function iniciarContacto() {
    var boton = document.querySelector("[data-copiar]");
    if (boton) {
      var etiqueta = boton.querySelector("[data-i18n]");
      var correo = document.querySelector(".correo");
      var vuelta = null;

      function mostrar(clave, copiado) {
        etiqueta.setAttribute("data-i18n", clave);
        etiqueta.textContent = window.TEXTOS[idiomaActual][clave];
        boton.classList.toggle("es-copiado", copiado);
      }

      function terminar(copiado) {
        if (!copiado && correo) {
          // Sin acceso al portapapeles: deja el correo seleccionado para copiarlo a mano.
          var rango = document.createRange();
          rango.selectNodeContents(correo);
          var seleccion = window.getSelection();
          seleccion.removeAllRanges();
          seleccion.addRange(rango);
        }
        mostrar(copiado ? "contacto.copiado" : "contacto.copiarError", copiado);
        clearTimeout(vuelta);
        vuelta = setTimeout(function () { mostrar("contacto.copiar", false); }, 2200);
      }

      boton.addEventListener("click", function () {
        var texto = boton.getAttribute("data-copiar");
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(texto).then(function () { terminar(true); }, function () { terminar(false); });
        } else {
          terminar(false);
        }
      });
    }

    var bloques = document.querySelectorAll(".revelar");
    if ("IntersectionObserver" in window) {
      var observador = new IntersectionObserver(function (entradas) {
        entradas.forEach(function (entrada) {
          // También los que ya quedaron arriba, por ejemplo al saltar directo al final.
          if (entrada.isIntersecting || entrada.boundingClientRect.top < 0) {
            entrada.target.classList.add("visible");
            observador.unobserve(entrada.target);
          }
        });
      }, { threshold: 0.2 });
      bloques.forEach(function (b) { observador.observe(b); });
    } else {
      bloques.forEach(function (b) { b.classList.add("visible"); });
    }
  }

  iniciarContacto();
})();
