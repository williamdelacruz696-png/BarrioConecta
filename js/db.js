// js/db.js - Manejador de persistencia de datos (Híbrido: LocalStorage + Supabase)

const DB_LOCAL_KEY = 'barrioconecta_negocios_registrados';
let cachedStaticNegocios = null;

class DatabaseManager {
  constructor() {
    this.supabaseUrl = (typeof CONFIG !== 'undefined' && CONFIG.SUPABASE_URL) ? CONFIG.SUPABASE_URL.trim() : "";
    this.supabaseKey = (typeof CONFIG !== 'undefined' && CONFIG.SUPABASE_KEY) ? CONFIG.SUPABASE_KEY.trim() : "";
    this.isSupabaseEnabled = this.supabaseUrl !== "" && this.supabaseKey !== "";
    
    if (this.isSupabaseEnabled) {
      console.log('[DB] Supabase configurado y activo.');
    } else {
      console.warn('[DB] Supabase no configurado. Operando en modo LocalStorage puro.');
    }
  }

  // Cargar los negocios estáticos iniciales de Durango
  async getStaticNegocios() {
    if (cachedStaticNegocios) return cachedStaticNegocios;
    try {
      const response = await fetch('./data/negocios.json');
      if (response.ok) {
        cachedStaticNegocios = await response.json();
        return cachedStaticNegocios;
      }
    } catch (error) {
      console.error('[DB] Error cargando negocios estáticos:', error);
    }
    return [];
  }

  // Obtener todos los negocios locales guardados en localStorage
  getLocalRegistrations() {
    try {
      const data = localStorage.getItem(DB_LOCAL_KEY);
      return data ? JSON.parse(data) : [];
    } catch (e) {
      console.error('[DB] Error leyendo localStorage:', e);
      return [];
    }
  }

  // Guardar un registro nuevo localmente
  saveLocalRegistration(negocio) {
    try {
      const locales = this.getLocalRegistrations();
      locales.push(negocio);
      localStorage.setItem(DB_LOCAL_KEY, JSON.stringify(locales));
      return true;
    } catch (e) {
      console.error('[DB] Error escribiendo en localStorage:', e);
      return false;
    }
  }

  // Obtener negocios remotos de Supabase
  async getSupabaseNegocios() {
    if (!this.isSupabaseEnabled || !navigator.onLine) return [];

    try {
      // Supabase REST API endpoint: https://<project>.supabase.co/rest/v1/<table_name>
      const response = await fetch(`${this.supabaseUrl}/rest/v1/negocios?select=*`, {
        method: 'GET',
        headers: {
          'apikey': this.supabaseKey,
          'Authorization': `Bearer ${this.supabaseKey}`,
          'Content-Type': 'application/json'
        }
      });

      if (response.ok) {
        return await response.json();
      } else {
        console.error('[DB] Fallo al consultar Supabase:', response.statusText);
        return [];
      }
    } catch (error) {
      console.error('[DB] Error de red consultando Supabase:', error);
      return [];
    }
  }

  // Guardar negocio en Supabase
  async saveSupabaseNegocio(negocio) {
    if (!this.isSupabaseEnabled || !navigator.onLine) return false;

    try {
      const response = await fetch(`${this.supabaseUrl}/rest/v1/negocios`, {
        method: 'POST',
        headers: {
          'apikey': this.supabaseKey,
          'Authorization': `Bearer ${this.supabaseKey}`,
          'Content-Type': 'application/json',
          'Prefer': 'return=representation'
        },
        body: JSON.stringify(negocio)
      });

      if (response.ok) {
        console.log('[DB] Negocio guardado con éxito en Supabase');
        return true;
      } else {
        const errorText = await response.text();
        console.error('[DB] Fallo al guardar en Supabase:', response.status, errorText);
        return false;
      }
    } catch (error) {
      console.error('[DB] Error de red guardando en Supabase:', error);
      return false;
    }
  }

  // OBTENER TODOS LOS NEGOCIOS (Fusión: Estáticos + Locales + Supabase)
  async getNegocios() {
    const staticList = await this.getStaticNegocios();
    const localList = this.getLocalRegistrations();
    const remoteList = await this.getSupabaseNegocios();

    // Consolidar lista eliminando duplicados si existieran por ID o por nombre
    const consolidated = [...staticList];

    const addUnique = (list) => {
      list.forEach(item => {
        const exists = consolidated.some(
          c => c.nombre.toLowerCase().trim() === item.nombre.toLowerCase().trim()
        );
        if (!exists) {
          consolidated.push(item);
        }
      });
    };

    addUnique(localList);
    addUnique(remoteList);

    return consolidated;
  }

  // REGISTRAR NEGOCIO (Guarda localmente e intenta subir a Supabase)
  async registrarNegocio(negocio) {
    // Generar ID temporal si no tiene
    const nuevoNegocio = {
      ...negocio,
      id: negocio.id || Date.now(),
      arraigo_cultural: negocio.arraigo_cultural || false,
      created_at: new Date().toISOString()
    };

    // 1. Guardar localmente primero (Garantía Local-First)
    this.saveLocalRegistration(nuevoNegocio);

    // 2. Intentar subir en segundo plano a Supabase
    let synced = false;
    if (this.isSupabaseEnabled && navigator.onLine) {
      synced = await this.saveSupabaseNegocio(nuevoNegocio);
    }

    return { negocio: nuevoNegocio, synced };
  }
}

// Exportar globalmente para que otros archivos JS lo usen
const db = new DatabaseManager();
