// js/map.js - Integración y control del mapa interactivo de Leaflet.js y rutas OSRM

class MapManager {
  constructor() {
    this.map = null;
    this.markersGroup = null;
    this.routeLayer = null;
    
    // Coordenadas iniciales por defecto (Durango Centro)
    this.defaultLat = 24.0277;
    this.defaultLng = -104.6538;
    this.userCoords = null;
  }

  // Inicializar el mapa de Leaflet
  initMap(mapElementId) {
    if (this.map) return;

    try {
      // Inicializar mapa centrado en Durango Centro
      this.map = L.map(mapElementId, {
        zoomControl: true,
        attributionControl: false
      }).setView([this.defaultLat, this.defaultLng], 14);

      // Cargar azulejos de OpenStreetMap
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19
      }).addTo(this.map);

      // Crear grupo para marcadores
      this.markersGroup = L.layerGroup().addTo(this.map);

      // Intentar obtener la ubicación real del usuario
      this.detectUserLocation();

      console.log('[Map] Mapa Leaflet inicializado correctamente.');
    } catch (error) {
      console.error('[Map] Error inicializando el mapa:', error);
    }
  }

  // Detectar ubicación GPS del usuario
  detectUserLocation() {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          this.userCoords = {
            lat: position.coords.latitude,
            lng: position.coords.longitude
          };
          console.log('[Map] Ubicación del usuario detectada:', this.userCoords);
          this.map.setView([this.userCoords.lat, this.userCoords.lng], 15);
          this.dibujarMarcadorUsuario();
        },
        (error) => {
          console.warn('[Map] No se pudo obtener ubicación GPS:', error.message);
          // Establecer ubicación simulada en el centro de Durango para la demo
          this.userCoords = { lat: this.defaultLat, lng: this.defaultLng };
          this.dibujarMarcadorUsuario();
        },
        { enableHighAccuracy: true, timeout: 5000 }
      );
    } else {
      this.userCoords = { lat: this.defaultLat, lng: this.defaultLng };
      this.dibujarMarcadorUsuario();
    }
  }

  // Dibujar marcador del usuario con un diseño especial (Punto Azul con Pulsación)
  dibujarMarcadorUsuario() {
    if (!this.map || !this.userCoords) return;

    const userIcon = L.divIcon({
      className: 'user-marker-container',
      html: `
        <div style="
          width: 20px; 
          height: 20px; 
          background-color: #3b82f6; 
          border: 3px solid #ffffff; 
          border-radius: 50%; 
          box-shadow: 0 0 10px rgba(59, 130, 246, 0.8);
          animation: user-pulse 1.8s infinite ease-in-out;
        "></div>
        <style>
          @keyframes user-pulse {
            0% { transform: scale(0.9); opacity: 1; }
            50% { transform: scale(1.2); opacity: 0.8; }
            100% { transform: scale(0.9); opacity: 1; }
          }
        </style>
      `,
      iconSize: [20, 20],
      iconAnchor: [10, 10]
    });

    L.marker([this.userCoords.lat, this.userCoords.lng], { icon: userIcon, zIndexOffset: 1000 })
      .bindPopup('Tu ubicación actual')
      .addTo(this.map);
  }

  // Dibujar marcadores de los negocios en el mapa
  actualizarMarcadores(negocios, onMarkerClickCallback = null) {
    if (!this.map || !this.markersGroup) return;

    // Limpiar marcadores anteriores
    this.markersGroup.clearLayers();

    negocios.forEach((n) => {
      // Icono SVG personalizado premium (Ámbar para arraigo cultural, naranja para normales)
      const color = n.arraigo_cultural ? '#d97706' : '#ef4444';
      const badgeHtml = n.arraigo_cultural ? '⭐' : '';
      
      const pinIcon = L.divIcon({
        className: 'custom-pin-marker',
        html: `
          <svg width="32" height="40" viewBox="0 0 32 40" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M16 0C7.16 0 0 7.16 0 16C0 28 16 40 16 40C16 40 32 28 32 16C32 7.16 24.84 0 16 0Z" fill="${color}"/>
            <circle cx="16" cy="15" r="6" fill="#0c0c0e"/>
            <text x="16" y="27" font-size="8" font-weight="bold" fill="white" text-anchor="middle">${badgeHtml}</text>
          </svg>
        `,
        iconSize: [32, 40],
        iconAnchor: [16, 40],
        popupAnchor: [0, -35]
      });

      const popupContent = `
        <div style="font-family: 'Outfit', sans-serif; min-width: 150px;">
          <h3>${n.nombre}</h3>
          <p><b>Categoría:</b> ${n.categoria}</p>
          <p><b>Oferta:</b> ${n.oferta || 'Ninguna'}</p>
          <button onclick="window.trazarRutaDesdePopup(${n.lat}, ${n.lng})" style="
            margin-top: 8px;
            width: 100%;
            background-color: #d97706;
            color: white;
            border: none;
            padding: 6px;
            border-radius: 4px;
            font-weight: 700;
            font-size: 0.75rem;
            cursor: pointer;
          ">Cómo llegar</button>
        </div>
      `;

      const marker = L.marker([n.lat, n.lng], { icon: pinIcon });
      marker.bindPopup(popupContent);

      if (onMarkerClickCallback) {
        marker.on('click', () => onMarkerClickCallback(n));
      }

      this.markersGroup.addLayer(marker);
    });

    // Ajustar vista para abarcar los marcadores si hay alguno
    if (negocios.length > 0) {
      const bounds = L.latLngBounds(negocios.map(n => [n.lat, n.lng]));
      if (this.userCoords) {
        bounds.extend([this.userCoords.lat, this.userCoords.lng]);
      }
      this.map.fitBounds(bounds, { padding: [40, 40] });
    }
  }

  // Trazar ruta desde ubicación del usuario hasta un negocio (Usando OSRM)
  async trazarRuta(destLat, destLng) {
    if (!this.map) return;
    if (!this.userCoords) {
      console.warn('[Map] No se puede trazar ruta sin ubicación del usuario.');
      return;
    }

    // Quitar capa de ruta anterior
    if (this.routeLayer) {
      this.map.removeLayer(this.routeLayer);
      this.routeLayer = null;
    }

    // Fallback Offline: Si no hay internet, trazar línea recta discontinua (Resiliencia hackathon)
    if (!navigator.onLine) {
      console.log('[Map] Offline - Dibujando ruta estimada directa.');
      const offlinePoints = [
        [this.userCoords.lat, this.userCoords.lng],
        [destLat, destLng]
      ];
      this.routeLayer = L.polyline(offlinePoints, {
        color: '#d97706',
        weight: 6,
        dashArray: '10, 10',
        opacity: 0.8
      }).addTo(this.map);

      this.map.fitBounds(this.routeLayer.getBounds(), { padding: [50, 50] });
      return;
    }

    try {
      // API OSRM para rutas a pie
      const url = `https://router.project-osrm.org/route/v1/foot/${this.userCoords.lng},${this.userCoords.lat};${destLng},${destLat}?overview=full&geometries=geojson`;

      const response = await fetch(url);
      if (!response.ok) throw new Error('Error en consulta OSRM');

      const data = await response.json();
      if (data.routes && data.routes.length > 0) {
        const routeGeoJSON = data.routes[0].geometry;

        // Dibujar polilínea con estilo neón premium
        this.routeLayer = L.geoJSON(routeGeoJSON, {
          style: {
            color: '#10b981', // Verde esmeralda para la ruta activa
            weight: 6,
            opacity: 0.85,
            lineCap: 'round',
            lineJoin: 'round'
          }
        }).addTo(this.map);

        this.map.fitBounds(this.routeLayer.getBounds(), { padding: [50, 50] });
      }
    } catch (error) {
      console.error('[Map] Error trazando ruta OSRM:', error);
      // Fallback a línea recta en caso de fallo de API
      const offlinePoints = [
        [this.userCoords.lat, this.userCoords.lng],
        [destLat, destLng]
      ];
      this.routeLayer = L.polyline(offlinePoints, {
        color: '#d97706',
        weight: 5,
        dashArray: '5, 10',
        opacity: 0.8
      }).addTo(this.map);
      this.map.fitBounds(this.routeLayer.getBounds(), { padding: [50, 50] });
    }
  }

  // Trazar una Ruta de Barrio tematica con paradas multiples (Waypoints)
  async trazarRutaDeBarrio(paradas) {
    if (!this.map || paradas.length < 2) return;

    if (this.routeLayer) {
      this.map.removeLayer(this.routeLayer);
      this.routeLayer = null;
    }

    // Dibujar los marcadores de la ruta temática con diseño numerado
    this.markersGroup.clearLayers();

    paradas.forEach((n, index) => {
      const numIcon = L.divIcon({
        className: 'route-stop-marker',
        html: `
          <div style="
            width: 32px; 
            height: 32px; 
            background-color: #d97706; 
            border: 3px solid #ffffff; 
            border-radius: 50%; 
            color: white; 
            font-weight: bold; 
            font-size: 14px;
            display: flex; 
            align-items: center; 
            justify-content: center;
            box-shadow: 0 4px 10px rgba(0,0,0,0.3);
          ">${index + 1}</div>
        `,
        iconSize: [32, 32],
        iconAnchor: [16, 16]
      });

      const marker = L.marker([n.lat, n.lng], { icon: numIcon })
        .bindPopup(`<b>Parada ${index + 1}: ${n.nombre}</b><br>${n.direccion}`);
      
      this.markersGroup.addLayer(marker);
    });

    // Generar la cadena de coordenadas para OSRM
    const coordinatesString = paradas.map(p => `${p.lng},${p.lat}`).join(';');
    const url = `https://router.project-osrm.org/route/v1/foot/${coordinatesString}?overview=full&geometries=geojson`;

    // Si está offline, simplemente conectar con líneas punteadas
    if (!navigator.onLine) {
      const offlinePoints = paradas.map(p => [p.lat, p.lng]);
      this.routeLayer = L.polyline(offlinePoints, {
        color: '#d97706',
        weight: 5,
        dashArray: '10, 10',
        opacity: 0.75
      }).addTo(this.map);
      this.map.fitBounds(this.routeLayer.getBounds(), { padding: [50, 50] });
      return;
    }

    try {
      const response = await fetch(url);
      if (response.ok) {
        const data = await response.json();
        if (data.routes && data.routes.length > 0) {
          const routeGeoJSON = data.routes[0].geometry;

          this.routeLayer = L.geoJSON(routeGeoJSON, {
            style: {
              color: '#d97706', // Oro/mezcal para rutas culturales de barrio
              weight: 6,
              opacity: 0.8
            }
          }).addTo(this.map);

          this.map.fitBounds(this.routeLayer.getBounds(), { padding: [50, 50] });
        }
      }
    } catch (e) {
      console.error('[Map] Error en ruta de barrio OSRM:', e);
      // Fallback a lineas rectas
      const offlinePoints = paradas.map(p => [p.lat, p.lng]);
      this.routeLayer = L.polyline(offlinePoints, {
        color: '#d97706',
        weight: 5,
        dashArray: '5, 5',
        opacity: 0.8
      }).addTo(this.map);
      this.map.fitBounds(this.routeLayer.getBounds(), { padding: [50, 50] });
    }
  }
}

// Exportar globalmente
const mapa = new MapManager();

// Vinculo global para el popup del mapa
window.trazarRutaDesdePopup = (lat, lng) => {
  mapa.trazarRuta(lat, lng);
};
