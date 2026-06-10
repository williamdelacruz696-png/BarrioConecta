// js/osm.js - Integración con OpenStreetMap (Nominatim API para búsqueda de negocios reales)

class OSMService {
  constructor() {}

  // Buscar negocios reales en Victoria de Durango usando la API Nominatim
  async buscarNegocios(query) {
    if (!navigator.onLine) {
      console.warn('[OSM] Sin conexión, omitiendo búsqueda en OpenStreetMap.');
      return [];
    }

    try {
      // Filtrar la consulta para Durango Centro para acotar los resultados
      const q = encodeURIComponent(`${query} Victoria de Durango`);
      const url = `https://nominatim.openstreetmap.org/search?q=${q}&format=json&limit=6&addressdetails=1&countrycodes=mx`;

      console.log(`[OSM] Buscando en Nominatim: ${url}`);
      
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Accept-Language': 'es-MX,es;q=0.9',
          'User-Agent': 'BarrioConectaDurangoPWA/1.0 (Hackathon Hack Days 2026)'
        }
      });

      if (!response.ok) {
        console.error('[OSM] Error en respuesta de Nominatim:', response.statusText);
        return [];
      }

      const results = await response.json();
      console.log('[OSM] Resultados brutos recibidos:', results);

      // Mapear los resultados de Nominatim a nuestro formato uniforme de negocio
      return results.map((item, index) => {
        // Extraer partes de la dirección de forma limpia
        const name = item.name || item.display_name.split(',')[0];
        const addrParts = item.display_name.split(',');
        const cleanAddress = addrParts.slice(1, 4).join(',').trim();

        // Determinar un rango de precios simulado de forma estable en base a los caracteres del nombre
        const priceChar = name.length % 3;
        const precioSimulado = priceChar === 0 ? '$' : priceChar === 1 ? '$$' : '$$$';

        // Determinar si es de arraigo cultural en base a palabras clave en su tipo o nombre
        const nameLower = name.toLowerCase();
        const typeLower = (item.type || '').toLowerCase();
        const categoryLower = (item.class || '').toLowerCase();
        
        const esCultural = nameLower.includes('mezcal') || 
                            nameLower.includes('gordita') || 
                            nameLower.includes('alacrán') || 
                            nameLower.includes('artesania') ||
                            nameLower.includes('antojito') ||
                            typeLower.includes('mezcal') ||
                            categoryLower.includes('craft') ||
                            categoryLower.includes('museum');

        return {
          id: `osm-${item.place_id || index}`,
          nombre: name,
          categoria: esCultural ? 'arraigo cultural' : item.type || item.class || 'negocio local',
          descripcion: `Lugar real registrado en OpenStreetMap (${item.class} - ${item.type || 'tienda'}).`,
          direccion: cleanAddress || 'Victoria de Durango, Durango',
          lat: parseFloat(item.lat),
          lng: parseFloat(item.lon),
          telefono: '618-OSM-LINEA',
          precio: precioSimulado,
          oferta: esCultural ? 'Descuento especial de temporada' : 'Promociones directo en sucursal',
          arraigo_cultural: esCultural
        };
      });
    } catch (error) {
      console.error('[OSM] Error consultando OpenStreetMap Nominatim:', error);
      return [];
    }
  }
}

// Exportar globalmente
const osm = new OSMService();
