// js/search.js - Motor de búsqueda offline local sobre el JSON consolidado

class LocalSearchEngine {
  constructor() {
    this.stopwords = ['un', 'una', 'el', 'la', 'los', 'las', 'de', 'con', 'en', 'para', 'quiero', 'busca', 'busco', 'tengo', 'hambre', 'antojo', 'necesito', 'donde', 'dónde', 'hay', 'que', 'qué', 'y'];
  }

  // Limpiar y tokenizar el string de búsqueda
  tokenize(text) {
    return text
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "") // Quitar acentos
      .replace(/[^a-z0-9\s]/g, "")     // Quitar puntuación
      .split(/\s+/)
      .filter(word => word.length > 1 && !this.stopwords.includes(word));
  }

  // Realizar búsqueda offline
  async buscar(queryText, baseNegocios) {
    if (!queryText || queryText.trim() === '') return [];
    
    const tokens = this.tokenize(queryText);
    console.log('[Search Offline] Buscando tokens:', tokens);

    if (tokens.length === 0) {
      // Si todo eran stopwords, hacer búsqueda difusa directa con el texto limpio
      const cleanText = queryText.toLowerCase().trim();
      return baseNegocios.filter(n => 
        n.nombre.toLowerCase().includes(cleanText) ||
        n.categoria.toLowerCase().includes(cleanText) ||
        n.descripcion.toLowerCase().includes(cleanText)
      ).slice(0, 5);
    }

    const checkBarato = queryText.toLowerCase().includes('barat') || queryText.toLowerCase().includes('economi');

    const scored = baseNegocios.map(negocio => {
      let score = 0;
      const nombreNorm = negocio.nombre.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      const descNorm = negocio.descripcion.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      const catNorm = negocio.categoria.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      const ofertaNorm = (negocio.oferta || '').toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

      tokens.forEach(token => {
        // Coincidencia exacta o parcial en campos clave
        if (nombreNorm.includes(token)) score += 10;
        if (catNorm.includes(token)) score += 8;
        if (descNorm.includes(token)) score += 4;
        if (ofertaNorm.includes(token)) score += 3;
      });

      // Bonificación si tiene arraigo cultural duranguense
      if (negocio.arraigo_cultural && score > 0) {
        score += 2;
      }

      // Filtrado o bonificación por precio si el usuario pide "barato"
      if (checkBarato) {
        if (negocio.precio === '$') score += 5;
        else if (negocio.precio === '$$') score += 1;
        else score -= 3; // Penalizar los caros ($$$)
      }

      return { negocio, score };
    });

    // Filtrar los que tengan puntuación mayor a 0 y ordenar desc
    return scored
      .filter(item => item.score > 0)
      .sort((a, b) => b.score - a.score)
      .map(item => item.negocio)
      .slice(0, 5);
  }
}

// Exportar globalmente
const localSearch = new LocalSearchEngine();
