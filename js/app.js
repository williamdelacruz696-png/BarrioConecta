// js/app.js - Controlador principal de la PWA (Coordinador de eventos y flujos de UI)

document.addEventListener('DOMContentLoaded', () => {
  // --- ELEMENTOS DE LA UI ---
  const chatInput = document.getElementById('chat-input');
  const btnSendChat = document.getElementById('btn-send-chat');
  const btnMicChat = document.getElementById('btn-mic-chat');
  const chatMessages = document.getElementById('chat-messages');
  
  const btnToggleTTS = document.getElementById('btn-toggle-tts');
  const btnToggleAccessibility = document.getElementById('btn-toggle-accessibility');
  const offlineBanner = document.getElementById('offline-banner');

  const btnPanelPlaces = document.getElementById('btn-panel-places');
  const btnPanelRoutes = document.getElementById('btn-panel-routes');
  const panelPlacesContent = document.getElementById('panel-places-content');
  const panelRoutesContent = document.getElementById('panel-routes-content');
  const placesListContainer = document.getElementById('places-list-container');

  const formRegister = document.getElementById('form-register-business');
  const btnGpsRegister = document.getElementById('btn-gps-register');
  const gpsStatus = document.getElementById('gps-status');
  const btnSubmitRegister = document.getElementById('btn-submit-register');

  // --- ESTADO GLOBAL DE LA APP ---
  let autoTTS = localStorage.getItem('barrioconecta_autotts') === 'true';
  let accessibilityMode = localStorage.getItem('barrioconecta_accessibility') === 'true';
  let currentRegisteredCoords = null; // Coordenadas para el comercio registrado

  // --- INICIALIZACIONES DE ESTILO Y ESTADO ---
  if (autoTTS) btnToggleTTS.classList.add('active');
  if (accessibilityMode) {
    document.body.classList.add('accessibility-mode');
    btnToggleAccessibility.classList.add('active');
  }
  
  // Detectar conectividad al iniciar
  actualizarEstadoConectividad();

  // --- EVENT LISTENERS DE CONECTIVIDAD ---
  window.addEventListener('online', actualizarEstadoConectividad);
  window.addEventListener('offline', actualizarEstadoConectividad);

  function actualizarEstadoConectividad() {
    if (navigator.onLine) {
      offlineBanner.classList.add('hidden');
    } else {
      offlineBanner.classList.remove('hidden');
      if (autoTTS) {
        speech.speak('Te encuentras en modo sin conexión. La búsqueda se realizará de forma local.');
      }
    }
  }

  // --- NAVEGACIÓN POR PESTAÑAS (TABS) ---
  window.switchTab = (tabName) => {
    // Desactivar todas las pestañas de contenido
    document.querySelectorAll('.tab-content').forEach(el => el.classList.remove('active'));
    // Desactivar todos los botones de navegación inferior
    document.querySelectorAll('.tab-btn').forEach(el => el.classList.remove('active'));

    // Activar pestaña y botón seleccionado
    const activeContent = document.getElementById(`tab-${tabName}`);
    activeContent.classList.add('active');

    // Encontrar botón adecuado en el nav
    const tabButtons = document.querySelectorAll('.tab-btn');
    tabButtons.forEach(btn => {
      const onclickAttr = btn.getAttribute('onclick') || '';
      if (onclickAttr.includes(tabName)) {
        btn.classList.add('active');
      }
    });

    // Si se pasa al mapa, forzar inicialización y redimensionado de Leaflet
    if (tabName === 'map') {
      setTimeout(() => {
        mapa.initMap('map');
        if (mapa.map) {
          mapa.map.invalidateSize();
        }
      }, 150);
    }
  };

  // --- CONTROL DEL PANEL DEL MAPA (NEGOCIOS VS RUTAS) ---
  btnPanelPlaces.addEventListener('click', () => {
    btnPanelPlaces.classList.add('active');
    btnPanelRoutes.classList.remove('active');
    panelPlacesContent.classList.add('active');
    panelRoutesContent.classList.remove('active');
  });

  btnPanelRoutes.addEventListener('click', () => {
    btnPanelRoutes.classList.add('active');
    btnPanelPlaces.classList.remove('active');
    panelRoutesContent.classList.add('active');
    panelPlacesContent.classList.remove('active');
  });

  // --- ACCESIBILIDAD TOGGLES ---
  btnToggleTTS.addEventListener('click', () => {
    autoTTS = !autoTTS;
    localStorage.setItem('barrioconecta_autotts', autoTTS);
    btnToggleTTS.classList.toggle('active', autoTTS);
    
    if (autoTTS) {
      speech.speak('Lectura de voz automática activada.');
    } else {
      speech.stopSpeaking();
    }
  });

  btnToggleAccessibility.addEventListener('click', () => {
    accessibilityMode = !accessibilityMode;
    localStorage.setItem('barrioconecta_accessibility', accessibilityMode);
    btnToggleAccessibility.classList.toggle('active', accessibilityMode);
    document.body.classList.toggle('accessibility-mode', accessibilityMode);

    if (autoTTS) {
      speech.speak(accessibilityMode ? 'Modo accesible activado. Letras grandes.' : 'Modo accesible desactivado.');
    }
  });

  // --- CHAT INTERFACE & PROCESAMIENTO ---
  btnSendChat.addEventListener('click', procesarEnvioChat);
  chatInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') procesarEnvioChat();
  });

  // Envío rápido de chips sugeridos
  window.enviarMensajeRapido = (texto) => {
    chatInput.value = texto;
    procesarEnvioChat();
  };

  // Procesar entrada de chat
  async function procesarEnvioChat() {
    const text = chatInput.value.trim();
    if (text === '') return;

    // Detener lecturas de voz activas
    speech.stopSpeaking();

    // 1. Mostrar mensaje del usuario
    agregarMensajeUI(text, 'user');
    chatInput.value = '';

    // 2. Mostrar indicador de escritura (Gemini pensando)
    const typingIndicator = mostrarIndicadorEscritura();

    try {
      // 3. Obtener base de datos unificada de negocios locales
      const todosLosNegocios = await db.getNegocios();
      let negociosCoincidentes = [];

      if (navigator.onLine) {
        // En línea: Buscar negocios reales en OpenStreetMap
        const osmResults = await osm.buscarNegocios(text);
        
        // Buscar en la base de datos local / Supabase consolidada usando palabras clave offline
        const localResults = await localSearch.buscar(text, todosLosNegocios);

        // Fusionar resultados prefiriendo los de arraigo cultural y local
        const fusionados = [...localResults];
        osmResults.forEach(osmN => {
          const yaExiste = fusionados.some(f => f.nombre.toLowerCase().trim() === osmN.nombre.toLowerCase().trim());
          if (!yaExiste) fusionados.push(osmN);
        });

        negociosCoincidentes = fusionados;
      } else {
        // Sin conexión: Búsqueda puramente local offline en negocios.json + localStorage
        negociosCoincidentes = await localSearch.buscar(text, todosLosNegocios);
      }

      console.log('[App] Negocios coincidentes finales para Gemini:', negociosCoincidentes);

      // 4. Consultar a Gemini (pasa resultados locales filtrados como contexto)
      const recomendacionAI = await gemini.generarRecomendacion(text, negociosCoincidentes);

      // 5. Quitar indicador de escritura
      typingIndicator.remove();

      // 6. Agregar respuesta de la IA al chat
      agregarMensajeUI(recomendacionAI, 'bot', negociosCoincidentes);

      // 7. Si Voz Auto está activada, leer la respuesta en voz alta
      if (autoTTS) {
        speech.speak(recomendacionAI, accessibilityMode);
      }

      // 8. Actualizar marcadores del mapa
      actualizarMapaYListas(negociosCoincidentes);

    } catch (error) {
      console.error('[App] Error procesando búsqueda:', error);
      typingIndicator.remove();
      const errText = 'Disculpa, ocurrió un error buscando en la base de datos de Durango. Por favor intenta de nuevo.';
      agregarMensajeUI(errText, 'bot');
      if (autoTTS) speech.speak(errText, accessibilityMode);
    }
  }

  // Agregar globos de chat a la UI
  function agregarMensajeUI(text, sender, negociosParaMapa = []) {
    const messageDiv = document.createElement('div');
    messageDiv.classList.add('message', sender);

    const date = new Date();
    const timeString = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    let innerHTML = '';
    
    if (sender === 'user') {
      innerHTML = `
        <div class="message-bubble">
          ${escaparHTML(text)}
        </div>
        <div class="message-meta">Tú • ${timeString}</div>
      `;
    } else {
      // Botón para escuchar el globo de chat específico
      innerHTML = `
        <div class="message-bubble">
          <div class="speak-header">
            <span>BarrioConecta Durango</span>
            <button class="speak-btn" onclick="window.reproducirMensajeChat(this)" aria-label="Escuchar esta respuesta en voz alta">
              <i aria-hidden="true">🔊</i>
            </button>
          </div>
          <p>${escaparHTML(text).replace(/\n/g, '<br>')}</p>
          
          ${negociosParaMapa.length > 0 ? `
            <button class="btn-card-action" onclick="window.switchTab('map')" style="margin-top: 12px; width: 100%; justify-content: center; background-color: var(--primary); border-color: var(--primary); color: white;">
              📍 Ver los ${negociosParaMapa.length} negocios en el mapa
            </button>
          ` : ''}
        </div>
        <div class="message-meta">Asistente IA • ${timeString}</div>
      `;
    }

    messageDiv.innerHTML = innerHTML;
    chatMessages.appendChild(messageDiv);
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  // Mostrar indicador de carga (typing dots)
  function mostrarIndicadorEscritura() {
    const indicatorDiv = document.createElement('div');
    indicatorDiv.classList.add('message', 'bot');
    indicatorDiv.innerHTML = `
      <div class="message-bubble" style="padding: 10px 16px;">
        <div class="typing-indicator">
          <div class="typing-dot"></div>
          <div class="typing-dot"></div>
          <div class="typing-dot"></div>
        </div>
      </div>
    `;
    chatMessages.appendChild(indicatorDiv);
    chatMessages.scrollTop = chatMessages.scrollHeight;
    return indicatorDiv;
  }

  // Reproducir un globo de chat específico
  window.reproducirMensajeChat = (button) => {
    const textParagraph = button.closest('.message-bubble').querySelector('p').innerText;
    speech.speak(textParagraph, accessibilityMode);
  };

  // --- RECONOCIMIENTO DE VOZ DEL CHAT (SPEECH TO TEXT) ---
  btnMicChat.addEventListener('click', () => {
    speech.startListening(
      // Al recibir transcripción
      (transcript) => {
        chatInput.value = transcript;
        procesarEnvioChat();
      },
      // Al iniciar grabación
      () => {
        btnMicChat.classList.add('listening');
        // Mostrar animación de ondas en la UI
        document.querySelectorAll('.mic-wave').forEach(w => w.style.display = 'block');
      },
      // Al finalizar grabación
      () => {
        btnMicChat.classList.remove('listening');
        document.querySelectorAll('.mic-wave').forEach(w => w.style.display = 'none');
      },
      // Al dar error
      (err) => {
        alert('No se pudo reconocer la voz: ' + err);
        btnMicChat.classList.remove('listening');
        document.querySelectorAll('.mic-wave').forEach(w => w.style.display = 'none');
      }
    );
  });

  // --- DICTADO POR VOZ PARA CAMPOS DE FORMULARIO (ACCESIBILIDAD COMERCIANTES) ---
  window.dictarCampo = (inputId) => {
    const inputElement = document.getElementById(inputId);
    if (!inputElement) return;

    // Hablar una pequeña instrucción antes de empezar a grabar
    speech.speak('Dí el texto de este campo después del tono.', accessibilityMode, null, () => {
      // Activar dictado después de que termine la indicación de voz
      setTimeout(() => {
        speech.startListening(
          (result) => {
            inputElement.value = result;
            speech.speak('Guardado: ' + result, accessibilityMode);
          },
          () => {
            inputElement.style.borderColor = '#dc2626';
          },
          () => {
            inputElement.style.borderColor = '';
          },
          (err) => {
            console.error('Error dictado formulario:', err);
          }
        );
      }, 500);
    });
  };

  // --- ACTUALIZAR MARCADORES DEL MAPA Y PANEL DE NEGOCIOS ---
  function actualizarMapaYListas(negocios) {
    // Inicializar mapa si no está
    mapa.initMap('map');

    // 1. Dibujar marcadores en mapa
    mapa.actualizarMarcadores(negocios, (negocioSeleccionado) => {
      // Al dar click en marcador, enfocar tarjeta correspondiente
      const card = document.getElementById(`place-card-${negocioSeleccionado.id}`);
      if (card) {
        card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        card.style.borderColor = '#ffff00';
        setTimeout(() => { card.style.borderColor = ''; }, 2000);
      }
    });

    // 2. Poblar listado del panel inferior
    placesListContainer.innerHTML = '';

    if (negocios.length === 0) {
      placesListContainer.innerHTML = `<p style="text-align: center; color: var(--text-secondary); margin-top: 20px;">No se encontraron negocios cercanos. Pregúntame de nuevo en el chat.</p>`;
      return;
    }

    negocios.forEach(n => {
      const cardDiv = document.createElement('div');
      cardDiv.className = 'place-card glass-panel';
      cardDiv.id = `place-card-${n.id}`;
      
      const badgeHtml = n.arraigo_cultural ? `<span class="place-badge">⭐ Arraigo Cultural</span>` : '';
      
      cardDiv.innerHTML = `
        <div class="place-card-header">
          <span class="place-name">${escaparHTML(n.nombre)}</span>
          ${badgeHtml}
        </div>
        <p class="place-desc">${escaparHTML(n.descripcion)}</p>
        <div class="place-address">
          <span>📍</span> <span>${escaparHTML(n.direccion)}</span>
        </div>
        <div class="place-footer">
          <span class="place-offer">🏷️ ${escaparHTML(n.oferta || 'Consumo local')}</span>
          <div class="place-actions">
            ${n.telefono !== '618-OSM-LINEA' ? `<a href="tel:${n.telefono}" class="btn-card-action" style="text-decoration:none;">📞 Llamar</a>` : ''}
            <button class="btn-card-action" onclick="window.trazarRutaA(${n.lat}, ${n.lng}, '${n.id}')">🗺️ Ruta</button>
          </div>
        </div>
      `;
      
      placesListContainer.appendChild(cardDiv);
    });
  }

  // Trazar ruta hacia un negocio desde la lista
  window.trazarRutaA = (lat, lng, businessId) => {
    mapa.trazarRuta(lat, lng);
    // Cambiar texto de botón ruta para dar retroalimentación
    const cards = document.querySelectorAll('.place-card');
    cards.forEach(c => {
      const btn = c.querySelector(`button[onclick*="'${businessId}'"]`);
      if (btn) {
        btn.innerText = '✅ Trazada';
        btn.classList.add('route-active');
      }
    });
  };

  // --- RUTAS DE BARRIO (EJE 3) ---
  window.activarRutaTematica = async (routeKey) => {
    // Quitar activa de todas las tarjetas
    document.querySelectorAll('.route-card').forEach(c => c.classList.remove('active'));

    const activeCard = document.getElementById(`route-${routeKey}`);
    if (activeCard) activeCard.classList.add('active');

    // Obtener la base de datos de negocios
    const todosNegocios = await db.getNegocios();
    let paradas = [];

    if (routeKey === 'gorditas') {
      // Filtrar negocios de antojitos/gorditas
      paradas = todosNegocios.filter(n => n.id === 1 || n.id === 5 || n.id === 10 || n.id === 8);
    } else if (routeKey === 'mezcal') {
      // Filtrar negocios de mezcal/artesanias
      paradas = todosNegocios.filter(n => n.id === 2 || n.id === 3 || n.id === 7);
    } else if (routeKey === 'hogar') {
      // Filtrar servicios
      paradas = todosNegocios.filter(n => n.id === 6 || n.id === 11 || n.id === 12);
    }

    if (paradas.length > 0) {
      console.log(`[Rutas] Cargando ruta temática [${routeKey}] con paradas:`, paradas);
      
      // Dibujar marcadores y trazar la ruta multi-stops
      mapa.trazarRutaDeBarrio(paradas);

      if (autoTTS) {
        speech.speak(`Ruta temática trazada en el mapa. Consta de ${paradas.length} paradas locales en Durango.`);
      }
    }
  };

  // --- REGISTRO ULTRA-FÁCIL DE COMERCIANTES (EJE 2) ---
  
  // GPS del registro
  btnGpsRegister.addEventListener('click', () => {
    gpsStatus.innerText = 'Obteniendo coordenadas GPS...';
    
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          currentRegisteredCoords = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude
          };
          gpsStatus.innerHTML = `📍 Ubicado: ${currentRegisteredCoords.lat.toFixed(5)}, ${currentRegisteredCoords.lng.toFixed(5)}`;
          // Autofilar una dirección aproximada si está online, o solo mensaje
          document.getElementById('reg-direccion').value = `Ubicación GPS (${currentRegisteredCoords.lat.toFixed(4)}, ${currentRegisteredCoords.lng.toFixed(4)})`;
          
          if (autoTTS) {
            speech.speak('Ubicación de tu negocio guardada correctamente por GPS.');
          }
        },
        (err) => {
          gpsStatus.innerText = 'Fallo GPS. Rellena dirección manual.';
          console.error(err);
          // Si falla, usar centro de Durango simulado para no bloquear
          currentRegisteredCoords = { lat: 24.0277, lng: -104.6538 };
        }
      );
    } else {
      gpsStatus.innerText = 'GPS no soportado en tu dispositivo.';
    }
  });

  // Guardar registro
  btnSubmitRegister.addEventListener('click', async () => {
    const nombre = document.getElementById('reg-nombre').value.trim();
    const categoria = document.getElementById('reg-categoria').value;
    const direccion = document.getElementById('reg-direccion').value.trim();
    const oferta = document.getElementById('reg-oferta').value.trim();

    if (nombre === '' || !categoria || direccion === '') {
      alert('Por favor rellena al menos Nombre, Categoría y Dirección de tu negocio.');
      if (autoTTS) speech.speak('Faltan datos obligatorios para el registro.');
      return;
    }

    // Si no presionaron el botón GPS, asignar coordenadas aproximadas en el centro de Durango
    if (!currentRegisteredCoords) {
      // Generar una coordenada con pequeña dispersión aleatoria alrededor de Durango Centro
      currentRegisteredCoords = {
        lat: 24.0277 + (Math.random() - 0.5) * 0.015,
        lng: -104.6538 + (Math.random() - 0.5) * 0.015
      };
    }

    const nuevoComercio = {
      nombre,
      categoria,
      descripcion: `Comercio registrado localmente de ${categoria}.`,
      direccion,
      lat: currentRegisteredCoords.lat,
      lng: currentRegisteredCoords.lng,
      telefono: '618-REG-LOCAL',
      precio: '$', // Por defecto económico para fomento local
      oferta: oferta || 'Fomento al consumo local',
      arraigo_cultural: true // Los registrados por la comunidad los marcamos como típicos
    };

    // Mostrar spinner o bloquear botón
    btnSubmitRegister.innerText = 'Guardando comercio...';
    btnSubmitRegister.disabled = true;

    try {
      const response = await db.registrarNegocio(nuevoComercio);
      console.log('[App] Registro guardado:', response);

      const mensajeExito = response.synced 
        ? `¡Enhorabuena! "${nombre}" se ha registrado con éxito en la nube y se sincronizó con el mapa municipal.` 
        : `¡Guardado! "${nombre}" se guardó localmente en tu celular. Aparecerá en internet en cuanto tengas señal.`;

      // Mensaje auditivo de éxito
      speech.speak(mensajeExito, accessibilityMode);
      alert(mensajeExito);

      // Limpiar formulario
      formRegister.reset();
      gpsStatus.innerText = '';
      currentRegisteredCoords = null;

      // Volver a pestaña del mapa para que el comerciante vea su pin
      actualizarMapaYListas([nuevoComercio]);
      window.switchTab('map');

    } catch (e) {
      console.error(e);
      alert('Hubo un error al registrar el negocio. Inténtalo de nuevo.');
    } finally {
      btnSubmitRegister.innerText = '✅ Registrar Negocio';
      btnSubmitRegister.disabled = false;
    }
  });

  // --- AUXILIARES ---
  function escaparHTML(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }
});
