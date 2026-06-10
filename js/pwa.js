// js/pwa.js - Registro de Service Worker e instalación como PWA

let deferredPrompt = null;

// Registrar el Service Worker
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js')
      .then((registration) => {
        console.log('[PWA] Service Worker registrado con éxito. Scope:', registration.scope);
      })
      .catch((error) => {
        console.error('[PWA] Error al registrar el Service Worker:', error);
      });
  });
}

// Capturar el evento de instalación personalizada para la PWA
window.addEventListener('beforeinstallprompt', (e) => {
  // Prevenir que el navegador muestre su banner por defecto inmediatamente
  e.preventDefault();
  // Guardar el evento para dispararlo cuando el usuario haga clic
  deferredPrompt = e;
  
  // Mostrar nuestro botón/banner de instalación personalizado si existe en la UI
  const installBanner = document.getElementById('install-pwa-banner');
  if (installBanner) {
    installBanner.classList.remove('hidden');
    console.log('[PWA] Banner de instalación personalizado disponible');
  }
});

// Función global para iniciar la instalación de la PWA
window.instalarPWA = () => {
  if (!deferredPrompt) {
    alert('La aplicación ya está instalada o no es compatible con instalación en este momento.');
    return;
  }
  
  // Mostrar el banner de instalación nativo
  deferredPrompt.prompt();
  
  // Esperar la respuesta del usuario
  deferredPrompt.userChoice.then((choiceResult) => {
    if (choiceResult.outcome === 'accepted') {
      console.log('[PWA] El usuario aceptó la instalación');
      // Ocultar nuestro banner de instalación
      const installBanner = document.getElementById('install-pwa-banner');
      if (installBanner) installBanner.classList.add('hidden');
    } else {
      console.log('[PWA] El usuario rechazó la instalación');
    }
    // Liberar la variable, ya no se puede reusar el evento
    deferredPrompt = null;
  });
};

// Monitorear cuando la app se instala correctamente
window.addEventListener('appinstalled', (evt) => {
  console.log('[PWA] BarrioConecta Durango instalada con éxito en el sistema.');
  deferredPrompt = null;
  const installBanner = document.getElementById('install-pwa-banner');
  if (installBanner) installBanner.classList.add('hidden');
  
  // Opcional: Saludo por voz de bienvenida a la PWA instalada
  if (typeof speech !== 'undefined') {
    speech.speak('¡Gracias por instalar Barrio Conecta Durango! Ahora puedes usar la aplicación sin conexión desde tu pantalla de inicio.');
  }
});
