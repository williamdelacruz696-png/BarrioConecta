// js/gemini.js - Integración con Gemini 1.5 Flash (API REST)

class GeminiService {
  constructor() {
    this.apiKey = (typeof CONFIG !== 'undefined' && CONFIG.GEMINI_KEY) ? CONFIG.GEMINI_KEY.trim() : "";
    this.isGeminiEnabled = this.apiKey !== "";
  }

  // Generar respuesta inteligente con Gemini
  async generarRecomendacion(userQuery, negociosEncontrados) {
    // Si no hay llave de API o estamos offline, usar el generador de simulación local
    if (!this.isGeminiEnabled || !navigator.onLine) {
      console.warn('[Gemini] Sin conexión o sin llave de API. Usando simulación local.');
      return this.generarRecomendacionMock(userQuery, negociosEncontrados);
    }

    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${this.apiKey}`;

      const systemInstruction = 
        `Eres "BarrioConecta Durango", un asistente virtual cálido y amigable para el municipio de Durango. ` +
        `Tu objetivo es recomendar comercios locales de barrio a partir de la lista exacta proporcionada por el sistema. ` +
        `Sigue estas reglas estrictamente:\n` +
        `1. Habla en español de México de forma muy sencilla, paciente y directa (diseñado para adultos mayores). Evita palabras complejas.\n` +
        `2. Recomienda únicamente hasta 3 negocios de la lista de contexto proporcionada. Si la lista está vacía, dile al usuario con amabilidad que no encontramos negocios con ese nombre exacto pero invítalo a buscar otra opción.\n` +
        `3. No inventes negocios, coordenadas ni ofertas que no vengan en el contexto.\n` +
        `4. Para cada negocio recomendado menciona: su nombre, dirección, precio (dilo como 'económico' o 'medio') y su oferta actual si la tiene.\n` +
        `5. Mantén un tono motivador de apoyo a los comercios del barrio.\n` +
        `6. Sé breve y conciso: máximo 140 palabras en total. No uses negritas tipográficas con asteriscos (**) ni viñetas raras. Usa texto limpio y legible.`;

      // Formatear el contexto de negocios para Gemini
      const negociosContexto = negociosEncontrados.map((n, i) => 
        `[Negocio ${i+1}] Nombre: ${n.nombre}, Categoría: ${n.categoria}, Dirección: ${n.direccion}, Descripción: ${n.descripcion}, Precio: ${n.precio}, Oferta: ${n.oferta}, Arraigo Cultural: ${n.arraigo_cultural ? 'Sí' : 'No'}`
      ).join('\n');

      const prompt = 
        `El usuario busca: "${userQuery}"\n\n` +
        `Estos son los comercios locales cercanos encontrados:\n` +
        `${negociosContexto || 'Ninguno encontrado.'}\n\n` +
        `Responde con tu recomendación amigable siguiendo las instrucciones.`;

      const requestBody = {
        contents: [
          {
            parts: [
              { text: prompt }
            ]
          }
        ],
        systemInstruction: {
          parts: [
            { text: systemInstruction }
          ]
        },
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 350
        }
      };

      console.log('[Gemini] Enviando consulta...');
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestBody)
      });

      if (!response.ok) {
        throw new Error(`Error HTTP: ${response.status}`);
      }

      const data = await response.json();
      
      if (data.candidates && data.candidates[0].content && data.candidates[0].content.parts) {
        return data.candidates[0].content.parts[0].text.trim();
      } else {
        throw new Error('Formato de respuesta de Gemini inesperado');
      }

    } catch (error) {
      console.error('[Gemini] Error al consultar la API:', error);
      return this.generarRecomendacionMock(userQuery, negociosEncontrados);
    }
  }

  // Generador de respuestas local (Mock) para modo offline o sin API Key
  generarRecomendacionMock(userQuery, negocios) {
    const isOffline = !navigator.onLine;
    const banner = isOffline ? '[Modo sin conexión - Resultados locales]\n' : '[Asistente Local - Llave de Gemini no configurada]\n';

    if (negocios.length === 0) {
      return `${banner}¡Hola! Soy tu asistente de Durango. Busqué "${userQuery}" pero no encontré locales disponibles en este momento. Intenta con palabras como "gorditas", "mezcal" o "artesanías". ¡Apoyemos lo local!`;
    }

    let respuesta = `${banner}¡Hola! Qué gusto saludarte. Encontré estas excelentes opciones locales cerca de ti para "${userQuery}":\n\n`;
    
    // Recomendar los primeros 3 negocios
    const aRecomendar = negocios.slice(0, 3);
    aRecomendar.forEach((n, index) => {
      const precioPalabra = n.precio === '$' ? 'muy económico' : n.precio === '$$' ? 'precio moderado' : 'precio regular';
      respuesta += `${index + 1}. ${n.nombre}: Ubicado en ${n.direccion}. Es un lugar ${precioPalabra}. `;
      if (n.oferta) {
        respuesta += `¡Tienen de oferta: "${n.oferta}"! `;
      }
      if (n.arraigo_cultural) {
        respuesta += `Es un comercio tradicional durangueño de gran arraigo. `;
      }
      respuesta += '\n\n';
    });

    respuesta += '¡Te invito a seleccionarlos en el mapa para trazar tu ruta a pie o en auto y visitarlos hoy mismo!';
    return respuesta;
  }
}

// Exportar globalmente
const gemini = new GeminiService();
